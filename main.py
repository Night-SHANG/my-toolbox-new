import sys
import mimetypes
from core.paths import APP_ICON, APP_ID, configure, ROOT

configure()


def main():
    if sys.platform == "win32":
        import ctypes
        ctypes.oledll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
    import webview
    from core.api import Api
    # 独立的本机地址，避免 WebView2 在更新后混用不同版本的界面模块。
    webview.settings["DEFAULT_HTTP_PORT"] = 0
    api = Api()
    window = webview.create_window("工具箱", str(ROOT / "gui/index.html"),
                                   js_api=api, width=1160, height=810, min_size=(800, 600))
    api.set_window(window)
    if sys.platform == "win32":
        window.events.before_show += lambda: window.native.CenterToScreen()
        # WebView2 初始化期间准备本机文件类型，避免首个页面请求等待注册表读取。
        window.events.shown += mimetypes.init
    window.events.closing += api._closing
    window.events.closed += api._shutdown
    webview.start(icon=str(APP_ICON), private_mode=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        import ctypes
        import traceback
        from pathlib import Path
        from tempfile import gettempdir
        path = Path(gettempdir()) / "toolbox-startup-error.log"
        path.write_text(traceback.format_exc(),encoding="utf-8")
        ctypes.windll.user32.MessageBoxW(None,f"工具箱启动失败。{exc}\n详细记录保存在 {path}","工具箱",16)
