"""
脚本元数据管理器 - 负责脚本元数据处理
"""
from typing import Dict, Any


class ScriptMetadata:
    def build_command(self, script: Dict[str, Any], params: Dict[str, Any]) -> list[str]:
        """构建执行命令的参数列表（不含python解释器）"""
        script_path = script['file_path']
        command_parts = [script_path]
        
        for param_def in script.get('parameters', []):
            param_name = param_def['name']
            if param_name in params:
                value = params[param_name]
                if value is None or (value == '' and not param_def.get('required')):
                    continue
                if param_def.get('type') in ('boolean','switch'):
                    if value:
                        command_parts.append(f"--{param_name}")
                else:
                    command_parts.append(f"--{param_name}")
                    command_parts.append(str(value))
        
        return command_parts
