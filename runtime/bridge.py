from core.paths import ROOT, LOCK
from runtime.setup import inspect_env, install, create_environment
from runtime.commands import arguments, substitute
from pathlib import Path
import base64
import mimetypes
import re
import socket
import json
import os


class Workspace:
    def code_tokens(self, text, language):
        import builtins
        import io
        import keyword
        import tokenize

        words = {"true", "false", "null"} if language == "json" else set(keyword.kwlist)
        functions = set() if language == "json" else {k for k in dir(builtins) if not k.startswith("_")}
        styles = {tokenize.NUMBER: "number", tokenize.STRING: "string", tokenize.COMMENT: "comment"}
        parts, names = [], {}
        offsets = [0]
        for line in text.split("\n"):
            offsets.append(offsets[-1] + len(line) + 1)
        last = 0
        try:
            for token in tokenize.generate_tokens(io.StringIO(text).readline):
                style = styles.get(token.type)
                if token.type == tokenize.NAME:
                    names.setdefault(token.start[0]-1, []).append(token.string)
                    style = "keyword" if token.string in words else "builtin" if token.string in functions else None
                if style:
                    start = offsets[token.start[0]-1] + token.start[1]
                    if last < start:
                        parts.append(["", text[last:start]])
                    parts.append([style, token.string])
                    last = start + len(token.string)
        except (tokenize.TokenError, IndentationError):
            pass  # 输入中的代码允许括号、字符串尚未闭合。
        parts.append(["", text[last:]])
        return {"parts": parts, "words": sorted(functions | words), "names": names}

    def list_directory(self, sid, path):
        if not path:
            return {"path": "", "parent": "", "entries": [
                {"name": drive, "path": drive, "folder": True} for drive in os.listdrives()
            ]}
        base = Path(self._plugin(sid)["file_path"]).parent
        directory = Path(os.path.abspath(base / path))
        try:
            with os.scandir(directory) as files:
                entries = [{"name": f.name, "path": f.path, "folder": f.is_dir()} for f in files]
        except OSError as exc:
            return {"error": str(exc)}
        entries.sort(key=lambda item: (not item["folder"], item["name"].casefold()))
        return {"path": str(directory), "parent": str(directory.parent) if directory.parent != directory else "",
                "entries": entries}

    def _plugin(self, sid):
        script = self.script_manager.get_script_by_id(sid) or self.script_manager.hidden_sessions.get(sid)
        if not script:
            raise LookupError("插件已移除，请刷新工具箱")
        return script

    def _env(self, sid):
        return self.script_manager.user_preferences["scripts"].get(sid,{}).get("venv","default")

    def _remember_default(self, sid):
        # 初始选中的 default 不会触发下拉框的切换事件。
        with LOCK:
            if "venv" not in self.script_manager.user_preferences["scripts"][sid]:
                self.bind_tool(sid, "default")

    def check_tool(self, sid, name):
        result = inspect_env(self.venv_manager, name, self._plugin(sid))
        if name == "default":
            if result["ready"]:
                self._remember_default(sid)
            manager = self.script_manager
            with LOCK:
                prefs = manager.user_preferences["scripts"].get(sid, {})
                if prefs.pop("check_on_open", None) and not manager.save_user_preferences(manager.user_preferences):
                    raise IOError("插件设置保存失败")
        return result

    def bind_tool(self, sid, name):
        if self.script_manager.user_preferences["scripts"][sid].get("venv") == name:
            return
        with LOCK:
            if not self.script_manager.save_script_setting(sid,"venv",name):
                raise IOError("环境绑定保存失败")
            item = self.script_manager.get_script_by_id(sid)
            if item:
                item["environment"] = name
                item["ready"] = True

    def create_tool_env(self, sid, name):
        self._plugin(sid)
        return self._jobs.start(sid,"install",name,lambda job: create_environment(job,self.venv_manager,name))

    def install_tool(self, sid, name):
        script = self._plugin(sid)
        def run(job):
            install(job, self.venv_manager, script, name)
            if name == "default":
                self._remember_default(sid)
            job.emit("log","✅ 操作完成。")
        return self._jobs.start(sid,"install",name,run)

    def run_tool(self, sid, action, payload):
        script = self._plugin(sid)
        name = self._env(sid)
        path = Path(script["file_path"])
        kind = script.get("kind","script")
        config = script.get("actions",{}).get(action)
        if action not in script.get("actions", {}) and (action != "run" or kind == "interactive"):
            return {"error":"未注册的操作"}
        if isinstance(config,str):
            config = {"handler":config}
        config = config or {}
        if (kind == "interactive" or action != "run") and "args" not in config and not config.get("handler"):
            return {"error":"操作未指定 args 或处理函数"}
        def run(job):
            interpreter = self.venv_manager.get_python_executable_for_venv(name)
            if not interpreter:
                job.emit("repair","未找到该环境的 Python 解释器。")
                raise ValueError("请检查环境路径")
            python = [interpreter,"-B","-X","utf8","-u"]
            params = payload.get("values",{})
            cwd = path.parent
            if "args" in config:
                command = [*python, str(path), *arguments(config, payload)]
                options = dict(output=config.get("output"))
                if "stdin" in config:
                    key = config["stdin"]
                    options["payload"] = params if key == "*" else params[key]
            elif config.get("handler"):
                handler = config["handler"]
                if not re.fullmatch(r"[\w.]+:\w+",handler):
                    raise ValueError("请使用 模块名:函数名")
                command = [*python,str(ROOT/"runtime/worker.py")]
                options = dict(payload=dict(payload,handler=handler),structured=True)
            elif kind in ("app","service") and script.get("command"):
                parts = script["command"]
                if not isinstance(parts,list) or not parts:
                    raise ValueError("command 需要程序和参数数组")
                exe = interpreter if parts[0]=="{python}" else str((path.parent/parts[0]).resolve())
                args = parts[1:]
                if any("{port}" in p for p in args):
                    with socket.socket() as sock:
                        sock.bind(("127.0.0.1",0))
                        port = str(sock.getsockname()[1])
                    job.emit("notice","本机端口 "+port)
                    args = [p.replace("{port}",port) for p in args]
                args = [substitute(p, params, {}) for p in args]
                command = [exe,*args]
                options = dict(visible=kind=="app")
            else:
                cmd = self.script_manager.build_command(script, params)
                cwd = ROOT
                command = [*python,*cmd]
                options = dict(structured=bool(script.get("ui")))
            try:
                job.execute(command,cwd,progress=config.get("progress",script.get("progress",False)),**options)
            except ImportError:
                job.emit("repair","插件导入失败，请点击右上角的“修复运行环境”。详细错误见日志。")
                raise
        return self._jobs.start(sid,kind,name,run)

    def task_events(self,sid,token,since):
        job = self._jobs.items.get(token)
        if job and job.sid == sid:
            result = job.snapshot(since)
            if result["state"] != "running":
                with self._jobs.lock:
                    self._jobs.items.pop(token, None)
            return result
        return {"state":"expired","events":[],"seq":since}

    def stop_task(self,sid,token):
        job = self._jobs.items.get(token)
        if job and job.sid == sid:
            job.cancel()
            return True
        return False

    def enable_file_drop(self):
        if not self._window or getattr(self, '_drop_bound', False):
            return

        def receive(event):
            paths = [f['pywebviewFullPath'] for f in event['dataTransfer']['files']
                     if f.get('pywebviewFullPath')]
            if paths:
                target = 'file-list-' + str(event['detail'])
                self._window.evaluate_js(
                    'document.getElementById('+json.dumps(target)+')'
                    '?.dispatchEvent(new CustomEvent("tool-files",{detail:'+json.dumps(paths)+'}))')

        self._window.dom.get_element('#file-drop-target').on('drop', receive)
        self._drop_bound = True

    def save_export(self, fmt, content):
        if fmt not in ('csv', 'json', 'png'):
            raise ValueError('仅支持 CSV、JSON 和 PNG')
        name = '裁剪图' if fmt == 'png' else '表格'
        result = self.show_file_dialog(dict(dialog_type=30, save_filename=name+'.'+fmt,
                                            file_types=[f'{fmt.upper()} (*.{fmt})']))
        if not result.get('files'):
            return result
        files = result['files']
        target = Path(files if isinstance(files, str) else files[0])
        if target.suffix.lower() != '.'+fmt:
            return {'error': '扩展名需要为 .'+fmt}
        try:
            if fmt == 'png':
                target.write_bytes(base64.b64decode(content))
            else:
                target.write_text(content, encoding='utf-8', newline='')
        except OSError as error:
            return {'error': str(error)}
        return {'saved': True}

    def read_media(self,sid,filename):
        path = Path(self._plugin(sid)["file_path"]).parent / filename
        mime = mimetypes.guess_type(path.name)[0] or ""
        if not mime.startswith(("image/","video/","audio/")) or path.stat().st_size > 32*1024**2:
            raise ValueError("请选择 32 MB 内的图片、音频或视频")
        return "data:"+mime+";base64,"+base64.b64encode(path.read_bytes()).decode("ascii")

    def _closing(self):
        if self._jobs.active():
            return self._window.create_confirmation_dialog("退出工具箱","仍有任务运行。停止这些任务并退出？")
        return True

    def _shutdown(self):
        self._jobs.shutdown()

