"""Windows venv file operations. Package data stays in place during repair."""
import os
from pathlib import Path
import re
import subprocess
import sys


# pythonw 本身没有控制台，venv 启动的 ensurepip 需要继承隐藏的控制台。
VENV_PYTHON = str(Path(sys.executable).with_name("python.exe")) if os.name == "nt" else sys.executable


def hidden_install():
    if os.name != "nt":
        return {}
    info = subprocess.STARTUPINFO()
    info.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    info.wShowWindow = subprocess.SW_HIDE
    return dict(startupinfo=info, creationflags=subprocess.CREATE_NEW_CONSOLE)


def ensure_default(folder):
    scripts = folder / "Scripts"
    python = scripts / "python.exe"
    pip = scripts / "pip.exe"
    module = folder / "Lib/site-packages/pip/__main__.py"
    if folder.is_symlink() or os.path.isjunction(folder):
        raise ValueError("默认环境目录不能是链接")
    if all(p.is_file() and p.stat().st_size for p in (python, folder/"pyvenv.cfg", pip, module)):
        return
    # 不清空已有环境。启动器单独丢失时 ensurepip 不会重装同版本的 pip。
    subprocess.run([VENV_PYTHON, "-m", "venv", str(folder)], check=True,
                   capture_output=True, **hidden_install())
    if not all(p.is_file() and p.stat().st_size for p in (pip, module)):
        import ensurepip
        wheel = next((Path(ensurepip.__file__).parent / "_bundled").glob("pip-*.whl"))
        subprocess.run([python, "-c", "import sys,runpy;sys.path.insert(0,sys.argv.pop(1));runpy.run_module('pip',run_name='__main__')",
                        str(wheel), "install", "--no-index", "--force-reinstall", str(wheel)],
                       check=True, capture_output=True, **hidden_install())


def relocate(source, target, commit):
    """保留第三方包和启动器代码，只更新已知的解释器引用。保存失败则原样恢复。"""
    if source.is_symlink() or os.path.isjunction(source):
        raise ValueError("不能重命名链接目录")
    if target != source and target.exists():
        raise ValueError("该名称已存在。")
    scripts = source / "Scripts"
    changes = {}
    for path in [source / "pyvenv.cfg", *scripts.iterdir()]:
        if path.is_symlink() or not path.is_file():
            continue
        if path.name.lower() in ("activate", "activate.bat", "activate.ps1", "pyvenv.cfg"):
            data = path.read_bytes()
            updated = data.replace(str(source).encode(), str(target).encode())
            updated = updated.replace(f"({source.name})".encode(), f"({target.name})".encode())
        elif path.suffix.lower() in (".exe", ".py", ".pyw") and path.stem.lower() not in ("python","pythonw"):
            # pip 的 Windows 入口由原生启动器、解释器行和 ZIP 三部分构成。
            data = path.read_bytes()
            pattern = rb'#!"?' + re.escape(str(scripts).encode()) + rb'\\(pythonw?\.exe)"?(\r?\n)'
            if path.suffix.lower() == ".exe":
                pattern += rb'(?=PK\x03\x04)'
            else:
                pattern = b"^" + pattern
            def launcher(match):
                exe = str(target / "Scripts" / match[1].decode())
                return b"#!" + subprocess.list2cmdline([exe]).encode() + match[2]
            updated = re.sub(pattern, launcher, data, count=1, flags=re.I)
        else:
            continue
        if updated != data:
            changes[path.relative_to(source)] = data, updated
    source.rename(target)
    try:
        for path, (_, updated) in changes.items():
            (target / path).write_bytes(updated)
        python = target / "Scripts/python.exe"
        subprocess.run([python, "-B", "-c", "import sys; assert sys.prefix != sys.base_prefix"],
                       capture_output=True, check=True, creationflags=subprocess.CREATE_NO_WINDOW)
        commit()
    except Exception:
        target.rename(source)
        for path, (data, _) in changes.items():
            (source / path).write_bytes(data)
        raise
