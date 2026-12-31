"""
用户偏好管理器 - 负责用户偏好设置和配置管理
"""
import json
from copy import deepcopy
from uuid import uuid4
from core.paths import LOCK, save_json
from pathlib import Path
from typing import Dict, Any


class UserPreferences:
    def __init__(self, user_profile_file: Path):
        self._user_profile_file = user_profile_file
        self._backup = user_profile_file.with_suffix(".json.bak")
        self._saved = None
        self.load_user_preferences()

    def get_user_preferences(self) -> Dict[str, Any]:
        """获取用户偏好设置"""
        return self.user_preferences

    def save_user_preferences(self, preferences: Dict[str, Any]) -> bool:
        """保存用户偏好设置"""
        try:
            with LOCK:
                if preferences != self._saved:
                    if self._saved is not None:
                        save_json(self._backup, self._saved)
                    save_json(self._user_profile_file, preferences)
                    self._saved = deepcopy(preferences)
                self.user_preferences = preferences
            return True
        except (OSError, TypeError, ValueError) as e:
            self.load_user_preferences()
            print(f"保存用户偏好设置时出错: {e}")
            return False

    @staticmethod
    def _read(path):
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        if not isinstance(data, dict):
            raise ValueError("配置格式错误")
        for key in ("scripts", "layout", "id_mappings"):
            if not isinstance(data.get(key, {}), dict):
                raise ValueError(key)
        for values in (data.get("favorites", []), data.get("custom_categories", []),
                       data.get("layout", {}).get("scriptOrder", []), data.get("layout", {}).get("categoryOrder", [])):
            if not isinstance(values, list) or any(not isinstance(v, str) for v in values):
                raise ValueError("配置列表格式错误")
        if any(not isinstance(sid, str) for sid in data.get("id_mappings", {}).values()):
            raise ValueError("id_mappings")
        for settings in data.get("scripts", {}).values():
            if not isinstance(settings, dict) or not isinstance(settings.get("parameter_defaults", {}), dict):
                raise ValueError("scripts")
            if any(not isinstance(settings.get(key, ""), str) for key in ("venv", "category")):
                raise ValueError("scripts")
        return data

    def load_user_preferences(self):
        path = self._user_profile_file
        self._saved = None
        damaged = False
        try:
            data = self._read(path)
        except FileNotFoundError:
            data = None
        except ValueError:
            damaged = True
            path.rename(path.with_suffix(".json." + uuid4().hex[:8] + ".corrupt"))
            try:
                data = self._read(self._backup)
            except (FileNotFoundError, ValueError):
                data = None
        if data is None:
            self.user_preferences = {
                "scripts": {},
                "layout": {},
                "favorites": [],
                "categories": {},
                "custom_categories": []  # 添加自定义分类，不包含系统分类
            }
        else:
            self.user_preferences = data
            self.user_preferences.setdefault("scripts", {})
            self.user_preferences.setdefault("layout", {})
            self._saved = deepcopy(self.user_preferences)
        if damaged:
            save_json(path, self.user_preferences)
            self._saved = deepcopy(self.user_preferences)
