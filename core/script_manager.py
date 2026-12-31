"""
脚本管理器 - 负责脚本的发现、加载和元数据管理
"""
from typing import List, Dict, Any, Optional
from core.script_discovery import ScriptDiscovery
from core.script_metadata import ScriptMetadata
from core.user_preferences import UserPreferences
from core.script_organization import ScriptOrganization
from core.paths import PROFILE, SCRIPTS, ROOT
from pathlib import Path
import os
import shutil


class ScriptManager:
    def __init__(self):
        self._scripts_dir = SCRIPTS
        self._user_profile_file = PROFILE
        
        # 初始化各个模块
        self.user_preferences_manager = UserPreferences(self._user_profile_file)
        self.user_preferences = self.user_preferences_manager.user_preferences
        self.script_metadata = ScriptMetadata()
        self.script_organization = ScriptOrganization(self.user_preferences)
        
        self.scripts = []
        self.hidden_sessions = {}
        
        self.discover_scripts()
        self._initial_catalog = True

    @property
    def scripts_dir(self):
        """返回脚本目录路径"""
        return str(self._scripts_dir)

    @property
    def user_profile_file(self):
        """返回用户配置文件路径"""
        return str(self._user_profile_file)

    def discover_scripts(self, *, removed=False):
        """发现脚本并应用排序"""
        discovered_scripts = []
        discovery = ScriptDiscovery(self._scripts_dir, self.user_preferences)
        for entry in discovery.discover_scripts():
            options = self.user_preferences["scripts"][entry["id"]]
            entry["folder"] = entry["name"]
            if options.get("alias"):
                entry["name"] = entry["title"] = options["alias"]
            entry["environment"] = options.get("venv", "default")
            entry["ready"] = "venv" in options
            if not entry.get("dependencies") and options.pop("check_on_open", None):
                discovery.preferences_changed = True
            discovered_scripts.append(entry)
        self.present = discovery.present
        # 隐藏只影响目录展示，已加载的插件仍可供打开的标签使用。
        settings = self.user_preferences["scripts"]
        self.hidden_sessions = {item["id"]: item for item in [*self.scripts, *self.hidden_sessions.values()]
                                if item["folder"] in self.present and settings.get(item["id"], {}).get("hidden")}
        self.unavailable = discovery.unavailable
        layout = self.user_preferences.setdefault("layout", {})
        changed = removed or discovery.preferences_changed or "categoryOrder" not in layout
        order = layout.setdefault("scriptOrder", [])
        positions = {sid: i for i, sid in enumerate(order)}
        for entry in discovered_scripts:
            sid = entry["id"]
            if sid not in positions:
                positions[sid] = len(order)
                order.append(sid)
                changed = True
        self.scripts = sorted(discovered_scripts, key=lambda entry: positions[entry["id"]])
        self.script_organization.scripts = self.scripts

        category_order = layout.setdefault("categoryOrder", [])
        custom = self.user_preferences.get("custom_categories", [])
        retained = {item.get("category") for item in self.user_preferences["scripts"].values()}
        retained.update(custom)
        if any(name not in retained for name in category_order):
            category_order[:] = [name for name in category_order if name in retained]
            changed = True
        categories = set(category_order)
        for name in custom:
            if name not in categories:
                category_order.append(name)
                categories.add(name)
                changed = True
        for script in self.scripts:
            cat = script["category"]
            if cat and cat != "未分类" and cat not in categories:
                categories.add(cat)
                category_order.append(cat)
                changed = True
        return not changed or self.save_user_preferences(self.user_preferences)

    def get_all_scripts(self) -> List[Dict[str, Any]]:
        """获取所有脚本（发现阶段已完成全部配置覆盖）"""
        if not self._initial_catalog:
            self.discover_scripts()
        self._initial_catalog = False
        
        scripts = self.scripts
        
        # 只应用参数默认值（分类/图标已在 discover_scripts 中处理）
        for script in scripts:
            script_id = script['id']
            user_config = self.user_preferences.get('scripts', {}).get(script_id, {})
            script["gridSettings"] = {k: v for k, v in user_config.items() if k.startswith("grid:")}
            if 'parameter_defaults' in user_config:
                def walk(items):
                    for item in items:
                        if not isinstance(item, dict):
                            continue
                        yield item
                        yield from walk(item.get("items",[]))
                param_map = {p['name']: p for p in walk(script.get('parameters', []) + script.get("ui",[]))
                             if "name" in p}
                for param_name, saved_default in user_config['parameter_defaults'].items():
                    if param_name in param_map:
                        param_map[param_name]['defaultValue'] = saved_default
        
        return scripts

    def hidden_scripts(self):
        settings = self.user_preferences["scripts"]
        for folder, sid in self.user_preferences.get("id_mappings", {}).items():
            options = settings.get(sid, {})
            if options.get("hidden") and (self._scripts_dir / folder).is_dir():
                yield {"id": sid, "name": options.get("alias") or folder, "folder": folder}

    def get_script_by_id(self, script_id: str) -> Optional[Dict[str, Any]]:
        """根据ID获取脚本"""
        for script in self.scripts:
            if script['id'] == script_id:
                return script
        return None

    def build_command(self, script: Dict[str, Any], params: Dict[str, Any]) -> list[str]:
        """构建执行命令"""
        return self.script_metadata.build_command(script, params)

    def get_categories(self) -> List[str]:
        """获取所有分类"""
        return self.script_organization.get_categories()

    def search_scripts(self, query: str) -> List[Dict[str, Any]]:
        """搜索脚本"""
        return self.script_organization.search_scripts(query)

    def get_user_preferences(self) -> Dict[str, Any]:
        """获取用户偏好设置"""
        return self.user_preferences_manager.get_user_preferences()

    def save_user_preferences(self, preferences: Dict[str, Any]) -> bool:
        """保存用户偏好设置"""
        result = self.user_preferences_manager.save_user_preferences(preferences)
        # 更新所有模块持有的 user_preferences 引用，确保它们都指向最新的对象
        self.user_preferences = self.user_preferences_manager.user_preferences
        self.script_organization.user_preferences = self.user_preferences
        return result

    def load_user_preferences(self):
        """加载用户偏好设置"""
        self.user_preferences_manager.load_user_preferences()
        self.user_preferences = self.user_preferences_manager.user_preferences
        self.script_organization.user_preferences = self.user_preferences

    def add_custom_category(self, category_name):
        """添加自定义分类，并同步更新到排序列表"""
        result = self.script_organization.add_custom_category(category_name)
        if result:
            # 如果成功添加了一个新的自定义分类，也将其添加到排序列表的末尾
            layout_prefs = self.user_preferences.setdefault('layout', {})
            category_order = layout_prefs.setdefault('categoryOrder', [])
            if category_name not in category_order:
                category_order.append(category_name)
        
        return result and self.save_user_preferences(self.user_preferences)

    def rename_custom_category(self, old, new):
        order = self.get_category_order()
        if old not in order or not self.script_organization.add_custom_category(new):
            return False
        if new in order:
            order.remove(new)
        order[order.index(old)] = new
        names = self.user_preferences["custom_categories"]
        if old in names:
            names.remove(old)
        for options in self.user_preferences.get("scripts", {}).values():
            if options.get("category") == old:
                options["category"] = new
        return self.save_user_preferences(self.user_preferences)

    def remove_custom_category(self, category_name):
        """移除分类（后端一步完成所有操作）"""
        # 在 user_profile 中删除分类 + 重置脚本（不写回 main.py，category 由 user_profile 管理）
        self.script_organization.remove_custom_category(category_name)

        # 保存配置
        return self.save_user_preferences(self.user_preferences)

    def assign_script_to_category(self, script_id, category_name):
        """将脚本分配到指定分类"""
        return self.save_script_setting(script_id, "category", category_name)

    def save_script_order(self, script_order):
        """保存脚本排序"""
        return self.script_organization.save_script_order(script_order, self.save_user_preferences)

    def get_script_order(self):
        """获取脚本排序"""
        return self.script_organization.get_script_order()

    def save_category_order(self, category_order):
        """保存分类排序"""
        return self.script_organization.save_category_order(category_order, self.save_user_preferences)

    def get_category_order(self):
        """获取分类排序"""
        return self.script_organization.get_category_order()

    def delete_script(self, script_id):
        script = self.get_script_by_id(script_id)
        if not script:
            return {"success": False, "error": "找不到插件，请刷新工具箱。"}
        folder = self._scripts_dir / script["folder"]
        if folder.is_symlink() or os.path.isjunction(folder):
            return {"success": False, "error": "不能移除链接目录。"}
        if folder.resolve().parent != self._scripts_dir.resolve():
            return {"success": False, "error": "无效的插件目录。"}
        try:
            shutil.rmtree(folder)
            prefs = self.user_preferences
            prefs["id_mappings"].pop(script["folder"], None)
            prefs["scripts"].pop(script_id, None)
            for items in (prefs["layout"]["scriptOrder"], prefs.get("favorites", [])):
                if script_id in items:
                    items.remove(script_id)
            if not self.discover_scripts(removed=True):
                raise OSError("插件设置保存失败")
            self._initial_catalog = True
            return {"success": True}
        except OSError as exc:
            return {"success": False, "error": str(exc)}

    def rename_script_folder(self, script_id, new_name, changes):
        script = self.get_script_by_id(script_id)
        if not script:
            return {"success": False, "error": "找不到插件，请刷新工具箱。"}
        name = new_name.strip()
        if not name:
            return {"success": False, "error": "新名称不能为空"}
        invalid_chars = '<>:"/\\|?*'
        if any(char in name for char in invalid_chars):
            return {"success": False, "error": f"名称不能包含非法字符: {invalid_chars}"}
        if name in (".", "..") or os.path.isreserved(name):
            return {"success": False, "error": "请输入有效的 Windows 文件夹名称。"}
        if changes.get("category") in ("all", "全部工具", "收藏夹"):
            return {"success": False, "error": "分类名称不可用。"}

        old = self._scripts_dir / script["folder"]
        target = old.with_name(name)
        moved = old.name != name
        settings = self.user_preferences["scripts"][script_id]
        mappings = self.user_preferences["id_mappings"]
        if moved:
            if (target.exists() and old != target) or mappings.get(name, script_id) != script_id:
                return {"success": False, "error": f"文件夹 '{name}' 已存在"}
            # 插件自带的图标随目录移动，外部图标保留原路径。
            icon = changes.get("icon", settings.get("icon"))
            if icon:
                path = ROOT / icon
                if path.is_relative_to(old):
                    changes["icon"] = (target / path.relative_to(old)).relative_to(ROOT).as_posix()
            try:
                old.rename(target)
            except OSError as exc:
                return {"success": False, "error": f"重命名失败: {exc}"}
            del mappings[old.name]
            mappings[name] = script_id

        # 仍允许插件在源码中声明标题，用户改名优先，不改写 main.py。
        settings.pop("alias", None)
        if "title" in script:
            changes["alias"] = name
        if not self.save_script_settings(script_id, changes, force=True):
            if moved:
                try:
                    target.rename(old)
                except OSError as exc:
                    return {"success": False, "error": f"配置未保存，文件夹未能恢复：{exc}"}
            return {"success": False, "error": "配置保存失败，原名称已保留。"}

        script.update(name=name, title=name, folder=name, file_path=str(target / "main.py"))
        return {"success": True, "script_id": script_id, "new_name": name}

    def save_script_setting(self, script_id, key, value):
        return self.save_script_settings(script_id, {key: value})

    def save_script_settings(self, script_id, changes, *, force=False):
        value = changes.get("category")
        if value in ("all", "全部工具", "收藏夹"):
            return False
        settings = self.user_preferences["scripts"].get(script_id)
        if settings is None:
            return False
        if changes.get("hidden") is False and settings.get("hidden"):
            item = next((s for s in self.hidden_scripts() if s["id"] == script_id), None)
            if not item:
                return False
            try:
                if ScriptDiscovery._get_metadata_from_ast(self._scripts_dir / item["folder"] / "main.py") is None:
                    return False
            except (OSError, SyntaxError, ValueError, TypeError):
                return False
        if not force and all(k in settings and settings[k] == v for k, v in changes.items()):
            return True
        settings.update(changes)
        if value and value != '未分类':
            layout_prefs = self.user_preferences.setdefault('layout', {})
            category_order = layout_prefs.setdefault('categoryOrder', [])
            if value not in category_order:
                category_order.append(value)
                # 同时注册为自定义分类
                custom_categories = self.user_preferences.setdefault('custom_categories', [])
                if value not in custom_categories:
                    custom_categories.append(value)

        return self.save_user_preferences(self.user_preferences)

    def save_parameter_default(self, script_id, param_name, value):
        """保存特定脚本的特定参数的默认值"""
        scripts_config = self.user_preferences.setdefault('scripts', {})
        script_config = scripts_config.setdefault(script_id, {})
        param_defaults = script_config.setdefault('parameter_defaults', {})
        if param_name in param_defaults and param_defaults[param_name] == value:
            return True
        param_defaults[param_name] = value
        return self.save_user_preferences(self.user_preferences)
