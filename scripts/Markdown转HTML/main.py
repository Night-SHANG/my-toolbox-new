#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Markdown转HTML - Markdown 文件转 HTML 工具
支持自定义标题、目录生成、代码高亮样式、嵌入式 CSS、单文件与批量模式
"""

import sys
import os
import re
import argparse

try:
    import markdown
    HAS_MARKDOWN = True
except ImportError:
    HAS_MARKDOWN = False


# ==================== 元数据定义 ====================
def get_metadata():
    return {
        "name": "Markdown转HTML",
        "description": "将 Markdown 文件转换为精美的 HTML 页面。支持自动生成目录、自定义标题、代码高亮及批量转换模式。",
        "dependencies": ["markdown"],
        "category": "文档处理",
        "parameters": [
            {
                "name": "input_file",
                "type": "file",
                "required": True,
                "label": "输入文件",
                "placeholder": "选择 Markdown 文件"
            },
            {
                "name": "output_file",
                "type": "file",
                "required": True,
                "label": "输出文件",
                "placeholder": "选择输出 HTML 的保存路径"
            },
            {
                "name": "title",
                "type": "text",
                "required": False,
                "defaultValue": "",
                "label": "自定义标题",
                "placeholder": "留空则自动使用文件名"
            },
            {
                "name": "generate_toc",
                "type": "boolean",
                "required": False,
                "defaultValue": True,
                "label": "生成目录"
            },
            {
                "name": "embed_css",
                "type": "boolean",
                "required": False,
                "defaultValue": True,
                "label": "嵌入 CSS 样式"
            },
            {
                "name": "batch_mode",
                "type": "boolean",
                "required": False,
                "defaultValue": False,
                "label": "批量模式（勾选后输入路径应为文件夹）"
            }
        ]
    }


# ==================== 内嵌 CSS 样式 ====================
EMBEDDED_CSS = """
/* ═══════════════════════════════════════════
   Markdown 转 HTML - 精美样式表
   ═══════════════════════════════════════════ */
