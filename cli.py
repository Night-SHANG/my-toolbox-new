"""
工具箱 CLI 入口 - 供 AI 通过命令行调用工具箱脚本
不修改任何现有工具箱代码，只读取现有配置文件。

用法：
    python cli.py list [--json]                 # 列出所有可用脚本
    python cli.py info <脚本文件夹名> [--json]   # 查看脚本详情和参数
    python cli.py venvs                   # 列出所有虚拟环境
    python cli.py run <脚本文件夹名> [参数] # 运行脚本
"""
import sys
import json
import ast
from core.paths import ROOT, SCRIPTS, PROFILE, configure, environment_dir, folder_for
from runtime.commands import command_actions
import subprocess
from pathlib import Path
from functools import cache

# 强制 stdout 使用 UTF-8 编码（Windows CMD 默认 GBK 不支持 emoji）
if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')


VENVS_DIR = ROOT / "venvs"
VENVS_CONFIG = VENVS_DIR / "venvs.json"


@cache
def load_json(filepath):
    """加载 JSON 文件"""
    if filepath.exists():
        with open(filepath, 'r', encoding='utf-8-sig') as f:
            return json.load(f)
    return {}


def get_metadata_from_script(script_folder):
    """用 AST 解析脚本的 get_metadata() 返回值（不执行脚本代码）"""
    main_py = folder_for(script_folder) / "main.py"
    try:
        source = main_py.read_text(encoding='utf-8-sig')
        tree = ast.parse(source)

        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef) and node.name == 'get_metadata':
                for child in ast.walk(node):
                    if isinstance(child, ast.Return) and child.value:
                        metadata = ast.literal_eval(child.value)
                        if not isinstance(metadata, dict):
                            return None
                        if metadata.get('kind') == 'interactive' or metadata.get('command'):
                            metadata['_gui_only'] = all(
                                isinstance(n, (ast.FunctionDef, ast.Import, ast.ImportFrom, ast.ClassDef))
                                or (isinstance(n, ast.Expr) and isinstance(n.value, ast.Constant))
                                for n in tree.body)
                        return metadata
    except (OSError, SyntaxError, TypeError, ValueError, RecursionError):
        return None
    return None


def get_venv_for_script(script_folder):
    """查询脚本使用的虚拟环境名称"""
    profile = load_json(PROFILE)
    id_mappings = profile.get('id_mappings', {})
    scripts_config = profile.get('scripts', {})

    # 通过文件夹名找到脚本ID
    script_id = id_mappings.get(script_folder)
    if script_id and script_id in scripts_config:
        return scripts_config[script_id].get('venv', 'default')
    return 'default'


def get_python_executable(venv_name):
    """获取虚拟环境的 python.exe 路径"""
    venvs_config = load_json(VENVS_CONFIG)
    venvs = venvs_config.get('venvs', {})

    if venv_name not in venvs:
        return None
    venv_path = environment_dir(VENVS_DIR, venvs[venv_name])

    python_path = venv_path / "Scripts" / "python.exe"
    return str(python_path) if python_path.is_file() else None


def choice_labels(choices):
    return [str(c.get('value', c.get('label', '')) if isinstance(c, dict) else c) for c in choices]


def command_help(folder, metadata):
    commands = command_actions(metadata)
    if not commands:
        return []
    prefix = f'python cli.py run "{folder}"'
    lines = [f'查看脚本用法 · `{prefix} --help`', '按钮参数模板（花括号内填写实际值，多选用空格分隔）']
    for name, spec in commands.items():
        args = subprocess.list2cmdline(spec["args"])
        source = f'，标准输入读取 JSON（{spec["stdin"]}）' if "stdin" in spec else ""
        lines.append(f'- {name} → `{prefix} {args}`{source}')
    return lines


def cmd_list(as_json=False):
    """列出所有可用脚本"""
    if not SCRIPTS.exists():
        sys.exit("❌ scripts 目录不存在")

    scripts = []
    for folder in sorted(SCRIPTS.iterdir()):
        if not folder.is_dir():
            continue
        if not (folder / "main.py").exists():
            continue

        metadata = get_metadata_from_script(folder.name)
        if not metadata:
            continue
        entry = {
            'folder': folder.name,
            'name': metadata.get('name', folder.name),
            'description': metadata.get('description', '')
        }
        if not as_json:
            entry['venv'] = get_venv_for_script(folder.name)
            entry['dependencies'] = metadata.get('dependencies', [])
        scripts.append(entry)

    if as_json:
        print(json.dumps(scripts, ensure_ascii=False))
        return
    if not scripts:
        print("📭 没有发现任何脚本")
        return

    print(f"📦 共发现 {len(scripts)} 个脚本：\n")
    for s in scripts:
        print(f"  📌 {s['folder']}")
        print(f"     名称: {s['name']}")
        print(f"     描述: {s['description'] or '无描述'}")
        print(f"     环境: {s['venv']}")
        if s['dependencies']:
            print(f"     依赖: {', '.join(s['dependencies'])}")
        print()


