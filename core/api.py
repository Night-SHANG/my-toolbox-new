"""
API层 - 处理GUI与核心功能之间的通信
"""
from runtime.setup import inspect_env, create_environment, mark_ready
from pathlib import Path
from core.script_manager import ScriptManager
from runtime.jobs import Jobs
from runtime.bridge import Workspace
from core.paths import ROOT, environment_dir
from core.venv_manager import VenvManager


class Api(Workspace):
    def __init__(self):
        self._base_dir = ROOT
        self.script_manager = ScriptManager()
        self._jobs = Jobs()
        # 将 VenvManager 初始化放在这里
        self.venv_manager = VenvManager(base_dir=ROOT)
        self._window = None  # 使用私有属性防止被暴露到前端
    def set_window(self, window):
        """设置窗口对象（避免在初始化时直接暴露复杂对象）"""
        self._window = window

    def get_scripts(self):
        """获取所有脚本信息"""
        scripts=self.script_manager.get_all_scripts()
        mark_ready(self.venv_manager, scripts)
        return scripts

    def get_catalog(self):
        scripts = self.get_scripts()
        settings = self.script_manager.user_preferences["scripts"]
        return {"scripts": scripts, "categories": self.get_category_order(),
                "checkOnOpen": [sid for sid, prefs in settings.items() if prefs.get("check_on_open")],
                "unavailable": self.script_manager.unavailable,
                "present": list(self.script_manager.present)}

    def get_script_categories(self):
        """获取脚本分类"""
        return self.script_manager.get_categories()

    def search_scripts(self, query):
        """搜索脚本"""
        return self.script_manager.search_scripts(query)

    def get_user_preferences(self):
        """获取用户偏好设置"""
        return self.script_manager.get_user_preferences()

    def save_user_preferences(self, preferences):
        """保存用户偏好设置"""
        return self.script_manager.save_user_preferences(preferences)

    def save_script_order(self, script_order):
        """保存脚本排序"""
        return self.script_manager.save_script_order(script_order)

    def get_script_order(self):
        """获取脚本排序"""
        return self.script_manager.get_script_order()

    def save_category_order(self, category_order):
        """保存分类排序"""
        return self.script_manager.save_category_order(category_order)

    def get_category_order(self):
        """获取分类排序"""
        return self.script_manager.get_categories()

    def open_script_folder(self, file_path):
        """打开脚本所在文件夹"""
        import os
        import subprocess
        import sys
        
        folder_path = os.path.dirname(file_path)
        try:
            if sys.platform == "win32":
                os.startfile(folder_path)
            elif sys.platform == "darwin":  # macOS
                subprocess.run(["open", folder_path])
            else:  # Linux
                subprocess.run(["xdg-open", folder_path])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def get_default_icons(self):
        from core.icon_manager import IconManager
        manager = IconManager(self._base_dir)
        return {"success": True, "icons": manager.get_default_icons()}

    def get_script_folder_icons(self, script_file_path):
        from core.icon_manager import IconManager
        icons = IconManager(self._base_dir).get_available_icons_in_folder(Path(script_file_path).parent)
        return {"success": True, "icons": icons}

    def rename_custom_category(self, old, new):
        return self.script_manager.rename_custom_category(old, new)

    def add_custom_category(self, category_name):
        """添加自定义分类"""
        return self.script_manager.add_custom_category(category_name)

    def remove_custom_category(self, category_name):
        """移除自定义分类"""
        return self.script_manager.remove_custom_category(category_name)

    def assign_script_to_category(self, script_id, category_name):
        """将脚本分配到指定分类"""
        return self.script_manager.assign_script_to_category(script_id, category_name)
    
    def update_script_metadata(self, script_id, metadata_changes):
        changes = {k: metadata_changes[k] for k in ("icon","category") if k in metadata_changes}
        icon = changes.get("icon")
        if icon and Path(icon).is_relative_to(self._base_dir):
            changes["icon"] = Path(icon).relative_to(self._base_dir).as_posix()
        if "name" in metadata_changes or "alias" in metadata_changes:
            if any(job.sid == script_id for job in self._jobs.active()):
                return {"success": False, "error": "插件正在运行，请先停止任务再改名。"}
            name = metadata_changes.get("name", metadata_changes.get("alias"))
            return self.script_manager.rename_script_folder(script_id, name, changes)
        saved = self.script_manager.save_script_settings(script_id, changes)
        return {"success": saved, "error": "" if saved else "分类名称不可用或设置写入失败"}

    def rename_script_folder(self, script_id, new_name):
        return self.update_script_metadata(script_id, {"name": new_name})

    def get_hidden_scripts(self):
        return list(self.script_manager.hidden_scripts())

    def delete_script(self, script_id):
        if any(job.sid == script_id for job in self._jobs.active()):
            return {"success": False, "error": "请先停止任务"}
        return self.script_manager.delete_script(script_id)

    def hide_script(self, script_id):
        return {"success":self.save_script_setting(script_id,"hidden",True)}

    def open_file_dialog(self):
        result = self.show_file_dialog(dict(
            dialog_type=10, directory=".", allow_multiple=False,
            file_types=('Image Files (*.ico;*.png;*.jpg;*.jpeg;*.gif;*.svg)',)
        ))
        files = result.get("files")
        if not files:
            return {"success": False, "error": result.get("error", "No file selected")}
        return {"success": True, "file_path": files if isinstance(files, str) else files[0]}

    def set_custom_script_icon(self, script_id, icon_path):
        from core.icon_manager import IconManager
        script = self.script_manager.get_script_by_id(script_id)
        if not script:
            return {"success": False, "error": "找不到脚本"}
        result = IconManager(self._base_dir).set_custom_icon(Path(script["file_path"]).parent, icon_path)
        if result["success"]:
            result.update(self.update_script_metadata(script_id, {"icon": result["icon_path"]}))
        return result

    def get_script_icon(self, script_file_path):
        """获取脚本的图标路径"""
        from core.icon_manager import IconManager
        
        script_path = Path(script_file_path)
        script_folder = script_path.parent
        
        icon_manager = IconManager(self._base_dir)
        icon_path = icon_manager.get_script_icon(script_folder)
        
        return {"success": True, "icon_path": icon_path}
    
    def get_icon_as_base64(self, icon_path):
        """将图标文件转换为base64格式以供前端显示"""
        import base64
        
        try:
            icon_file = Path(icon_path)
            # 【重要修复】如果路径是相对路径，则基于项目根目录拼接成绝对路径
            if not icon_file.is_absolute():
                icon_file = self._base_dir / icon_file

            # 检测文件类型
            mime_type = self._get_mime_type(icon_file.suffix.lower())
            if not mime_type:
                return {"success": False, "error": f"不支持的文件类型: {icon_file.suffix}"}
            
            with open(icon_file, 'rb') as f:
                file_content = f.read()
                base64_content = base64.b64encode(file_content).decode('utf-8')
                
            return {
                "success": True, 
                "base64_data": f"data:{mime_type};base64,{base64_content}",
                "mime_type": mime_type
            }
        except FileNotFoundError:
            return {"success": False, "error": "图标文件不存在"}
        except OSError as e:
            return {"success": False, "error": str(e)}

    def _get_mime_type(self, file_extension):
        """获取文件扩展名对应的MIME类型"""
        mime_types = {
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.gif': 'image/gif',
            '.ico': 'image/x-icon',
            '.svg': 'image/svg+xml'
        }
        return mime_types.get(file_extension, None)

    # --- 虚拟环境管理 API ---

    def get_venvs(self):
        """获取所有虚拟环境的列表"""
        return self.venv_manager.refresh()

    def list_venv_packages(self, venv_name):
        return self.venv_manager.list_packages(venv_name)

    def manage_environment(self, operation, name, spec=""):
        manager = self.venv_manager
        def change(job):
            if operation == "create":
                create_environment(job, manager, name)
                return
            info = manager.get_venvs().get(name)
            if not info or (name != "default" and not info.get("editable")):
                raise ValueError("请选择可编辑的插件环境")
            from packaging.requirements import Requirement
            package = Requirement(spec)
            if operation == "install":
                command = manager.install_package(name, spec)
            elif operation == "uninstall":
                command = manager.uninstall_package(name, package.name)
            else:
                raise ValueError("无效操作")
            if not command:
                raise ValueError("请检查环境路径")
            job.execute(command, environment_dir(manager._venvs_dir, info))
        return self._jobs.start("@environment", "install", name, change)

    def check_script_dependencies(self, script_id, venv_name):
        """检查脚本在指定环境中的依赖满足状态"""
        script = self.script_manager.get_script_by_id(script_id)
        if not script:
            return {"success": False, "error": "找不到脚本"}
        
        result = inspect_env(self.venv_manager, venv_name, script)
        if result.get("error"):
            return {"success": False, "error": result["error"]}
        return {"success": True, "dependencies_status": [
            {"requirement": p["spec"], "name": p["name"],
             "status": p["state"], "installed_version": p["version"]}
            for p in result["packages"]
        ]}

    def rename_venv(self, old_name, new_name):
        """重命名虚拟环境"""
        if self._jobs.active(old_name):
            return {"success":False,"error":"环境正在使用"}
        result = self.venv_manager.rename_venv(old_name,new_name)
        if result["success"]:
            preferences = self.script_manager.user_preferences
            bound = [p for p in preferences["scripts"].values() if p.get("venv", "default") == old_name]
            for prefs in bound:
                prefs["venv"] = new_name
            if bound and not self.script_manager.save_user_preferences(preferences):
                rollback = self.venv_manager.rename_venv(new_name, old_name)
                return {"success":False,"error":"插件绑定保存失败，已撤销改名" if rollback["success"] else "环境已改名，插件绑定未能保存"}
            for script in self.script_manager.scripts:
                if script["environment"] == old_name:
                    script["environment"] = new_name
        return result

    def delete_venv(self, venv_name):
        """删除虚拟环境"""
        if self._jobs.active(venv_name):
            return {"success": False, "error": "请先停止相关任务"}
        preferences = self.script_manager.user_preferences
        bound = {sid: p for sid, p in preferences["scripts"].items() if p.get("venv") == venv_name}
        if not bound or venv_name == "default":
            return self.venv_manager.delete_venv(venv_name)

        # 先保存绑定，避免配置写入失败后插件仍指向已删除的目录。
        loaded = {s["id"]: s for s in self.script_manager.scripts}
        loaded.update(self.script_manager.hidden_sessions)
        for sid, prefs in bound.items():
            prefs["venv"] = "default"
            # 未加载的隐藏插件或暂时移走的插件，在下次发现时再判断是否声明了依赖。
            if sid not in loaded or loaded[sid].get("dependencies"):
                prefs["check_on_open"] = True
        if not self.script_manager.save_user_preferences(preferences):
            return {"success": False, "error": "插件绑定保存失败"}
        result = self.venv_manager.delete_venv(venv_name)
        if not result["success"]:
            for prefs in bound.values():
                prefs["venv"] = venv_name
                prefs.pop("check_on_open", None)
            if not self.script_manager.save_user_preferences(preferences):
                result["error"] += "，插件绑定恢复失败"
            return result
        result["checkOnOpen"] = [sid for sid, prefs in bound.items() if prefs.get("check_on_open")]
        for sid in bound:
            if sid in loaded:
                script = loaded[sid]
                script["environment"] = "default"
                script["ready"] = True
        return result

    def show_file_dialog(self, options):
        """显示一个通用的文件/文件夹选择对话框"""
        if not self._window:
            return {"success": False, "error": "窗口对象不可用"}
        
        try:
            # pywebview.OPEN_DIALOG = 10, pywebview.FOLDER_DIALOG = 20, pywebview.SAVE_DIALOG = 30
            result = self._window.create_file_dialog(**options)
            return {"success": True, "files": result}
        except Exception as e:
            return {"success": False, "error": str(e)}
    def save_script_setting(self, script_id, key, value):
        """保存脚本的单个设置项"""
        if key in ("icon", "alias"):
            return self.update_script_metadata(script_id, {key: value})["success"]
        return self.script_manager.save_script_setting(script_id, key, value)

    def save_parameter_default(self, script_id, param_name, value):
        """保存特定脚本的特定参数的默认值"""
        return self.script_manager.save_parameter_default(script_id, param_name, value)