:root {
    --bg-color: #ffffff;
    --text-color: #333333;
    --heading-color: #2c3e50;
    --link-color: #3498db;
    --link-hover-color: #2980b9;
    --code-bg: #f8f8f8;
    --code-color: #e74c3c;
    --code-block-bg: #282c34;
    --code-block-color: #abb2bf;
    --blockquote-border: #3498db;
    --blockquote-bg: #f0f7ff;
    --table-border: #e0e0e0;
    --table-stripe: #f8f9fa;
    --toc-bg: #f5f7fa;
    --toc-border: #e1e4e8;
    --hr-color: #e0e0e0;
}
@media (prefers-color-scheme: dark) {
    :root {
        --bg-color: #1e1e1e;
        --text-color: #d4d4d4;
        --heading-color: #e0e0e0;
        --link-color: #569cd6;
        --link-hover-color: #4ec9b0;
        --code-bg: #2d2d2d;
        --code-color: #ce9178;
        --code-block-bg: #1e1e1e;
        --code-block-color: #d4d4d4;
        --blockquote-border: #569cd6;
        --blockquote-bg: #252526;
        --table-border: #3e3e3e;
        --table-stripe: #2a2a2a;
        --toc-bg: #252526;
        --toc-border: #3e3e3e;
        --hr-color: #3e3e3e;
    }
}
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif; line-height: 1.8; color: var(--text-color); background-color: var(--bg-color); max-width: 900px; margin: 0 auto; padding: 40px 20px; }
h1, h2, h3, h4, h5, h6 { color: var(--heading-color); margin-top: 1.8em; margin-bottom: 0.8em; font-weight: 600; line-height: 1.4; }
h1 { font-size: 2em; border-bottom: 2px solid var(--hr-color); padding-bottom: 0.3em; }
h2 { font-size: 1.5em; border-bottom: 1px solid var(--hr-color); padding-bottom: 0.2em; }
h3 { font-size: 1.25em; } h4 { font-size: 1.1em; }
p { margin-bottom: 1em; }
a { color: var(--link-color); text-decoration: none; transition: color 0.2s ease; }
a:hover { color: var(--link-hover-color); text-decoration: underline; }
code { background-color: var(--code-bg); color: var(--code-color); padding: 2px 6px; border-radius: 4px; font-family: "Fira Code", "Source Code Pro", "Consolas", monospace; font-size: 0.9em; }
pre { background-color: var(--code-block-bg); color: var(--code-block-color); padding: 16px 20px; border-radius: 8px; overflow-x: auto; margin: 1.2em 0; line-height: 1.6; }
pre code { background: none; color: inherit; padding: 0; border-radius: 0; font-size: 0.875em; }
blockquote { border-left: 4px solid var(--blockquote-border); background-color: var(--blockquote-bg); padding: 12px 20px; margin: 1.2em 0; border-radius: 0 8px 8px 0; }
blockquote p:last-child { margin-bottom: 0; }
ul, ol { margin: 0.8em 0; padding-left: 2em; }
li { margin-bottom: 0.4em; }
table { width: 100%; border-collapse: collapse; margin: 1.2em 0; font-size: 0.95em; }
th, td { border: 1px solid var(--table-border); padding: 10px 14px; text-align: left; }
th { background-color: var(--toc-bg); font-weight: 600; }
tr:nth-child(even) { background-color: var(--table-stripe); }
hr { border: none; height: 1px; background-color: var(--hr-color); margin: 2em 0; }
img { max-width: 100%; height: auto; border-radius: 8px; margin: 1em 0; }
.toc { background-color: var(--toc-bg); border: 1px solid var(--toc-border); border-radius: 8px; padding: 16px 24px; margin: 1.5em 0; }
.toc-title { font-size: 1.1em; font-weight: 600; margin-bottom: 12px; color: var(--heading-color); }
.toc ul { list-style-type: none; padding-left: 0; margin: 0; }
.toc li { margin-bottom: 6px; }
.toc a { color: var(--text-color); font-size: 0.95em; }
.toc a:hover { color: var(--link-color); }
.toc .toc-h2 { padding-left: 0; } .toc .toc-h3 { padding-left: 1.5em; } .toc .toc-h4 { padding-left: 3em; }
input[type="checkbox"] { margin-right: 6px; }
del { color: #999; }
.footnote { font-size: 0.85em; color: #777; }
@media (max-width: 600px) { body { padding: 20px 12px; } h1 { font-size: 1.6em; } h2 { font-size: 1.3em; } pre { padding: 12px 14px; } th, td { padding: 8px 10px; font-size: 0.85em; } }
"""

# ==================== 目录生成 ====================
def generate_toc_html(body_html):
    heading_pattern = re.compile(r'<h([1-4])[^>]*id="([^"]*)"[^>]*>(.*?)</h\1>', re.DOTALL)
    matches = heading_pattern.findall(body_html)
    if not matches:
        return ""
    toc_items = []
    for level, anchor_id, title_text in matches:
        clean_title = re.sub(r'<[^>]+>', '', title_text).strip()
        if clean_title:
            toc_items.append({"level": int(level), "id": anchor_id, "title": clean_title})
    if not toc_items:
        return ""
    toc_html = '<div class="toc">\n<div class="toc-title">📑 目录</div>\n<ul>\n'
    for item in toc_items:
        level_class = f"toc-h{item['level']}"
        toc_html += f'<li class="{level_class}"><a href="#{item["id"]}">{item["title"]}</a></li>\n'
    toc_html += '</ul>\n</div>\n'
    return toc_html


# ==================== 核心转换函数 ====================
def convert_markdown_to_html(md_content, title, generate_toc_flag, embed_css_flag):
    extensions = [
        "markdown.extensions.extra", "markdown.extensions.codehilite",
        "markdown.extensions.toc", "markdown.extensions.nl2br",
        "markdown.extensions.sane_lists", "markdown.extensions.smarty",
    ]
    extension_configs = {
        "markdown.extensions.codehilite": {"css_class": "highlight", "guess_lang": True},
        "markdown.extensions.toc": {"anchorlink": True, "permalink": True, "title": "目录"},
    }
    body_html = markdown.markdown(md_content, extensions=extensions, extension_configs=extension_configs)
    
    if generate_toc_flag:
        toc_html = generate_toc_html(body_html)
        if toc_html:
            body_html = toc_html + body_html
            
    css_block = f"<style>\n{EMBEDDED_CSS}\n</style>" if embed_css_flag else ""
    
    html_doc = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{title}</title>
    {css_block}
</head>
<body>
{body_html}
</body>
</html>
"""
    return html_doc

def convert_file(input_path, output_path, title, generate_toc_flag, embed_css_flag):
    try:
        with open(input_path, "r", encoding="utf-8") as f:
            md_content = f.read()
            
        if not title:
            title = os.path.splitext(os.path.basename(input_path))[0]
            first_line = md_content.strip().split("\n")[0]
            if first_line.startswith("# "):
                title = first_line[2:].strip()
                
        html_doc = convert_markdown_to_html(md_content, title, generate_toc_flag, embed_css_flag)
        
        output_dir = os.path.dirname(output_path)
        if output_dir:
            os.makedirs(output_dir, exist_ok=True)
            
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(html_doc)
        return True, title, ""
    except Exception as e:
        return False, title, str(e)


# ==================== 批量处理 ====================
def process_batch(input_folder, output_folder, title, generate_toc_flag, embed_css_flag):
    stats = {"total": 0, "success": 0, "fail": 0}
    for root, dirs, files in os.walk(input_folder):
        for filename in files:
            if not filename.lower().endswith((".md", ".markdown")):
                continue
            input_path = os.path.join(root, filename)
            rel_path = os.path.relpath(input_path, input_folder)
            base_name = os.path.splitext(filename)[0]
            output_rel_path = os.path.join(os.path.dirname(rel_path), base_name + ".html")
            output_path = os.path.join(output_folder, output_rel_path)
            
            stats["total"] += 1
            success, used_title, error = convert_file(input_path, output_path, "", generate_toc_flag, embed_css_flag)
            
            if success:
                stats["success"] += 1
                print(f"  ✅ {rel_path}  →  {base_name}.html")
            else:
                stats["fail"] += 1
                print(f"  ❌ {rel_path}  失败: {error}")
    return stats


# ==================== 主函数 ====================
def main():
    sys.stdout.reconfigure(encoding="utf-8")
    
    if not HAS_MARKDOWN:
        print("❌ 缺少依赖: markdown\n请运行: pip install markdown")
        sys.exit(1)

    parser = argparse.ArgumentParser(description="Markdown转HTML 工具 - 将 Markdown 文件转换为 HTML 页面")
    parser.add_argument("--input_file", type=str, required=True, help="输入 Markdown 文件或文件夹路径")
    parser.add_argument("--output_file", type=str, required=True, help="输出 HTML 文件或文件夹路径")
    parser.add_argument("--title", type=str, default="", help="自定义 HTML 标题")
    parser.add_argument("--generate_toc", action="store_true", default=False, help="是否生成目录")
    parser.add_argument("--embed_css", action="store_true", default=False, help="是否嵌入样式表")
    parser.add_argument("--batch_mode", action="store_true", default=False, help="是否开启批量模式")
    args = parser.parse_args()

    print("📝 ══════════════════════════════════════")
    print("📝        Markdown转HTML工具 v1.1")
    print("📝 ══════════════════════════════════════\n")

    if args.batch_mode:
        input_folder = args.input_file
        output_folder = args.output_file
        if not os.path.isdir(input_folder):
            print(f"❌ 批量模式下，输入路径必须是文件夹: {input_folder}")
            sys.exit(1)
            
        print(f"📂 输入文件夹: {input_folder}")
        print(f"📂 输出文件夹: {output_folder}")
        print(f"📑 生成目录:   {'是' if args.generate_toc else '否'}")
        print(f"🎨 嵌入CSS:    {'是' if args.embed_css else '否'}\n")
        print("⏳ 开始批量转换...\n")
        
        stats = process_batch(input_folder, output_folder, args.title, args.generate_toc, args.embed_css)
        print(f"\n📊 总结: 共 {stats['total']} 个，成功 {stats['success']} 个，失败 {stats['fail']} 个")
    else:
        input_path = args.input_file
        # 单文件模式下，允许输出目录为文件夹（自动加上原文件名）
        if os.path.isdir(args.output_file):
            base_name = os.path.splitext(os.path.basename(input_path))[0]
            output_path = os.path.join(args.output_file, base_name + ".html")
        else:
            output_path = args.output_file

        if not os.path.isfile(input_path):
            print(f"❌ 输入文件不存在: {input_path}")
            sys.exit(1)
            
        print(f"📄 输入文件: {input_path}")
        print(f"📄 输出文件: {output_path}")
        print(f"📑 生成目录: {'是' if args.generate_toc else '否'}")
        print(f"🎨 嵌入CSS:  {'是' if args.embed_css else '否'}\n")
        print("⏳ 正在转换...")
        
        success, used_title, error = convert_file(input_path, output_path, args.title, args.generate_toc, args.embed_css)
        if success:
            print("✅ 转换成功！")
            if args.embed_css:
                print("💡 提示: 转换后的文件可直接在浏览器中打开，样式已内嵌。")
        else:
            print(f"❌ 转换失败: {error}")
            sys.exit(1)
            
    print("\n🎉 任务完成！")

if __name__ == "__main__":
    main()