def omit_password_values(node):
    """保留密码控件的定义，省略表单或嵌套控件里的密码值。"""
    if isinstance(node, dict):
        if node.get('type') == 'password':
            for key in ('defaultValue', 'default', 'value'):
                node.pop(key, None)
        for value in node.values():
            omit_password_values(value)
    elif isinstance(node, (list, tuple)):
        for item in node:
            omit_password_values(item)


def cmd_info(script_folder, as_json=False):
    """查看脚本的详细信息和参数"""
    metadata = get_metadata_from_script(script_folder)
    if not metadata:
        sys.exit(f"❌ 未找到脚本或无法读取插件定义: {script_folder}")
    if as_json:
        if not metadata.get('_gui_only'):
            metadata.pop('_gui_only', None)
        omit_password_values(metadata)
        print(json.dumps(metadata, ensure_ascii=False, allow_nan=False))
        return

    venv = get_venv_for_script(script_folder)
    print(f"📌 脚本: {script_folder}")
    print(f"   名称: {metadata.get('name', script_folder)}")
    print(f"   描述: {metadata.get('description', '无')}")
    print(f"   环境: {venv}")
    print(f"   依赖: {', '.join(metadata.get('dependencies', [])) or '无'}")
    print(f"   分类: {metadata.get('category', '未分类')}")
    print()

    if metadata.get('_gui_only'):
        print("   请在工具箱界面中打开此插件。")
        return
    commands = command_help(script_folder, metadata)
    if commands:
        print("\n".join(commands))
        if metadata.get("kind") == "interactive":
            return
    params = metadata.get('parameters', [])
    if params:
        print(f"   参数列表 ({len(params)} 个):")
        for p in params:
            ptype = p.get('type', 'text')
            required = '必填' if p.get('required') else '可选'
            default = p.get('defaultValue', '')
            label = p.get('label', p['name'])
            print(f"     --{p['name']}  [{ptype}] ({required})")
            print(f"       标签: {label}")
            if ptype != 'password' and default != '' and default is not None:
                print(f"       默认值: {default}")
            if ptype == 'choice':
                choices = p.get('choices', [])
                values = choice_labels(choices)
                print(f"       可选值: {', '.join(values)}")
            if p.get('placeholder'):
                print(f"       提示: {p['placeholder']}")
    else:
        print("   无参数")

    # 打印用法示例
    print(f"\n   运行示例:")
    example = f'python cli.py run "{script_folder}"'
    for p in params:
        if p.get('required'):
            example += f' --{p["name"]} <值>'
    print(f"     {example}")


def cmd_venvs():
    """只读列出已登记的环境，创建和修复由环境管理器负责。"""
    venvs = load_json(VENVS_CONFIG).get("venvs", {})

    if not venvs:
        print("📭 没有虚拟环境")
        return

    print(f"🐍 共 {len(venvs)} 个虚拟环境：\n")
    for name, info in venvs.items():
        path = environment_dir(VENVS_DIR, info)
        editable = '可编辑' if info.get('editable') else '系统默认'
        python_path = path / "Scripts" / "python.exe"
        status = '✅' if python_path.exists() else '❌'
        print(f"  {status} {name} ({editable})")
        print(f"     路径: {path}")
        print()


def cmd_run(script_folder, extra_args):
    """运行脚本"""
    configure()
    main_py = folder_for(script_folder) / "main.py"
    if not main_py.exists():
        print(f"❌ 未找到脚本: {script_folder}/main.py")
        sys.exit(1)

    venv_name = get_venv_for_script(script_folder)
    python_exe = get_python_executable(venv_name)
    if not python_exe:
        sys.exit(f"找不到已绑定的环境 {venv_name}，请在工具箱中重新配置。")
    metadata = get_metadata_from_script(script_folder) or {}
    if metadata.get('_gui_only'):
        sys.exit("此插件仅声明了交互操作，请在工具箱界面中打开。")

    # 命令型插件的标准输出原样交给调用方，便于直接解析或通过管道复用。
    if command_actions(metadata):
        cmd = [python_exe, "-B", "-X", "utf8", "-u", str(main_py), *extra_args]
    else:
        print(f"🚀 运行脚本: {script_folder}")
        print(f"   虚拟环境: {venv_name}")
        print(f"   Python: {python_exe}")
        print(f"{'─' * 50}")
        cmd = [python_exe, str(main_py), *extra_args]
        print("执行命令：" + subprocess.list2cmdline(cmd), flush=True)

    result = subprocess.run(cmd, cwd=main_py.parent)
    sys.exit(result.returncode)


