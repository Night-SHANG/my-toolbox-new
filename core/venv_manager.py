"""
虚拟环境管理器 - 负责所有虚拟环境的创建、管理和依赖操作
"""
import os
import shutil
import sys
import subprocess
from pathlib import Path
import json
from typing import Optional
from core.paths import environment_dir, save_json
from runtime.environment import ensure_default, relocate, VENV_PYTHON


class VenvManager:
    def __init__(self, base_dir):
        self._venvs_dir = base_dir / "venvs"
        self._venvs_dir.mkdir(exist_ok=True)
        self._config_file = self._venvs_dir / "venvs.json"
        self.venvs_config = self._load_config()

    def _load_config(self):
        from uuid import uuid4
        config = None
        if self._config_file.exists():
            try:
                config = json.loads(self._config_file.read_text(encoding="utf-8-sig"))
                entries = config["venvs"]
                if not isinstance(entries, dict):
                    raise ValueError()
                for name, info in entries.items():
                    path = environment_dir(self._venvs_dir, info)
                    if not name or not isinstance(info.get("editable"), bool) or os.path.isreserved(path.name):
                        raise ValueError()
                    if (name == "default") != (path.name.casefold() == "default"):
                        raise ValueError()
            except (ValueError, KeyError, TypeError):
                self._config_file.rename(self._config_file.with_suffix(".json." + uuid4().hex[:8] + ".bak"))
                config = None
        if config is None:
            entries = {folder.name: dict(path=folder.name, editable=True)
                       for folder in self._venvs_dir.iterdir()
                       if folder.is_dir() and not folder.is_symlink() and not os.path.isjunction(folder)
                       and self._get_python_executable_path(folder).is_file()}
        entries = {name: info for name, info in entries.items()
                   if name != "default" and (self._venvs_dir / info["path"]).is_dir()}
        entries["default"] = dict(path="default", editable=False)
        self.default_error = ""
        try:
            ensure_default(self._venvs_dir / "default")
        except (OSError, subprocess.SubprocessError, ValueError) as exc:
            self.default_error = f"默认环境修复失败：{exc}"
        if config is None or entries != config["venvs"]:
            config = dict(config or {}, venvs=entries)
            self._save_config(config)
        return config

    def refresh(self):
        entries = self.get_venvs()
        present = {name: info for name, info in entries.items()
                   if name == "default" or (self._venvs_dir / info["path"]).is_dir()}
        if len(entries) != len(present):
            self._save_config(dict(self.venvs_config, venvs=present))
        return dict(sorted(present.items(), key=lambda item: (item[0] != "default", item[0].casefold())))

    def _save_config(self, config):
        save_json(self._config_file, config)
        self.venvs_config = config

    def _get_python_executable_path(self, venv_path: Path) -> Path:
        """获取虚拟环境中 Python 解释器的路径"""
        if sys.platform == "win32":
            return venv_path / "Scripts" / "python.exe"
        else:
            return venv_path / "bin" / "python"

    def list_packages(self, venv_name: str):
        """在所选环境读取已安装包的元数据，无需启动 pip。"""
        if venv_name not in self.get_venvs():
            return {"success": False, "error": "虚拟环境不存在。"}
        if venv_name == "default" and self.default_error:
            return {"success": False, "error": self.default_error}
        python = self.get_python_executable_for_venv(venv_name)
        if not python:
            return {"success": False, "error": "未找到该环境的 Python 解释器。"}
        from importlib.metadata import distributions
        site = Path(python).parent.parent / "Lib" / "site-packages"
        packages = []
        try:
            for dist in distributions(path=[str(site)]):
                meta = dist.metadata
                if meta["Name"]:
                    packages.append({"name": meta["Name"], "version": meta["Version"]})
        except OSError as exc:
            return {"success": False, "error": f"列出包时出错: {exc}"}
        packages.sort(key=lambda pkg: pkg["name"].casefold())
        return {"success": True, "packages": packages}

    def install_package(self, venv_name: str, package_spec: str):
        """构建用于安装包的命令列表"""
        python_executable = self.get_python_executable_for_venv(venv_name)
        if not python_executable:
            return None
        return [str(python_executable), "-m", "pip", "install", "--upgrade", package_spec]

    def uninstall_package(self, venv_name: str, package_name: str):
        """构建用于卸载包的命令列表"""
        python_executable = self.get_python_executable_for_venv(venv_name)
        if not python_executable:
            return None
        return [str(python_executable), "-m", "pip", "uninstall", package_name, "-y"]

    def get_python_executable_for_venv(self, venv_name: str) -> Optional[str]:
        """获取指定虚拟环境的Python解释器路径"""
        venv_info = self.get_venvs().get(venv_name)
        if not venv_info:
            return None
        
        venv_path = environment_dir(self._venvs_dir, venv_info)
        python_path = self._get_python_executable_path(venv_path)
        
        return str(python_path) if python_path.is_file() else None

    def rename_venv(self, old_name: str, new_name: str):
        """重命名一个虚拟环境"""
        if old_name not in self.venvs_config['venvs'] or not self.venvs_config['venvs'][old_name].get('editable'):
            return {"success": False, "error": "该环境不存在或不可重命名。"}
        
        if not new_name or not new_name.isidentifier() or os.path.isreserved(new_name):
            return {"success": False, "error": "新名称无效。请使用有效的标识符。"}

        if new_name in self.venvs_config['venvs']:
            return {"success": False, "error": "该名称已存在。"}

        envs = self.get_venvs().copy()
        info = envs.pop(old_name)
        source = environment_dir(self._venvs_dir, info)
        target = self._venvs_dir / new_name
        envs[new_name] = dict(info, path=new_name)
        try:
            relocate(source, target, lambda: self._save_config(dict(self.venvs_config, venvs=envs)))
            return {"success": True}
        except (OSError, subprocess.SubprocessError, ValueError) as e:
            return {"success": False, "error": f"重命名文件夹失败: {e}"}

    def delete_venv(self, venv_name: str):
        """删除一个虚拟环境"""
        if venv_name not in self.venvs_config['venvs'] or not self.venvs_config['venvs'][venv_name].get('editable'):
            return {"success": False, "error": "该环境不存在或不可删除。"}

        venv_path = environment_dir(self._venvs_dir, self.get_venvs()[venv_name])

        if venv_path.is_symlink() or os.path.isjunction(venv_path):
            return {"success": False, "error": "只能移除本工具箱创建的环境"}
        if venv_path.resolve().parent != self._venvs_dir.resolve():
            return {"success": False, "error": "无效的环境路径。"}
        try:
            if venv_path.exists():
                shutil.rmtree(venv_path)
            envs = self.get_venvs().copy()
            del envs[venv_name]
            self._save_config(dict(self.venvs_config, venvs=envs))
            return {"success": True}
        except OSError as e:
            return {"success": False, "error": f"删除文件夹失败: {e}"}

    def get_venvs(self):
        return self.venvs_config["venvs"]

    def create_venv(self, name: str):
        """构建用于创建新虚拟环境的系列命令"""
        if not name or not name.isidentifier() or os.path.isreserved(name):
            return {"success": False, "error": "名称无效。请使用有效的标识符（字母、数字、下划线），且不以数字开头。"}
        
        if name in self.venvs_config['venvs']:
            return {"success": False, "error": "该名称的虚拟环境已存在。"}

        venv_path = self._venvs_dir / name
        if venv_path.is_symlink() or os.path.isjunction(venv_path) or (
                venv_path.exists() and not (venv_path / ".toolbox-creating").is_file()):
            return {"success": False, "error": "目录已存在，请选择其他名称。"}
        commands = {"create": [VENV_PYTHON, "-m", "venv", str(venv_path)]}
        
        return {"success": True, "commands": commands, "path": name}
