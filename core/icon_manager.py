"""
图标管理器 - 处理脚本图标的获取、设置和管理
"""
from tempfile import TemporaryDirectory
import os
from pathlib import Path
import shutil
from typing import Optional, Dict, Any, List


class IconManager:
    def __init__(self, base_dir: Path):
        self.base_dir = base_dir
        self.scripts_dir = base_dir / "scripts"
        self.assets_dir = base_dir / "assets"
        self.icons_dir = self.assets_dir / "icons"
        
        default = self.icons_dir / "icon-mo.ico"
        self.default_icon = str(default) if default.is_file() else ""
        self.error_icon_path = self.icons_dir / "debug.ico"

    def find_icon_in_folder(self, folder_path: Path) -> Optional[Path]:
        """
        在文件夹中查找图标文件，优先查找名为icon的文件
        """
        extensions = ('.ico', '.png', '.jpg', '.jpeg', '.gif', '.svg')
        candidates = {}
        try:
            with os.scandir(folder_path) as entries:
                for entry in entries:
                    if entry.name.startswith('.'):
                        continue
                    stem, ext = os.path.splitext(entry.name.lower())
                    if ext in extensions and entry.is_file():
                        candidates.setdefault((stem != 'icon', extensions.index(ext)), entry.path)
        except OSError:
            return None
        return Path(candidates[min(candidates)]) if candidates else None

    def get_script_icon(self, script_folder_path: Path) -> str:
        """
        获取脚本的图标路径
        优先级：
        1. 用户自定义的图标（保存在用户配置中）
        2. 脚本文件夹内的图标文件（优先icon命名的文件）
        3. 默认图标（icon-mo.ico）
        """
        # 首先尝试在脚本文件夹中查找图标
        icon_path = self.find_icon_in_folder(script_folder_path)
        
        return str(icon_path) if icon_path else self.default_icon

    def set_custom_icon(self, script_folder_path: Path, icon_path: str) -> Dict[str, Any]:
        """
        设置脚本的自定义图标
        将图标文件复制到脚本文件夹并重命名为icon
        """
        try:
            script_folder_path = Path(script_folder_path) if isinstance(script_folder_path, str) else script_folder_path
            icon_path = Path(icon_path) if isinstance(icon_path, str) else icon_path
            
            if not icon_path.exists():
                return {"success": False, "error": "图标文件不存在"}
            
            # 获取图标文件扩展名
            ext = icon_path.suffix
            
            # 在脚本文件夹中创建新的图标文件
            new_icon_path = script_folder_path / f"icon{ext}"
            
            if not new_icon_path.exists() or not new_icon_path.samefile(icon_path):
                with TemporaryDirectory(dir=script_folder_path) as staging:
                    staged = Path(staging) / new_icon_path.name
                    shutil.copy2(icon_path, staged)
                    staged.replace(new_icon_path)

            return {
                "success": True,
                "icon_path": str(new_icon_path),
                "message": "图标设置成功"
            }
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }

    def get_available_icons_in_folder(self, script_folder_path: Path) -> List[str]:
        """
        获取脚本文件夹中所有可用的图标文件
        """
        folder = Path(script_folder_path)
        if not folder.is_dir():
            return []
        extensions = {'.ico', '.png', '.jpg', '.jpeg', '.gif', '.svg'}
        icons = [str(p) for p in folder.iterdir() if not p.name.startswith('.')
                 and p.suffix.lower() in extensions and p.is_file()]
        return sorted(icons, key=lambda x: (not Path(x).name.startswith('icon'), Path(x).name))

    def get_default_icons(self) -> List[str]:
        return self.get_available_icons_in_folder(self.icons_dir)

    def get_error_icon_path(self) -> str:
        """
        获取错误图标路径
        """
        if self.error_icon_path.exists():
            return str(self.error_icon_path)
        else:
            return "❌"  # 默认错误图标
