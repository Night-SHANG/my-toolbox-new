"""
脚本组织管理器 - 负责脚本排序和分类管理
"""
from typing import List, Dict, Any, Optional


class ScriptOrganization:
    def __init__(self, user_preferences):
        self.user_preferences = user_preferences
        self.scripts = []

    def get_categories(self) -> List[str]:
        """侧栏只显示手动分类和有可见插件的自动分类。"""
        visible = set(self.user_preferences.get("custom_categories", []))
        visible.update(script["category"] for script in self.scripts)
        return [name for name in self.get_category_order() if name in visible]

    def search_scripts(self, query: str) -> List[Dict[str, Any]]:
        """搜索脚本"""
        query = query.lower()
        results = []
        for script in self.scripts:
            if (query in script.get('name', '').lower() or 
                query in script.get('description', '').lower() or 
                query in script.get('category', '').lower()):
                results.append(script)
        return results

    def add_custom_category(self, category_name):
        """添加自定义分类"""
        custom_categories = self.user_preferences.get("custom_categories", [])
        if not category_name.strip() or category_name in ("all", "全部工具", "未分类", "收藏夹") or category_name in self.get_categories():
            return False
        if category_name not in custom_categories:
            custom_categories.append(category_name)
            self.user_preferences["custom_categories"] = custom_categories
            return True
        return False

    def remove_custom_category(self, category_name):
        """移除分类（不区分来源），并重置相关脚本为未分类"""
        # 1. 从 custom_categories 列表移除（如果存在）
        custom_categories = self.user_preferences.get("custom_categories", [])
        if category_name in custom_categories:
            custom_categories.remove(category_name)
            self.user_preferences["custom_categories"] = custom_categories

        # 2. 从 categoryOrder 移除
        layout_prefs = self.user_preferences.setdefault('layout', {})
        category_order = layout_prefs.setdefault('categoryOrder', [])
        if category_name in category_order:
            category_order.remove(category_name)

        # 3. 将所有属于该分类的脚本重置为 '未分类'（只操作 user_profile）
        for script_id, script_info in self.user_preferences.get("scripts", {}).items():
            if script_info.get("category") == category_name:
                script_info["category"] = "未分类"

        return True

    def _save_order(self, key, submitted, save_func):
        # 仅替换本次可见的位置，隐藏项和搜索筛选掉的项保持原位。
        layout = self.user_preferences.setdefault("layout", {})
        previous = layout.get(key, [])
        order = list(dict.fromkeys(submitted))
        moved = set(order)
        items = iter(order)
        merged = [next(items) if item in moved else item for item in dict.fromkeys(previous)]
        merged.extend(items)
        if merged == previous:
            return True
        layout[key] = merged
        return save_func(self.user_preferences)

    def save_script_order(self, script_order, save_func):
        return self._save_order("scriptOrder", script_order, save_func)

    def get_script_order(self):
        return self.user_preferences.get("layout", {}).get("scriptOrder", [])

    def save_category_order(self, category_order, save_func):
        return self._save_order("categoryOrder", category_order, save_func)

    def get_category_order(self):
        return self.user_preferences.get("layout", {}).get("categoryOrder", [])
