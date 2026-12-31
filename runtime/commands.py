"""Map a declared button to main.py arguments and ordinary JSON results."""
import re


def command_actions(metadata):
    return {name: spec for name, spec in metadata.get("actions", {}).items()
            if isinstance(spec, dict) and "args" in spec}


def arguments(spec, payload):
    parts = spec["args"]
    if not isinstance(parts, list):
        raise ValueError("操作的 args 应为参数列表")
    values = payload.get("values", {})
    row = payload.get("row") or {}
    args = []
    for part in parts:
        selected = re.fullmatch(r"\{selected:(\w+)\.(\w+)\}", part)
        if selected:
            table, key = selected.groups()
            rows = payload.get("selected", {}).get(table)
            if not rows:
                raise ValueError("请先选中表格中的记录")
            args.extend(str(item[key]) for item in rows)
            continue
        flag = re.fullmatch(r"\{flag:(\w+)\}", part)
        if flag:
            if values[flag[1]]:
                args.append("--" + flag[1])
            continue
        field = re.fullmatch(r"\{field:(\w+)\}", part)
        if field and isinstance(values.get(field[1]), list):
            args.extend(map(str, values[field[1]]))
            continue
        args.append(substitute(part, values, row))
    return args


def substitute(part, values, row):
    def replace(match):
        source, key = match.groups()
        data = values if source == "field" else row
        if key not in data:
            label = "参数" if source == "field" else "当前行字段"
            raise ValueError(f"找不到{label} {key}")
        return str(data[key])
    return re.sub(r"\{(field|row):(\w+)\}", replace, part)


def publish(output, data, emit):
    """A single destination accepts the whole result. A mapping routes named results."""
    if isinstance(output, str):
        pairs = [(output, data)]
    else:
        if not isinstance(data, dict):
            raise ValueError("多控件输出需要 JSON 对象")
        pairs = [(target, data[key]) for key, dest in output.items() if key in data
                 for target in (dest if isinstance(dest, list) else [dest])]
        if not pairs:
            raise ValueError("脚本输出缺少指定字段 " + ", ".join(output))
    for target, value in pairs:
        mode, _, name = target.rpartition(":")
        if mode in ("replace", "upsert", "remove", "children"):
            emit("rows", [name, value, mode])
        elif mode in ("", "choices"):
            emit(mode or "set", [name, value])
        else:
            raise ValueError(f"未知输出方式 {mode}")
