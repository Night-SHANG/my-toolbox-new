import subprocess
from core.paths import ROOT

python = ROOT / "venv/Scripts/pythonw.exe"
main = ROOT / "main.py"
if not python.is_file() or not main.is_file():
    import ctypes
    error = (f"错误: 虚拟环境未找到! 请先运行: python -m venv venv\n期望路径: {python}"
             if not python.is_file() else f"错误: 主程序文件不存在! 请检查路径: {main}")
    ctypes.windll.user32.MessageBoxW(None, error, "工具箱", 16)
    raise SystemExit(1)
subprocess.Popen([str(python), "-B", str(main)], cwd=ROOT)
