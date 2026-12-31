"""Check dependencies on request and install only on confirmation."""
from pathlib import Path
import subprocess
import json
from core.paths import LOCK

# Only named requirements are queried, with metadata from the selected interpreter.
PROBE = """
import sys, json, platform, re
from importlib.metadata import distribution, PackageNotFoundError
versions, optional = {}, {}
for name, extras in json.loads(sys.argv[1]):
    try:
        pkg = distribution(name)
        versions[name] = pkg.version
        if extras:
            optional[name] = pkg.requires or []
            for text in optional[name]:
                dep = re.match(r"[A-Za-z0-9_.-]+", text.strip())
                if dep and dep[0] not in versions:
                    try:
                        versions[dep[0]] = distribution(dep[0]).version
                    except PackageNotFoundError:
                        pass
    except PackageNotFoundError:
        pass
print(json.dumps([dict(python_version='%d.%d'%sys.version_info[:2],
 python_full_version=platform.python_version()), versions, optional]))
"""


def mark_ready(manager, scripts):
    for script in scripts:
        name = script["environment"]
        script["ready"] = name in manager.get_venvs() and (
            script.get("ready") or not script.get("dependencies"))


def inspect_env(manager, name, script):
    python = manager.get_python_executable_for_venv(name)
    result = dict(ready=False, name=name, packages=[], path=python or "")
    if not python:
        return dict(result,error="环境缺失，请重新选择或新建环境。")
    dependencies = script.get("dependencies", [])
    if not dependencies:
        return dict(result, ready=True)
    try:
        from packaging.requirements import Requirement, InvalidRequirement
        from packaging.utils import canonicalize_name
        declared = []
        for spec in dependencies:
            try:
                declared.append((spec, Requirement(spec)))
            except InvalidRequirement:
                declared.append((spec, None))
        specs=json.dumps([(r.name,bool(r.extras)) for _, r in declared if r])
        data=subprocess.check_output([python,"-B","-X","utf8","-c",PROBE,specs],
            timeout=20,stdin=subprocess.DEVNULL,stderr=subprocess.STDOUT,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        system, versions, optional = json.loads(data.decode("utf-8"))
        result["version"] = system["python_full_version"]
        installed = {canonicalize_name(k):v for k,v in versions.items()}
        checks=[]
        for spec,req in declared:
            if req is None:
                checks.append((spec,None))
                continue
            if req.marker and not req.marker.evaluate(system):
                continue
            checks.append((spec,req))
            for text in optional.get(req.name,[]):
                extra=Requirement(text)
                if not extra.marker or any(extra.marker.evaluate(dict(system,extra=k)) for k in req.extras):
                    extra.marker=None
                    checks.append((str(extra),extra))
        for spec,req in checks:
            if req is None:
                result["packages"].append(dict(spec=spec, name=spec, version=None, state="无效需求"))
                continue
            version = installed.get(canonicalize_name(req.name))
            state = "未安装" if not version else "已安装" if version in req.specifier else "版本不匹配"
            result["packages"].append(dict(name=req.name, spec=spec, version=version, state=state))
        result["ready"] = all(p["state"]=="已安装" for p in result["packages"])
    except Exception as exc:
        result["error"] = f"依赖检查失败：{exc}"
    return result


def create_environment(job, manager, name):
    plan = manager.create_venv(name)
    if not plan.get("success"):
        raise ValueError(plan["error"])
    job.emit("log","正在创建基础环境...")
    folder = manager._venvs_dir / plan["path"]
    marker = folder / ".toolbox-creating"
    if not marker.is_file():
        folder.mkdir()
        marker.touch()
    job.execute(plan["commands"]["create"],manager._venvs_dir)
    with LOCK:
        envs = manager.get_venvs().copy()
        envs[name] = dict(path=plan["path"], editable=True)
        manager._save_config(dict(manager.venvs_config, venvs=envs))
        marker.unlink()
    job.emit("log",f"✅ 环境 '{name}' 创建成功！")


def install(job, manager, script, name):
    python = manager.get_python_executable_for_venv(name)
    if not python or (name != "default" and not manager.get_venvs()[name].get("editable")):
        raise ValueError("请选择可编辑的插件环境或新建环境")
    job.emit("log","正在发送安装指令...")
    job.execute([python,"-m","pip","install","--no-input",*script["dependencies"]],
                Path(script["file_path"]).parent)

