"""生成桌面快捷方式，使用 Windows Shell 自带的 COM 接口。"""
import ctypes as c
from uuid import UUID

from core.paths import APP_ICON, APP_ID, ROOT


def guid(value):
    return (c.c_byte * 16).from_buffer_copy(UUID(value).bytes_le)


def method(index, name, *args):
    """按 Windows SDK 的 COM 接口方法顺序绑定，HRESULT 失败时由 ctypes 报错。"""
    return c.WINFUNCTYPE(c.HRESULT, *args)(index, name)


def create_shortcut(destination):
    python = ROOT / "venv/Scripts/pythonw.exe"
    main = ROOT / "main.py"
    for path in (python, main, APP_ICON):
        if not path.is_file():
            raise FileNotFoundError(path)

    # IShellLinkW、IPropertyStore 和 IPersistFile 共用同一个 ShellLink 对象。
    link, store, file = c.c_void_p(), c.c_void_p(), c.c_void_p()
    query = method(0, "QueryInterface", c.c_void_p, c.c_void_p)
    release = c.WINFUNCTYPE(c.c_ulong)(2, "Release")
    c.oledll.ole32.CoInitialize(None)
    try:
        c.oledll.ole32.CoCreateInstance(
            guid("00021401-0000-0000-C000-000000000046"), None, 1,
            guid("000214F9-0000-0000-C000-000000000046"), c.byref(link))
        method(20, "SetPath", c.c_wchar_p)(link, str(python))
        method(9, "SetWorkingDirectory", c.c_wchar_p)(link, str(ROOT))
        method(11, "SetArguments", c.c_wchar_p)(link, f'-B "{main}"')
        method(17, "SetIconLocation", c.c_wchar_p, c.c_int)(link, str(APP_ICON), 0)

        query(link, guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), c.byref(store))
        key = c.create_string_buffer(20)
        c.oledll.propsys.PSGetPropertyKeyFromName("System.AppUserModel.ID", key)
        value = c.create_string_buffer(24)
        # VT_LPWSTR 数据从 PROPVARIANT 的第 8 字节开始，字符串由调用方持有。
        text = c.create_unicode_buffer(APP_ID)
        c.c_ushort.from_buffer(value).value = 31
        c.c_void_p.from_buffer(value, 8).value = c.addressof(text)
        method(6, "SetValue", c.c_void_p, c.c_void_p)(store, key, value)
        query(link, guid("0000010B-0000-0000-C000-000000000046"), c.byref(file))
        method(6, "Save", c.c_wchar_p, c.c_int)(file, str(destination), 1)
    finally:
        for interface in (file, store, link):
            if interface:
                release(interface)
        c.windll.ole32.CoUninitialize()


if __name__ == "__main__":
    from pathlib import Path

    desktop = c.create_unicode_buffer(260)
    c.oledll.shell32.SHGetFolderPathW(None, 0x10, None, 0, desktop)
    create_shortcut(Path(desktop.value) / "工具箱.lnk")
    print("桌面快捷方式已生成。")
