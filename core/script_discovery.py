"""
脚本发现器 - 负责脚本的发现和加载
"""
import hashlib
from pathlib import Path
import ast
from core.paths import ROOT
from typing import List, Dict, Any, Optional
from core.icon_manager import IconManager


class ScriptDiscovery:
    def __init__(self, scripts_dir: Path, user_preferences: Dict[str, Any]):
        self._scripts_dir = scripts_dir
        self.user_preferences = user_preferences
        self.preferences_changed = False
        self.unavailable = []
        self.present = set()
    
    def discover_scripts(self) -> List[Dict[str, Any]]:
        """动态发现脚本（遵循 main.py 入口约定）"""
        discovered_scripts = []
        scripts_dir = self._scripts_dir
        icon_manager = IconManager(ROOT)

        if not scripts_dir.exists():
            scripts_dir.mkdir(exist_ok=True)
            return discovered_scripts

        mappings = self.user_preferences.setdefault("id_mappings", {})
        settings = self.user_preferences.setdefault("scripts", {})
        for script_folder in scripts_dir.iterdir():
            if not script_folder.is_dir():
                continue

            folder_name = script_folder.name
            self.present.add(folder_name)
            script_id = mappings.get(folder_name)
            if settings.get(script_id, {}).get("hidden"):
                continue
            entry_point_file = script_folder / "main.py"
            if not script_id and not entry_point_file.is_file():
                continue

            try:
                metadata = self._get_metadata_from_ast(entry_point_file)
                if metadata is None:
                    self.unavailable.append(folder_name)
                    continue

                if not script_id:
                    path_hash = hashlib.md5(folder_name.encode('utf-8')).hexdigest()[:8]
                    script_id = f"{folder_name.lower().replace(' ', '_')}_{path_hash}"
                    # 改名后的插件仍持有原编号。重新放入原名目录时不能共用其配置。
                    if script_id in settings and script_id in mappings.values():
                        from uuid import uuid4
                        script_id = f"{script_id}_{uuid4().hex[:8]}"
                    mappings[folder_name] = script_id
                    self.preferences_changed = True

                metadata['id'] = script_id
                metadata['name'] = folder_name
                metadata['file_path'] = str(entry_point_file)
                options = settings.setdefault(script_id, {})
                if 'category' not in options:
                    options['category'] = metadata.get('category', '未分类')
                    self.preferences_changed = True
                metadata['category'] = options['category']
                metadata['icon'] = options.get('icon') or icon_manager.get_script_icon(script_folder)
                discovered_scripts.append(metadata)

            except (OSError, SyntaxError, ValueError, TypeError) as e:
                self.unavailable.append(folder_name)
                print(f"解析脚本 {entry_point_file} 时出错: {e}")
        
        return discovered_scripts

    @staticmethod
    def _get_metadata_from_ast(file_path: Path) -> Optional[Dict[str, Any]]:
        """使用AST安全地从脚本文件中提取元数据"""
        with open(file_path, 'r', encoding='utf-8-sig') as f:
            source = f.read()
        
        tree = ast.parse(source, filename=str(file_path))
        
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef) and node.name == 'get_metadata':
                for sub_node in node.body:
                    if isinstance(sub_node, ast.Return):
                        # 安全地评估返回值
                        try:
                            metadata = ast.literal_eval(sub_node.value)
                            if isinstance(metadata, dict):
                                # 确保关键字段存在
                                metadata.setdefault('description', '暂无描述')
                                metadata.setdefault('parameters', [])
                                metadata.setdefault('dependencies', [])
                                return metadata
                        except (ValueError, TypeError, SyntaxError, MemoryError, RecursionError):
                            # 如果返回值不是一个字面量字典，则无法安全解析
                            return None
        return None