def cmd_snapshot(output_path):
    """生成脚本目录快照文件 (scripts_catalog.md)"""
    if not SCRIPTS.exists():
        print("❌ scripts 目录不存在")
        return

    lines = []
    lines.append("# 工具箱脚本目录\n")
    lines.append("> 以下命令在工具箱根目录执行。\n")
    lines.append(f"> 生成时间: 请在脚本变更后重新运行 `python cli.py snapshot` 更新此文件\n")
    lines.append("---\n")

    script_count = 0
    for folder in sorted(SCRIPTS.iterdir()):
        if not folder.is_dir():
            continue
        if not (folder / "main.py").exists():
            continue

        metadata = get_metadata_from_script(folder.name)
        if not metadata:
            continue

        script_count += 1
        venv = get_venv_for_script(folder.name)
        name = metadata.get('name', folder.name)
        desc = metadata.get('description', '无描述')
        deps = metadata.get('dependencies', [])
        category = metadata.get('category', '未分类')
        params = metadata.get('parameters', [])

        lines.append(f"## {name}\n")
        lines.append(f"- **文件夹名**: `{folder.name}`")
        lines.append(f"- **描述**: {desc}")
        lines.append(f"- **虚拟环境**: `{venv}`")
        lines.append(f"- **分类**: {category}")
        if deps:
            lines.append(f"- **依赖**: {', '.join(deps)}")
        lines.append("")

        if metadata.get('_gui_only'):
            lines.append("在工具箱界面中打开此插件。\n")
            lines.append("---\n")
            continue
        commands = command_help(folder.name, metadata)
        if commands:
            lines.extend(commands)
            lines.append("")
            if metadata.get("kind") == "interactive":
                lines.append("---\n")
                continue
        if params:
            lines.append("### 参数\n")
            lines.append("| 参数名 | 类型 | 必填 | 默认值 | 说明 |")
            lines.append("|:--|:--|:--|:--|:--|")
            for p in params:
                pname = p.get('name', '')
                ptype = p.get('type', 'text')
                required = '是' if p.get('required') else '否'
                default = p.get('defaultValue', '')
                if ptype == 'password' or default == '' or default is None:
                    default = '-'
                label = p.get('label', pname)

                # choice 类型附加可选值
                extra = ''
                if ptype == 'choice':
                    choices = p.get('choices', [])
                    values = choice_labels(choices)
                    extra = f" 可选: {', '.join(values)}"

                lines.append(f"| `--{pname}` | {ptype} | {required} | {default} | {label}{extra} |")
            lines.append("")

        example = f'python cli.py run "{folder.name}"'
        for p in params:
            if p.get('required'):
                example += f' --{p["name"]} <值>'
        lines.append(f"**运行示例**: `{example}`\n")
        lines.append("---\n")

    # 写入文件
    content = '\n'.join(lines)
    output_file = Path(output_path)
    output_file.parent.mkdir(parents=True, exist_ok=True)
    with open(output_file, 'w', encoding='utf-8') as f:
        f.write(content)

    print(f"✅ 快照已生成: {output_file}")
    print(f"   包含 {script_count} 个脚本")

# 默认快照输出路径（工具箱根目录）
SNAPSHOT_DEFAULT_PATH = ROOT / "scripts_catalog.md"


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return

    command = sys.argv[1].lower()

    if command in ('list', 'info'):
        args = sys.argv[2:]
        as_json = '--json' in args
        if as_json:
            args.remove('--json')
        if command == 'list' and not args:
            cmd_list(as_json)
        elif command == 'info' and len(args) == 1:
            try:
                cmd_info(args[0], as_json)
            except (ValueError, TypeError) as exc:
                sys.exit(f"无法读取插件信息: {exc}")
        else:
            sys.exit("用法: python cli.py list [--json] 或 python cli.py info <脚本文件夹名> [--json]")
    elif command == 'venvs':
        try:
            cmd_venvs()
        except (OSError, ValueError, KeyError, TypeError) as exc:
            sys.exit(f"无法读取环境信息: {exc}")
    elif command == 'run':
        if len(sys.argv) < 3:
            print("用法: python cli.py run <脚本文件夹名> [--参数名 值 ...]")
            return
        cmd_run(sys.argv[2], sys.argv[3:])
    elif command == 'snapshot':
        output = sys.argv[2] if len(sys.argv) >= 3 else str(SNAPSHOT_DEFAULT_PATH)
        cmd_snapshot(output)
    else:
        print(f"❌ 未知命令: {command}")
        print(__doc__)


if __name__ == '__main__':
    main()
