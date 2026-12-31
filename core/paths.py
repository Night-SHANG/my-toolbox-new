import json
import os
from pathlib import Path
from threading import RLock

ROOT = Path(__file__).resolve().parent.parent
APP_ICON = ROOT / "toolbox.ico"
APP_ID = "MyToolbox.Desktop"
SCRIPTS = ROOT / "scripts"
PROFILE = ROOT / "user_profile.json"
LOCK = RLock()


def configure():
    os.environ.update(PIP_DISABLE_PIP_VERSION_CHECK="1", PYTHONUTF8="1")


def save_json(path, values):
    with LOCK:
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix(".tmp")
        temp.write_text(json.dumps(values, indent=2, ensure_ascii=False), encoding="utf-8")
        temp.replace(path)


def folder_for(name):
    if not name or Path(name).name != name or name in (".", ".."):
        raise ValueError("无效的插件名称")
    return SCRIPTS / name


def environment_dir(venvs, info):
    """登记名可以修改，物理目录始终是 venvs 的直接子目录。"""
    folder = info["path"]
    if not folder or Path(folder).name != folder or folder in (".", ".."):
        raise ValueError("环境路径应为 venvs 下的文件夹名")
    return venvs / folder

