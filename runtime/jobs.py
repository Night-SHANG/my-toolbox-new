"""Each tool has its own cancellable task and event history."""
from collections import deque
from pathlib import Path
from threading import Condition, RLock, Thread
import ctypes
from ctypes import wintypes
import json
import os
import re
import subprocess
import sys
import uuid
from runtime.commands import publish
from runtime.environment import hidden_install


class ProcessGroup:
    """Windows job handle prevents an orphan downloader after cancellation."""
    def __init__(self):
        self.handle = None
        if sys.platform != "win32":
            return
        api = ctypes.WinDLL("kernel32", use_last_error=True)
        self.api = api
        api.CreateJobObjectW.restype = wintypes.HANDLE
        api.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
        api.TerminateJobObject.argtypes = [wintypes.HANDLE, wintypes.UINT]
        api.CloseHandle.argtypes = [wintypes.HANDLE]
        self.handle = api.CreateJobObjectW(None, None)
        if not self.handle:
            raise ctypes.WinError(ctypes.get_last_error())

    def attach(self, proc):
        if self.handle and not self.api.AssignProcessToJobObject(self.handle, int(proc._handle)):
            code = ctypes.get_last_error()
            proc.kill()
            proc.wait()
            raise ctypes.WinError(code)

    def stop(self, proc):
        if self.handle:
            if not self.api.TerminateJobObject(self.handle, 1):
                raise ctypes.WinError(ctypes.get_last_error())
        elif proc.poll() is None:
            proc.terminate()

    def close(self):
        if self.handle:
            self.api.CloseHandle(self.handle)
            self.handle = None


class Job:
    def __init__(self, sid, kind, env):
        self.id = uuid.uuid4().hex
        self.sid, self.kind, self.env = sid, kind, env
        self.lock = Condition()
        self.events = deque()
        self.seq = 0
        self.state = "running"
        self.cancelled = False
        self.proc = None
        self.group = None

    def emit(self, kind, value):
        with self.lock:
            self.seq += 1
            self.events.append((self.seq,kind,value))
            self.lock.notify_all()

    def snapshot(self, since):
        with self.lock:
            # 等待期间释放锁，停止操作和新日志都能立即进入。
            self.lock.wait_for(lambda: self.seq != since or self.state != "running")
            # 每个任务只有一个工具页消费。确认已收到的批次不再占用后台内存。
            while self.events and self.events[0][0] <= since:
                self.events.popleft()
            events = list(self.events)
            if self.state != "running":
                self.events.clear()
            return dict(id=self.id, state=self.state, seq=self.seq, events=events)

    def cancel(self):
        with self.lock:
            if self.state == "running":
                self.cancelled = True
                if self.proc:
                    self.group.stop(self.proc)

    def execute(self, command, cwd, payload=None, structured=False, visible=False, output=None, progress=False):
        with self.lock:
            if self.cancelled:
                raise InterruptedError()
            self.emit("log", "执行命令：" + subprocess.list2cmdline(command))
            group = ProcessGroup()
            try:
                window = hidden_install() if self.kind == "install" else dict(
                    creationflags=0 if visible else getattr(subprocess, "CREATE_NO_WINDOW", 0))
                proc = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT, cwd=cwd, text=True, encoding="utf-8", errors="replace", **window)
                group.attach(proc)
            except Exception:
                group.close()
                raise
            self.group, self.proc = group, proc
        try:
            with proc.stdin:
                if payload is not None:
                    proc.stdin.write(json.dumps(payload, ensure_ascii=False))
            import_failed = False
            received = False
            for line in proc.stdout:
                line = line.rstrip()
                if output and line.lstrip().startswith(("{", "[")):
                    try:
                        data = json.loads(line)
                    except ValueError:
                        pass  # [INFO] 等日志行仍照常显示
                    else:
                        publish(output, data, self.emit)
                        received = True
                        continue
                if structured and line.startswith("@@gjx "):
                    try:
                        msg = json.loads(line[6:])
                        if isinstance(msg, dict) and msg.get("kind") in {"set","progress","notice","rows","state","choices"}:
                            self.emit(msg["kind"],msg.get("value"))
                            continue
                    except ValueError:
                        pass
                if progress and "%" in line:
                    matched = re.search(r'(?<![\d.])(\d{1,3}(?:\.\d+)?)\s*%', line)
                    if matched and float(matched[1]) <= 100:
                        self.emit("progress",float(matched[1]))
                if line:
                    if line.startswith(("ImportError:", "ModuleNotFoundError:")) or ": No module named " in line:
                        import_failed = True
                    self.emit("log",line)
            code = proc.wait()
            if self.cancelled:
                raise InterruptedError()
            if code:
                if self.kind == "install":
                    raise RuntimeError(f"退出码 {code}")
                if import_failed:
                    raise ImportError(f"插件导入失败，退出码 {code}")
                raise RuntimeError(f"... 脚本执行失败 (退出码: {code}) ...")
            if output and not received:
                raise ValueError("未收到结果，请让脚本用一行输出 JSON 数组或对象")
        finally:
            with self.lock:
                if proc.poll() is None:
                    group.stop(proc)
                    proc.wait()
                proc.stdout.close()
                group.close()
                self.proc = self.group = None

    def run(self, fn):
        try:
            fn(self)
            outcome = "done"
        except Exception as exc:
            outcome = "failed"
            if not self.cancelled:
                self.emit("log", str(exc))
        with self.lock:
            self.state = "cancelled" if self.cancelled else outcome
            self.lock.notify_all()


class Jobs:
    def __init__(self):
        self.lock = RLock()
        self.items = {}
        self.closed = False

    def start(self, sid, kind, env, fn):
        with self.lock:
            if self.closed:
                return {"error": "工具箱正在关闭"}
            job = Job(sid,kind,env)
            self.items[job.id] = job
            Thread(target=job.run, args=(fn,), daemon=True).start()
            return {"id":job.id}

    def active(self, env=None):
        with self.lock:
            return [item for item in self.items.values() if item.state=="running"
                    and (env is None or item.env == env)]

    def shutdown(self):
        with self.lock:
            self.closed = True
            for job in self.active():
                job.cancel()
