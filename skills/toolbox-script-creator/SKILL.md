---
name: toolbox-script-creator
description: 为 my-toolbox-new 工具箱制作 Python 插件，或将独立脚本接入工具箱。用于定义 get_metadata、参数表单、自定义布局、多按钮、表格、数据回填、进度与命令行共用。包含完整模板和逐项验收规范。
---

# 工具箱脚本制作技能

本技能用于为 `my-toolbox-new` 工具箱创建完全符合规范的 Python 脚本。

## 触发条件

当用户要制作工具箱插件、接入现有脚本，或已明确脚本要用于工具箱时使用本技能。常见表述有
- "写一个脚本"、"做一个工具"、"添加一个脚本到工具箱"
- "帮我做一个 XXX 功能的脚本"
- 任何涉及在工具箱 `scripts/` 目录下创建新脚本的需求

## 给执行本技能的 AI

只需本文件即可编写插件。先读本节、关键约束、文件与元数据规范。按功能查控件编号、布局与通信章节，选取完整模板，交付前执行文末自检。无需用户提供开发规范或解释技术选型。只确认确实影响结果的业务要求和授权。

1. 从用户要完成的事情列出输入、操作、结果、出错时的反馈和可能改动的文件。已有脚本先读真实命令与输出，复用业务函数。
2. 让 Python 脚本先能独立运行。界面定义集中在 `get_metadata()`，业务逻辑只处理普通参数和数据。GUI、用户或 AI 共用同一入口。普通脚本不需要导入工具箱。
3. 单按钮且只需日志时看模板 A、B。选中记录再操作看 C。需要传整表、进度和逐行回填看 D。多个功能可放同一插件的不同页面，独立模块放插件目录。工具箱负责窗口、运行环境、停止和底部日志。总进度按需声明，指定输出文件后立即转换见模板 E。
4. 先写命令与结果的对应关系，再声明控件。保证所有用户需要的操作都能直接在软件内完成。只给 GUI 使用者说明点击位置和结果。
5. 若只收到技能而没有工具箱，直接提供可放进 `scripts/工具名/` 的完整文件，按可用环境验证独立入口。不能把静态检查当成已在桌面运行。已明确要安装到本机时，先定位实际目录。
6. 本文中完整模板可单独保存运行。控件片段分别放进 ui 或容器的 items，动作片段放进 actions。不要把相互独立的片段原样拼成一个文件。示例业务、参数名、数量、目录和文案按实际需要替换。

制作或调整插件界面时，先按「布局属性与组合」中的「先安排操作区和数据区」设计首屏。用户打开插件就能看到常用功能，查看长列表时仍能直接执行常用操作。交付前按「界面、布局和输入」检查实际窗口。

## ⚠️ 关键约束（必须严格遵守）

### 1. `get_metadata()` 函数的 `return` 字典必须是纯字面量

工具箱使用 Python 的 `ast.literal_eval()` 来解析 `get_metadata()` 的返回值。
这意味着：

- ✅ 字典中**只能包含**：字符串、数字、布尔值、`None`、列表、字典（纯字面量）
- ❌ **绝对不能包含**：变量引用、函数调用、f-string、常量引用、表达式
- ❌ **绝对不能省略 `return` 关键字**

```python
# ✅ 正确
def get_metadata():
    return {
        'name': '我的脚本',
        'description': '这是描述',
        'parameters': [{'name': 'quality', 'type': 'number', 'label': '质量', 'defaultValue': 85}]
    }

# ❌ 错误 - 使用了变量
SCRIPT_NAME = '我的脚本'
def get_metadata():
    return {
        'name': SCRIPT_NAME,  # 变量引用，ast.literal_eval 无法解析！
    }

# ❌ 错误 - 缺少 return
def get_metadata():
    {
        'name': '我的脚本',  # 没有 return，工具箱无法发现此脚本！
    }
```

### 2. `get_metadata()` 必须使用多行格式

按本技能的代码风格，返回字典**必须**写成多行缩进格式，**禁止**把整个返回值压缩成一行。下文独立的单控件片段可以作为列表元素。

```python
# ✅ 正确 - 多行格式
def get_metadata():
    """获取脚本元数据"""
    return {
        'name': '图片压缩',
        'description': '批量压缩图片文件。',
        'dependencies': ['Pillow'],
        'parameters': [
            {
                'name': 'input_file',
                'type': 'file',
                'label': '选择图片',
                'required': True
            }
        ],
        'category': '图片',
        'icon': ''
    }

# ❌ 禁止 - 一行格式
def get_metadata():
    return {'name': '图片压缩', 'description': '批量压缩图片文件。'}
```

---

## 文件结构规范

### 目录结构

每个脚本是 `scripts/` 下的一个**文件夹**，入口文件固定为 `main.py`：

```
my-toolbox-new/                # 工具箱根目录（包含 main.py、core/、gui/ 等）
└── scripts/                   # 所有脚本都在这个目录下
    ├── 我的脚本名/            # 文件夹名是脚本标识和默认显示名
    │   ├── main.py            # 【必须】入口文件，包含 get_metadata() 和 main()
    │   ├── utils.py           # 【可选】辅助模块
    │   └── data/              # 【可选】脚本需要的数据文件
```

> **⚠️ 定位规则**：创建脚本前，必须先在用户的工作区中找到工具箱根目录（特征：包含 `core/`、`gui/`、`scripts/` 三个子目录），然后将脚本创建在其 `scripts/` 目录下。不要凭猜测硬编码路径。

**关键规则**：
- 文件夹名用于命令行定位。卡片显示名优先使用已保存的别名，其次是 `title` 和文件夹名。
- 入口文件**必须**命名为 `main.py`
- 脚本可以包含多个 `.py` 文件，`main.py` 可以 `from xxx import yyy` 导入同目录下的其他模块
- 如果脚本需要外部可执行文件（如 `yt-dlp.exe`、`ffmpeg.exe`），放在脚本文件夹内，通过 `Path(__file__).resolve().parent` 定位

### main.py 必须包含的两个函数

```python
def get_metadata():
    """获取脚本元数据"""
    return {
        "description": "展示入口结构",
        "dependencies": [],
        "parameters": []
    }

def main():
    """主执行函数"""
    ...  # 脚本逻辑

if __name__ == '__main__':
    main()
```

---

## `get_metadata()` 完整字段规范

```python
def get_metadata():
    """获取脚本元数据"""
    return {
        # name 可供命令行展示，界面显示名称使用 title
        'title': '我的脚本',
        'name': '我的脚本',

        # 【必须】脚本功能描述，显示在卡片上
        'description': '这个脚本的功能描述。',

        # 【必须】第三方依赖列表。无依赖写空列表 []
        'dependencies': ['requests', 'Pillow'],

        # 【必须】自动参数列表。无参数写空列表 []
        'parameters': [],

        # 【可选】初始分类。不写则归入"未分类"
        # 注意：分类后续由 user_profile.json 管理，此处仅作首次发现时的默认值
        'category': '工具',

        # 图标由用户配置和目录内图片决定。此字段可省略
        'icon': ''
    }
```

---

以上“必须”表示本技能交付时要交代清楚的字段。扫描器可补 description、dependencies、parameters 的缺省值。仅用 ui 的插件可省略 parameters。

| 顶层字段 | 值、缺省行为及用途 |
|---|---|
| name、title | 字符串。扫描时工具箱用目录名标识脚本，CLI 可以展示 name。用户另设的名称优先。 |
| description、category | 卡片说明和初始分类。缺省为暂无描述和未分类。用户保存的分类优先。 |
| icon | 登记时优先取用户图标，然后查插件目录同名 icon 图片，再查其他图片和默认图标。目录识别 ico、png、jpg、jpeg、gif、svg。例如放 icon.png。 |
| dependencies | pip 依赖名字符串列表。没有依赖填空列表。 |
| parameters | 自动生成的参数表单，按列表顺序显示。自动命令只组装此处声明的输入。 |
| ui | 控件列表，接在 parameters 之后显示。用于按钮、表格、媒体、容器，也可单独构成整个表单。 |
| layout | 根布局字典。省略使用自动排列。 |
| kind | 缺省 script，自动提供运行按钮。interactive 自行声明操作按钮。service 有启动和重启。app 提供打开应用。 |
| progress | 布尔值，默认关闭。True 让工具箱从百分比日志读取总进度，显示在固定日志栏。单个动作可独立设置同名字段。 |
| runLabel、confirm | 自动主按钮文字与运行前的确认文本。interactive 的自定义操作写在各个按钮上。 |
| actions | 操作标识到操作定义的字典。声明 args 后该按钮按明确的参数列表运行，包含空列表的情况。 |
| onOpen、refreshMs | 首次打开的操作名及重复间隔毫秒数。只有同时指定 onOpen 和非零间隔才定时重复，最短 1000 毫秒。仅当前插件可见、空闲时重复。 |
| command | app 或 service 的进程参数列表，元素逐项传递，不执行 shell 字符串。详见运行入口。 |

id、file_path、folder、environment、ready、savedDefaults、gridSettings 由工具箱管理。不要在 get_metadata 中伪造这些运行值。环境、个人路径、访问凭据不写进分发文件。

## 条件显示参数（`showWhen`）

当脚本有多种操作模式时，可以用 `showWhen` 让参数根据下拉框的选择动态显示/隐藏，避免 UI 上堆满不相关的参数。

### 用法

在参数定义中添加 `showWhen` 字段，值为一个字典，键是触发参数的 `name`，值是允许显示的 `value` 列表：

```python
{
    'name': 'scale',
    'type': 'number',
    'label': '放大倍数',
    'defaultValue': 2,
    'showWhen': {'mode': ['pdf_to_img']}  # 仅当 mode 选择了 pdf_to_img 时显示
}
```

### 规则

- `showWhen` 是**可选**字段。不写则始终显示。
- 键必须是**同一脚本中另一个参数的 `name`**（通常是 `choice` 类型）。
- 可填单值或允许值列表。不同字段同时满足，单字段匹配列表任一值即可。多选项匹配任一已选值。比较时转成字符串。
- 隐藏只改变显示，保留控件值。自动参数忽略 None 和非必填空字符串，显式参数按 args 读取。按所选模式使用对应参数，勿让隐藏的保留值触发无关业务。
- `enableWhen` 以相同语法控制是否可操作。disabled 固定禁用。requiresSelection 填表格名，未选择时禁用操作。onChange 填动作名，用户改变值时触发。输入框通常在提交更改时触发。
- 富文本离开编辑区时仅提交实际变化。重复选择相同选项、重复追加已有文件不会重新触发操作。需要重复执行的动作使用按钮。
- 字段是否必填在 `get_metadata()` 的参数或控件上声明。支持必填校验的控件中，`'required': True` 表示必填，省略或写 `False` 表示可选。文件、目录选择本身不代表必填。可选项留空时，普通 parameters 不传该选项，argparse 对应参数应允许省略。显式 args 使用固定模板，空字符串不会自动连同前面的开关一起省略。CLI 直接调用脚本也要能处理可选输入。
- 默认校验当前未隐藏、未禁用、未处于关闭对话框内的输入。收起 details 仍可参与校验。跨页面的必要业务约束放在命令入口验证。按钮通过校验后才弹 confirm。操作定义中 validate=False 可用于不依赖输入的重置。

```python
[
    {"type":"choice","name":"mode","label":"操作","choices":["查询","处理"],"defaultValue":"查询"},
    {"type":"switch","name":"detail","label":"详细"},
    {"type":"number","name":"limit","label":"上限","defaultValue":10,
     "showWhen":{"mode":["处理"]},"enableWhen":{"detail":True}},
    {"type":"button","label":"执行","action":"apply","enableWhen":{"mode":"处理"}}
]
```

该片段的 apply 由 actions 注册。隐藏、禁用、只读和清空是不同操作，切换条件不会自动清空字段。

---

## UI 参数类型完整规范

前七项说明常用的自动参数写法。其余控件按用途分组，每个定义给出一个独立示例。字段名区分大小写。界面声明使用 Python 字面量，脚本输出 JSON 时用 json.dumps 编码。

| 编号 | 用途 |
|---|---|
| 1–7 | 基础参数 |
| 8–17 | 文本与编辑 |
| 18–29 | 数值、区间与日期 |
| 30–39 | 选择与联动 |
| 40–46 | 路径与文件 |
| 47–51 | 记录、列表与树 |
| 52–57 | 按钮、菜单与导航操作 |
| 58–75 | 分组、容器与结构 |
| 76–88 | 状态、说明和反馈 |
| 89–97 | 图片、音视频和时间轴 |
| 98–102 | 统计图 |

在长文件内按标题检索。先读对应的共享字段，再按 type 查询编号条目。需要多个控件配合时同时核对“布局属性与组合”“表格交互的完整约定”“操作、命令和数据通信”。交付前读完“自检清单”。

### 共享字段

- type 指定控件。每个输入、可读视图和输出都需全插件唯一的 name，包含不同页和弹窗中的控件。推荐字母、数字和下划线，避免占位符无法识别。label 用于显示和辅助识别。按钮、容器和结构项没有表单值。
- defaultValue 使用与控件写入值相同的类型。保存过的默认值优先。表格初始数据填 rows。help 放补充提示，tooltip 放悬停文字。width 等尺寸放在 layout 内，wide=True 为通栏。
- 原生输入的 required、placeholder、min、max、step、pattern、maxLength、readOnly 按浏览器对该输入类型的支持生效。errorMessage 是默认校验消息的备用文本。自定义控件只读其实现的属性，不给每种控件套上所有字段。
- 只读输入框同时设 `readOnly=True` 和 `required=True` 时，启用校验的动作仍会拦截空值。保留浏览按钮或提供回填动作，让用户能填入必填路径。可选路径允许留空。
- choice 系列可用字符串列表，也可用 label/value 对象分离显示文字与真实值。下拉、多选、单选等大多返回字符串。数值、数组、空项要按实际控件转换。
- 后文的 args、stdin、output 片段属于动作定义，与控件字典分开放。普通控件可按名称写入。只有具有读取能力的控件能作输入。按钮示例使用的动作名要对应真实命令，不能只显示按钮。


### 1. `text` — 单行文本输入框

```python
{
    'name': 'username',           # 【必须】参数名，用于 argparse 的 --username
    'type': 'text',               # 【必须】类型标识
    'label': 'GitHub 用户名',      # 【必须】显示在 UI 上的标签
    'required': True,             # 【可选】是否必填，默认 False
    'defaultValue': 'example_user',   # 【可选】默认值
    'placeholder': '请输入用户名'   # 【可选】占位提示文本
}
```

**UI 渲染**：`<input type="text">`
**传参方式**：`--username example_user`
**argparse 对应**：
```python
parser.add_argument('--username', type=str, required=True)
```

---

### 2. `number` — 数字输入框

```python
{
    'name': 'quality',
    'type': 'number',
    'label': '图片质量 (1-100)',
    'min': 1, 'max': 100, 'step': 1,
    'defaultValue': 85,           # 数字默认值
    'placeholder': '仅对JPEG/WEBP有效'
}
```

**UI 渲染**：`<input type="number">`
**传参方式**：`--quality 85`
**argparse 对应**：
```python
parser.add_argument('--quality', type=int, default=85)
```

---

### 3. `boolean` — 复选框（开关）

```python
{
    'name': 'keep_original',
    'type': 'boolean',
    'label': '保留原始文件',
    'defaultValue': True          # True = 默认勾选
}
```

**UI 渲染**：`<input type="checkbox">`
**传参方式**：勾选时传 `--keep_original`，不勾选时**不传任何内容**
**argparse 对应**（⚠️ 特殊）：
```python
# 必须用 action='store_true'，不能用 type=bool
parser.add_argument('--keep_original', action='store_true')
```

> **⚠️ boolean 类型是最容易写错的。** `action='store_true'` 表示"出现这个参数就是 True，不出现就是 False"。**绝对不能**写成 `type=bool`。

---

### 4. `choice` — 下拉选择框

```python
{
    'name': 'output_format',
    'type': 'choice',
    'label': '目标格式',
    'choices': [                   # 【必须】选项列表
        {'value': 'JPEG', 'label': 'JPEG'},
        {'value': 'PNG', 'label': 'PNG'},
        {'value': 'WEBP', 'label': 'WEBP'}
    ],
    'defaultValue': 'JPEG'         # 默认选中项的 value
}
```

**UI 渲染**：`<select>` 下拉框
**传参方式**：`--output_format JPEG`（传的是 `value` 值）
**argparse 对应**：
```python
parser.add_argument('--output_format', type=str, required=True)
```

或者限制可选值并提供默认值。下面与上面二选一，重复注册会报参数冲突。

```python
parser.add_argument('--output_format', type=str, choices=['JPEG', 'PNG', 'WEBP'], default='JPEG')
```

---

### 5. `textarea` — 多行文本输入框

```python
{
    'name': 'notes',
    'type': 'textarea',
    'label': '备注',
    'placeholder': '记录一下今天发生的事吧...',
    'defaultValue': ''
}
```

**UI 渲染**：`<textarea>`
**传参方式**：`--notes "用户输入的多行文本"`
**argparse 对应**：
```python
parser.add_argument('--notes', type=str, default='')
```

---

### 6. `file` — 文件选择器（带浏览按钮 + 保存按钮）

```python
{
    'name': 'input_file',
    'type': 'file',
    'label': '源图片文件',
    'required': True,
    'placeholder': '选择一个文件'
}
```

**UI 渲染**：文本框 + "浏览..." 按钮（弹出系统文件选择对话框）+ "保存" 按钮（持久化路径）
**传参方式**：`--input_file "示例图片.jpg"`
**argparse 对应**：
```python
parser.add_argument('--input_file', type=str, required=True)
```

> **💡 提示**：`file` 和 `folder` 类型自带 "保存" 按钮，用户点击后路径会被持久化到 `user_profile.json`，下次打开脚本时自动填入。对于经常使用固定路径的场景非常方便。

---

### 7. `folder` — 文件夹选择器（带浏览按钮 + 保存按钮）

```python
{
    'name': 'output_path',
    'type': 'folder',
    'label': '保存位置',
    'required': True,
    'placeholder': '选择目标文件夹'
}
```

**UI 渲染**：文本框 + "浏览..." 按钮（弹出系统文件夹选择对话框）+ "保存" 按钮
**传参方式**：`--output_path "输出目录"`
**argparse 对应**：
```python
parser.add_argument('--output_path', type=str, required=True)
```

> **💡 最佳实践**：当脚本需要输出文件时，**优先使用 `folder` 类型**让用户选择保存文件夹，而不是让用户手动输入路径。这样用户可以用"保存"按钮持久化路径，避免每次都重新选择。

---


### 文本与编辑

#### 8. `search` — 搜索词

原生搜索输入框，读取字符串。页面不会自动筛选其他控件，需要脚本查询时把值交给查询按钮。

```python
{"type":"search","name":"query","label":"搜索词","placeholder":"输入关键字","maxLength":60}
```

`"args": ["--query={field:query}"]`。

#### 9. `password` — 密码

只在界面遮挡字符，读取明文字符串。不要写默认值、日志、快照或进程命令行。脚本需要时仅用单字段 stdin，避免星号传整表。

```python
{"type":"password","name":"secret","label":"密码","placeholder":"仅本次使用"}
```

`"stdin": "secret"`，脚本用 `json.load(sys.stdin)` 读取。

#### 10. `email` — 邮箱

使用浏览器邮箱格式校验，读取字符串。required 另外控制空值。

```python
{"type":"email","name":"email","label":"邮箱","required":True,"placeholder":"name@example.org"}
```

`"args": ["--email={field:email}"]`。

#### 11. `url` — 网页地址

读取字符串，原生格式校验不验证网页是否可访问。

```python
{"type":"url","name":"url","label":"网页地址","placeholder":"https://example.org","required":True}
```

`"args": ["--url={field:url}"]`。

#### 12. `code` — 代码原文

等宽多行文本，rows 控制可见行数。读取源码字符串，工具箱不会执行内容。

```python
{"type":"code","name":"snippet","label":"代码原文","rows":5,"defaultValue":"print(1)"}
```

`"stdin": "snippet"`，脚本用 `json.load(sys.stdin)` 读取。

#### 13. `autocomplete` — 联想输入

使用输入建议列表。choices 支持字符串或 label/value，允许输入列表以外的文字，读取字符串。

```python
{"type":"autocomplete","name":"city","label":"联想输入","choices":["杭州","上海"],"placeholder":"也可自行填写"}
```

`"args": ["--city={field:city}"]`。

#### 14. `mask` — 编号

每个 # 占一位数字，其余是分隔符。非空输入需填满，返回含分隔符的字符串。回填时提供已格式化值。

```python
{"type":"mask","name":"serial","label":"编号","mask":"###-###","placeholder":"123-456"}
```

`"args": ["--serial={field:serial}"]`。

#### 15. `tags` — 关键词

回车或离开输入框提交，去重，可逐项移除。读取字符串数组。required 要求至少一项。

```python
{"type":"tags","name":"tags","label":"关键词","defaultValue":["海边","动画"],"placeholder":"输入后回车"}
```

`"args": ["--tags", "{field:tags}"]`，接收端用 `nargs="*"`。

#### 16. `richText` — 富文本备注

支持粗体、斜体、下划线和列表，读取 HTML 字符串。粘贴按纯文本，回填只恢复支持的格式。readOnly 关闭编辑。

```python
{"type":"richText","name":"body","label":"富文本备注","rows":5,"defaultValue":"<b>标题</b>"}
```

`"stdin": "body"`，脚本用 `json.load(sys.stdin)` 读取。

#### 17. `codeEditor` — 源码编辑

language 取 python、py 或 json 时支持基础高亮与补全，json 还能格式化。rows 控制最小高度，readOnly 禁用编辑。返回文本，JSON 仍需在脚本内解析。

```python
{"type":"codeEditor","name":"source_code","label":"源码编辑","language":"python","rows":8,"completions":["clip_length"],"defaultValue":"print(1)"}
```

`"stdin": "source_code"`，脚本用 `json.load(sys.stdin)` 读取。

### 数值、区间与日期

#### 18. `slider` — 质量滑块

单手柄原生滑块，自带数值显示。读取字符串，脚本以 int 或 float 接收。

```python
{"type":"slider","name":"quality","label":"质量滑块","min":1,"max":100,"step":1,"defaultValue":85}
```

`"args": ["--quality={field:quality}"]`。

#### 19. `unit` — 容量

数字输入框。prefix 和 unit 仅用于显示，读取不含单位的数字字符串。

```python
{"type":"unit","name":"size","label":"容量","unit":"MB","prefix":"上限","min":0,"step":0.5,"defaultValue":1.5}
```

`"args": ["--size={field:size}"]`。

#### 20. `duration` — 持续时间

带单位的数字输入，默认最小值 0、单位秒。读取数字字符串，按 float 接收。

```python
{"type":"duration","name":"seconds","label":"持续时间","min":0,"step":0.1,"defaultValue":2.5}
```

`"args": ["--seconds={field:seconds}"]`。

#### 21. `rating` — 评分

星数由 max 决定，默认五颗。点击后读 1 到 max 的数字。设置默认值或 required 避免未选。

```python
{"type":"rating","name":"stars","label":"评分","max":5,"defaultValue":4}
```

`"args": ["--stars={field:stars}"]`。

#### 22. `color` — 背景色

原生颜色选择器，读取十六进制颜色字符串，保留开头的 #。

```python
{"type":"color","name":"color","label":"背景色","defaultValue":"#2a5bb2"}
```

`"args": ["--color={field:color}"]`。

#### 23. `date` — 日期

本地日期选择框。min、max 使用年-月-日格式，返回 YYYY-MM-DD 或空字符串。

```python
{"type":"date","name":"day","label":"日期","min":"2026-01-01","defaultValue":"2026-05-03"}
```

`"args": ["--day={field:day}"]`。

#### 24. `time` — 时间

原生时间选择，step 以秒计。返回本地时间字符串，精度由步长决定。

```python
{"type":"time","name":"clock","label":"时间","step":60,"defaultValue":"09:30"}
```

`"args": ["--clock={field:clock}"]`。

#### 25. `datetime` — 日期时间

对应 datetime-local。值使用 T 分隔日期和时间，读取不带时区的字符串。

```python
{"type":"datetime","name":"start","label":"日期时间","defaultValue":"2026-05-03T09:30"}
```

`"args": ["--start={field:start}"]`。

#### 26. `numberRange` — 数值区间

两个数值框按起点、终点返回数字数组，起点不能大于终点。未填的一端为 null，部分留空时推荐 stdin。

```python
{"type":"numberRange","name":"limits","label":"数值区间","min":0,"max":60,"unit":"秒","required":True,"defaultValue":[1,30]}
```

`"args": ["--limits", "{field:limits}"]`，用 `nargs=2, type=float` 接收完整区间。

#### 27. `dateRange` — 日期区间

两个日期框，返回两个日期字符串，限制起点不晚于终点。可选时空端为 null。

```python
{"type":"dateRange","name":"dates","label":"日期区间","required":True,"defaultValue":["2026-05-01","2026-05-03"]}
```

`"args": ["--dates", "{field:dates}"]`，用 `nargs=2` 接收完整区间。

#### 28. `timeRange` — 时间区间

两个时间框，返回时间字符串数组。要求同一区间内起点不晚于终点，跨午夜需另行表达日期。

```python
{"type":"timeRange","name":"hours","label":"时间区间","required":True,"defaultValue":["09:00","17:30"]}
```

`"args": ["--hours", "{field:hours}"]`，用 `nargs=2` 接收完整区间。

#### 29. `rangeSlider` — 双端滑块

同轨拖动两个端点，不能交叉。默认范围 0 到 100，默认步长 1，返回两个数字。

```python
{"type":"rangeSlider","name":"span","label":"双端滑块","min":0,"max":30,"step":1,"unit":"秒","defaultValue":[3,18]}
```

`"args": ["--span", "{field:span}"]`，用 `nargs=2, type=float` 接收完整区间。

### 选择与联动

#### 30. `switch` — 启用预览

开关样式，返回布尔值。parameters 自动处理，显式 args 用 flag，关闭时整个标志省略。

```python
{"type":"switch","name":"preview","label":"启用预览","defaultValue":False}
```

`"args": ["{flag:preview}"]`。

#### 31. `radio` — 单选格式

单选按钮组，返回选中的 value 字符串。未选时可能不包含该字段，使用默认值或 required。

```python
{"type":"radio","name":"format","label":"单选格式","choices":["PNG","JPG"],"defaultValue":"PNG"}
```

`"args": ["--format={field:format}"]`。

#### 32. `checks` — 附加选项

复选按钮组，返回所选 value 字符串数组。required 要求至少一项。

```python
{"type":"checks","name":"extras","label":"附加选项","choices":["压缩","保留信息"],"defaultValue":["压缩"]}
```

`"args": ["--extras", "{field:extras}"]`，接收端用 `nargs="*"`。

#### 33. `multiselect` — 多选列表

原生多选框，defaultValue 用数组，返回当前选项字符串数组。

```python
{"type":"multiselect","name":"formats","label":"多选列表","choices":["横版","竖版","方形"],"defaultValue":["横版","方形"]}
```

`"args": ["--formats", "{field:formats}"]`，接收端用 `nargs="*"`。

#### 34. `segmented` — 速度档位

平铺按钮单选。点击返回对应 value，回填类型应与候选值一致。

```python
{"type":"segmented","name":"speed","label":"速度档位","choices":[{"label":"标准","value":"normal"},{"label":"快速","value":"fast"}],"defaultValue":"normal"}
```

`"args": ["--speed={field:speed}"]`。

#### 35. `searchSelect` — 搜索格式

按名称或值筛选，可分组，方向键选择、回车确认、Esc 取消。读取已选 value 字符串，任意搜索词不会作为新选项提交。

```python
{"type":"searchSelect","name":"format","label":"搜索格式","choices":[{"label":"视频","options":[{"label":"MP4 视频","value":"mp4"}]},{"label":"音频","options":["wav"]}],"defaultValue":"mp4"}
```

`"args": ["--format={field:format}"]`。

#### 36. `cascade` — 地区联动

上级变化后重建下级。读取非空路径字符串数组，required 检查最后一级。 用 `choices:areas` 更新候选时，按各级的值依次保留仍有效的路径。某一级失效，从这一级起清空。例如省份仍有效但城市已移除时，只保留省份。需要指定新路径时先更新候选，再写入路径数组。

```python
{"type":"cascade","name":"areas","label":"地区联动","choices":[{"label":"浙江","value":"zj","children":["杭州","宁波"]}],"defaultValue":["zj","杭州"]}
```

`"args": ["--areas", "{field:areas}"]`，接收端用 `nargs="*"`。

#### 37. `transfer` — 栏目分配

通过按钮或双击在两栏间移动。读取右栏全部值的字符串数组，按右栏顺序排列。

```python
{"type":"transfer","name":"topics","label":"栏目分配","choices":["旅行","音乐","日常"],"defaultValue":["音乐"]}
```

`"args": ["--topics", "{field:topics}"]`，接收端用 `nargs="*"`。

#### 38. `treeView` — 内嵌树选择

直接展示层级选项，分组可展开，选择叶子。multiple 为真返回字符串数组，默认单选返回字符串。

`treeView` 和 `treeSelect` 都用 `expanded` 指定分组初始展开状态。更新候选时，按从根到当前分组的路径保留手动展开或收起状态。每一级优先按 `value` 识别，省略时用 `label`。同级分组要能区分，名称会变化时给分组指定稳定的 `value`。叶子按值保留选择，已删除的叶子不再选中。

```python
{"type":"treeView","name":"leaves","label":"内嵌树选择","choices":[{"label":"图片","children":["PNG","JPG"]}],"expanded":True,"multiple":True,"defaultValue":["PNG"]}
```

`"args": ["--leaves", "{field:leaves}"]`，接收端用 `nargs="*"`。

#### 39. `treeSelect` — 下拉树选择

先展开选择区再选叶子，单选后收起。multiple 开启时改用数组默认值和数组传参。

```python
{"type":"treeSelect","name":"region","label":"下拉树选择","choices":[{"label":"地区","children":[{"label":"上海","value":"sh"}]}],"expanded":True,"defaultValue":"sh"}
```

`"args": ["--region={field:region}"]`。

### 路径与文件

#### 40. `path` — 路径文本

普通文本框，读取路径字符串。没有浏览和保存按钮。

```python
{"type":"path","name":"path","label":"路径文本","placeholder":"填写相对或绝对路径"}
```

`"args": ["--path={field:path}"]`。

#### 41. `fileBrowser` — 单文件浏览

与 file 相同，通过系统对话框选择单文件，支持保存默认路径。读取路径字符串。

```python
{"type":"fileBrowser","name":"source","label":"单文件浏览","fileTypes":["音频 (*.wav;*.mp3)"],"required":True}
```

`"args": ["--source={field:source}"]`。

#### 42. `files` — 选择多份文件

系统多选，文本只读，新选择替换原列表。读取路径数组，可保存默认清单。

```python
{"type":"files","name":"photos","label":"选择多份文件","fileTypes":["图片 (*.png;*.jpg)"],"required":True}
```

`"args": ["--photos", "{field:photos}"]`，接收端用 `nargs="*"`。

#### 43. `saveFile` — 输出文件名

系统另存为对话框，返回一个目标路径。旁边的保存键记住默认值，真正的文件写入仍由脚本负责。

- 只选路径、稍后运行时，省略 `onChange`。用户要求选好即执行时，填 `"onChange":"convert"` 并定义对应动作，见模板 E。
- 浏览后确认会写入路径并触发动作，取消不会触发。允许手动编辑时，改值后移开焦点也会触发。限定由系统对话框确认时设置 `"readOnly":True`，保留浏览按钮。

```python
{"type":"saveFile","name":"dest","label":"输出文件名","fileTypes":["图片 (*.png)"],"defaultValue":"result.png"}
```

`"args": ["--dest={field:dest}"]`。

#### 44. `fileList` — 文件清单

追加选择、去重、上移、移除或拖动排序。按当前顺序返回路径数组。移除只影响清单。

```python
{"type":"fileList","name":"paths","label":"文件清单","fileTypes":["文档 (*.txt;*.md)"],"required":True}
```

`"args": ["--paths", "{field:paths}"]`，接收端用 `nargs="*"`。

#### 45. `dropzone` — 拖放文件区

复用文件清单，接收桌面拖入和系统多选。fileTypes 作用于选择框，拖入路径也由业务入口按用途处理。

```python
{"type":"dropzone","name":"dropped","label":"拖放文件区","fileTypes":["图片 (*.png;*.jpg)"],"defaultValue":[]}
```

`"args": ["--dropped", "{field:dropped}"]`，接收端用 `nargs="*"`。

#### 46. `fileExplorer` — 内置文件浏览器

在插件内浏览目录树、地址栏和文件列表。path 是起始目录，相对插件目录解析，空串显示盘符。mode 为 folder 返回当前目录，省略则点击文件选取。defaultValue 只给选中值。

```python
{"type":"fileExplorer","name":"folder","label":"内置文件浏览器","path":".","mode":"folder","required":True,"wide":True}
```

`"args": ["--folder={field:folder}"]`。

### 记录、列表与树

#### 47. `repeat` — 可增删行的表单

按 columns 创建原生输入行，支持添加、上移和移除。每列 key 为对象字段。checkbox 返回布尔值，数字框等其余列仍为字符串。外层 required 要求至少一行。

```python
{"type":"repeat","name":"entries","label":"可增删行的表单","columns":[{"key":"title","label":"片名","required":True},{"key":"seconds","label":"秒数","type":"number","min":1},{"key":"done","label":"完成","type":"checkbox"}],"defaultValue":[{"title":"开场","seconds":5,"done":False}]}
```

`"stdin": "entries"`，脚本用 `json.load(sys.stdin)` 读取。

#### 48. `keyValue` — 键值对

固定键和值两列，键必填，结果是按顺序排列的对象数组。允许出现重复键，需要唯一时在业务入口明确处理。

```python
{"type":"keyValue","name":"pairs","label":"键值对","defaultValue":[{"key":"format","value":"png"}]}
```

`"stdin": "pairs"`，脚本用 `json.load(sys.stdin)` 读取。

#### 49. `table` — 任务表

rows 给初始数据。整表、勾选记录、点击行分别传递。列定义及回填见表格章节。

```python
{"type":"table","name":"tasks","label":"任务表","key":"id","selection":"multiple","pageSize":5,"columns":[{"key":"title","label":"名称","editable":True},{"key":"size","label":"大小","sorter":"number"}],"rows":[{"id":1,"title":"开场","size":12}],"buttons":[{"label":"查看","action":"inspect"}]}
```

`"output": "replace:tasks"` 写入整批行。用 `"{selected:tasks.id}"` 传选中编号。

#### 50. `list` — 单列清单

与表格共用数据接口，省略 columns 时展示 label 列。每条记录也要提供主键。

```python
{"type":"list","name":"samples","label":"单列清单","selection":"multiple","rows":[{"id":1,"label":"旅行"},{"id":2,"label":"音乐"}]}
```

`"output": "replace:samples"` 写入整批行。用 `"{selected:samples.id}"` 传选中编号。

#### 51. `tree` — 树形数据表

子行使用 children。静态树默认展开，配置 loadChildren 时默认折叠。整表读取保留嵌套数据，按需加载见表格章节。 每一层的行都使用同一个主键字段，编号在整棵树中唯一且稳定。`expanded` 可用布尔值或按层级排列的布尔值数组。同一页面内整表刷新，已加载分支按编号保留手动展开或收起状态。尚未加载子项的懒加载节点按初始设置显示。

```python
{"type":"tree","name":"library","label":"树形数据表","expanded":True,"rows":[{"id":"a","label":"图片","children":[{"id":"a1","label":"日出"}]}]}
```

`"output": "replace:library"` 写入整批行。用 `"{selected:library.id}"` 传选中编号。

### 按钮、菜单与导航操作

#### 52. `button` — 查询

label 为按钮文字。primary 强调主操作。action 指向已注册操作。confirm 在执行前确认，shortcut 仅对当前页可见可用的按钮生效。

```python
{"type":"button","label":"查询","action":"fetch","primary":True,"shortcut":"Ctrl+Enter","confirm":"开始查询？"}
```

#### 53. `buttonGroup` — 操作组

items 横向排列。带 action 的项触发命令，只有 label 时为文字。可给具体操作加 confirm。

```python
{"type":"buttonGroup","label":"操作组","items":[{"label":"查询","action":"fetch","primary":True},{"label":"重置","action":"reset"}]}
```

#### 54. `menu` — 更多操作

单按钮展开菜单，每项指定 label 和 action。选择后关闭菜单，再执行该项。

```python
{"type":"menu","label":"更多操作","items":[{"label":"刷新","action":"fetch"},{"label":"重置","action":"reset","confirm":"恢复默认值？"}]}
```

#### 55. `splitButton` — 执行

左侧直接执行顶层 action，箭头打开备选 items。主操作和菜单项各自支持 confirm。

```python
{"type":"splitButton","label":"执行","action":"fetch","items":[{"label":"重置","action":"reset"}]}
```

#### 56. `contextMenu` — 快捷操作

在该控件的操作区域右键或点击下拉按钮打开。此处没有当前表格行，需要行数据时用表格 buttons。

```python
{"type":"contextMenu","label":"快捷操作","items":[{"label":"刷新","action":"fetch"}]}
```

#### 57. `breadcrumb` — 当前位置

带 action 的节点可点击，其余节点仅展示路径。不会自动维护浏览历史或切换分页。

```python
{"type":"breadcrumb","label":"当前位置","items":[{"label":"首页","action":"home"},{"label":"素材"},{"label":"刷新","action":"fetch"}]}
```

### 分组、容器与结构

#### 58. `tabs` — 横向分页

每页有 label 和 items，可带 layout。首个页面初始可见，切换不销毁控件。

```python
{"type":"tabs","label":"横向分页","items":[{"label":"参数","items":[{"type":"text","name":"prefix","label":"前缀"}]},{"label":"结果","items":[{"type":"output","name":"result","label":"结果"}]}]}
```

#### 59. `sidebar` — 侧边分页

左侧导航，右侧为当前页。每页单独声明布局。页面内按上下方向键在导航按钮间切换。

```python
{"type":"sidebar","label":"侧边分页","items":[{"label":"任务","items":[{"type":"button","label":"查询","action":"fetch"}]},{"label":"统计","items":[{"type":"output","name":"count","label":"数量"}]}]}
```

#### 60. `section` — 导航分组

放在 sidebar 等导航的 items 内，包含页面或下一层分组。默认展开。不能直接作为 ui 的顶层普通控件。

```python
{"type":"section","label":"导航分组","open":True,"items":[{"label":"基础","items":[{"type":"text","name":"topic","label":"主题"}]}]}
```

#### 61. `steps` — 步骤向导

自动提供步骤编号和上一步、下一步。切换步骤不提交、不代替业务校验。

```python
{"type":"steps","label":"步骤向导","items":[{"label":"选择","items":[{"type":"file","name":"source","label":"源文件"}]},{"label":"确认","items":[{"type":"button","label":"处理","action":"build"}]}]}
```

#### 62. `group` — 参数分组

按 label 显示组标题，items 内按字段网格排列。用 wide=False 让分组参加外层分栏。

```python
{"type":"group","label":"参数分组","items":[{"type":"number","name":"limit","label":"数量","defaultValue":5}]}
```

#### 63. `grid` — 比例网格

控制内部列数、比例、间距。子项用 layout.span 等指定所占空间。

```python
{"type":"grid","label":"比例网格","layout":{"columns":[2,1],"gap":12},"items":[{"type":"text","name":"topic","label":"主题"},{"type":"number","name":"limit","label":"数量"}]}
```

#### 64. `row` — 横排

Flex 横排，适合短输入和操作组合。子项可用 flexGrow 等控制伸缩。

```python
{"type":"row","label":"横排","layout":{"wrap":True,"gap":8},"items":[{"type":"button","label":"查询","action":"fetch"},{"type":"button","label":"清空","action":"reset"}]}
```

#### 65. `column` — 纵排

单列堆叠容器，常放入分栏或网格。

```python
{"type":"column","label":"纵排","layout":{"gap":8},"items":[{"type":"text","name":"prefix","label":"前缀"},{"type":"switch","name":"detail","label":"详情"}]}
```

#### 66. `details` — 可折叠区域

label 是折叠标题，默认收起。折叠不清空值，校验失败可能自动展开。

```python
{"type":"details","label":"可折叠区域","open":False,"items":[{"type":"number","name":"quality","label":"质量","defaultValue":85}]}
```

#### 67. `scroll` — 局部滚动区

内部超出最大高度时滚动，未指定时上限为 280 像素。

```python
{"type":"scroll","label":"局部滚动区","layout":{"maxHeight":220},"items":[{"type":"log","name":"history","label":"历史"}]}
```

#### 68. `split` — 可拖动分栏

恰好两个子项。默认左右分栏，direction 为 vertical 时上下分栏，需留高度。初始比例默认 50，允许范围默认 15 到 85。

```python
{"type":"split","label":"可拖动分栏","position":45,"min":20,"max":80,"items":[{"type":"column","items":[{"type":"text","name":"query","label":"关键词"}]},{"type":"column","items":[{"type":"output","name":"report","label":"结果"}]}]}
```

#### 69. `overlay` — 同区域叠放

子项占同一格。用 showWhen 或可写的显示状态控制重叠，避免同时遮挡可点击元素。

```python
{"type":"overlay","label":"同区域叠放","items":[{"type":"output","name":"caption","label":"结果"},{"type":"loading","name":"busy","label":"处理中","defaultValue":False}]}
```

#### 70. `toolbar` — 工具栏

以横排方式组织多个独立控件。按钮自己的 action 和条件照常生效。

```python
{"type":"toolbar","label":"工具栏","layout":{"wrap":True},"items":[{"type":"button","label":"查询","action":"fetch"},{"type":"spacer"},{"type":"button","label":"重置","action":"reset"}]}
```

#### 71. `drawer` — 侧边抽屉

点击 label 打开侧边对话框，操作集中在 items 内。关闭保留当前输入。

```python
{"type":"drawer","label":"侧边抽屉","items":[{"type":"switch","name":"sync","label":"同步"}]}
```

#### 72. `dialog` — 设置对话框

自动提供打开和关闭按钮，业务操作需在 items 内声明。关闭不触发提交。

```python
{"type":"dialog","label":"设置对话框","items":[{"type":"text","name":"note","label":"备注"},{"type":"button","label":"应用","action":"apply"}]}
```

#### 73. `heading` — 小标题

将 label 显示为标题，默认通栏。没有输入值。

```python
{"type":"heading","label":"小标题"}
```

#### 74. `divider` — 分隔线

默认通栏的水平线。用于分隔不同任务区。

```python
{"type":"divider"}
```

#### 75. `spacer` — 弹性空位

在 row 或 toolbar 中占用剩余空间，可将后方按钮推到另一侧。

```python
{"type":"spacer","layout":{"flexGrow":1}}
```

### 状态、说明和反馈

#### 76. `label` — 说明文字

显示可回填的文本。控件标题由 label 指定，正文通过 defaultValue 或脚本给出。

```python
{"type":"label","name":"result_label","label":"说明文字","defaultValue":"请选择源文件"}
```

`"output": {"data": "result_label"}`，在 JSON 的 data 字段提供上述值。

#### 77. `status` — 任务状态

显示简短状态文字，与工具箱自己的任务状态独立。

```python
{"type":"status","name":"result_status","label":"任务状态","defaultValue":"等待选择"}
```

`"output": {"data": "result_status"}`，在 JSON 的 data 字段提供上述值。

#### 78. `output` — 计算结果

展示一条字符串或数值。回填一个对象中的标量字段，不会把结果自动加入下一次输入。

```python
{"type":"output","name":"result_output","label":"计算结果","defaultValue":"尚未计算"}
```

`"output": {"data": "result_output"}`，在 JSON 的 data 字段提供上述值。

#### 79. `log` — 明细文本

保留换行的预格式文本，每次写入覆盖原文。持续追加的运行日志直接用 print。

```python
{"type":"log","name":"result_log","label":"明细文本","defaultValue":"暂无明细"}
```

`"output": {"data": "result_log"}`，在 JSON 的 data 字段提供上述值。

#### 80. `progress` — 子任务进度

独立进度条，初始为 0，写入 0 到 100 的数字。可以在不同位置放置多个，各自有唯一 name，更新其中一个不会更新其他进度。

```python
{"type":"progress","name":"result_progress","label":"子任务进度","defaultValue":0}
```

`"output": {"data": "result_progress"}`，在 JSON 的 data 字段提供上述值。

**按任务选择进度位置**

1. 底部运行日志。顶层 `"progress": True` 对全插件生效。仅一个动作需要时，直接在该动作写 `{"args":["download"],"progress":True}`。动作值优先，False 可关闭日志百分比解析。用 `print("45%", flush=True)` 报告真实进度。回调主动调用 `ui.progress(45)` 也会显示总进度。停止按钮由宿主提供，勿重复声明。
2. 表单内多个独立进度。将以下两项放入 ui，动作写 `"output":{"download":"down","convert":"conv"}`。脚本每次输出一行 JSON，如 `print(json.dumps({"download":60,"convert":20}),flush=True)`。下一行可只含发生变化的字段。
3. 每个文件一条进度。在表格的进度列指定 `"formatter":"progress"`，列值传数字。用稳定 id 和 `upsert` 更新对应行。多文件不要把每行的百分比当成总进度。没有可计算比例时，输出状态或日志即可。

```python
# 放入 ui 的三个控件
[
    {"type":"progress","name":"down","label":"下载"},
    {"type":"progress","name":"conv","label":"转换"},
    {"type":"table","name":"files","label":"文件任务","columns":[
        {"key":"name","label":"文件名"},
        {"key":"percent","label":"进度","formatter":"progress"}]}
]
# 对应的动作定义，放入 actions
{"start":{"args":["start"],"output":{"download":"down","convert":"conv","rows":"upsert:files"}}}
# main.py 在 start 分支逐行输出，先 import json
print(json.dumps({"download":60,"convert":20,"rows":[
    {"id":1,"name":"A.mp4","percent":80},{"id":2,"name":"B.mp4","percent":40}]}),flush=True)
print(json.dumps({"rows":[{"id":2,"name":"B.mp4","percent":70}]}),flush=True)
```

#### 81. `description` — 属性清单

写入键值对象，以名称和值成对显示。编辑键值用 keyValue。

```python
{"type":"description","name":"result_description","label":"属性清单","defaultValue":{"类型":"图片","数量":3}}
```

`"output": {"data": "result_description"}`，在 JSON 的 data 字段提供上述值。

#### 82. `badge` — 状态标记

展示简短标记文本，可回填替换。

```python
{"type":"badge","name":"result_badge","label":"状态标记","defaultValue":"就绪"}
```

`"output": {"data": "result_badge"}`，在 JSON 的 data 字段提供上述值。

#### 83. `notification` — 结果通知

在页面内以状态提示显示字符串，不弹出系统通知。

```python
{"type":"notification","name":"result_notification","label":"结果通知","defaultValue":"等待处理"}
```

`"output": {"data": "result_notification"}`，在 JSON 的 data 字段提供上述值。

#### 84. `empty` — 空数据提示

显示提示文字。需自行安排显隐，表格为空不会自动联动该控件。

```python
{"type":"empty","name":"result_empty","label":"空数据提示","defaultValue":"暂时没有记录"}
```

`"output": {"data": "result_empty"}`，在 JSON 的 data 字段提供上述值。

#### 85. `loading` — 加载指示

写入 True 显示不定进度，False 隐藏指示。不会自动绑定任务。

```python
{"type":"loading","name":"result_loading","label":"加载指示","defaultValue":False}
```

`"output": {"data": "result_loading"}`，在 JSON 的 data 字段提供上述值。

#### 86. `skeleton` — 占位骨架

写入布尔值控制占位内容显隐。仅实际需要等待内容时使用。

```python
{"type":"skeleton","name":"result_skeleton","label":"占位骨架","defaultValue":False}
```

`"output": {"data": "result_skeleton"}`，在 JSON 的 data 字段提供上述值。

#### 87. `tooltip` — 悬停说明

trigger 为触发按钮文字，默认问号。悬停显示，离开或失焦收起。写入说明文本。

```python
{"type":"tooltip","name":"result_tooltip","label":"悬停说明","trigger":"?","defaultValue":"单位为秒"}
```

`"output": {"data": "result_tooltip"}`，在 JSON 的 data 字段提供上述值。

#### 88. `popover` — 点击说明

点击触发按钮切换说明浮层。写入纯文本。要放表单请用 dialog。

```python
{"type":"popover","name":"result_popover","label":"点击说明","trigger":"查看规则","defaultValue":"按编号选择记录"}
```

`"output": {"data": "result_popover"}`，在 JSON 的 data 字段提供上述值。

### 图片、音视频和时间轴

#### 89. `image` — 图片预览

写入一个本地图片路径，清空传空字符串。

```python
{"type":"image","name":"result_image","label":"图片预览","wide":True}
```

`"output": {"data": "result_image"}`，在 JSON 的 data 字段提供上述值。

#### 90. `audio` — 音频播放

写入一个本地音频路径，显示原生播放器，切换或关闭时注意播放状态。 音频和视频都可写入空字符串停止播放、卸载当前媒体并隐藏播放器。切换页面不等于清空控件。

```python
{"type":"audio","name":"result_audio","label":"音频播放","wide":True}
```

`"output": {"data": "result_audio"}`，在 JSON 的 data 字段提供上述值。

#### 91. `video` — 视频播放

写入一个本地视频路径，使用宿主浏览器的解码和播放能力。

```python
{"type":"video","name":"result_video","label":"视频播放","wide":True}
```

`"output": {"data": "result_video"}`，在 JSON 的 data 字段提供上述值。

#### 92. `imageViewer` — 放大查看

写入图片路径，点击或回车打开预览，支持缩放和适应窗口。

```python
{"type":"imageViewer","name":"result_imageViewer","label":"放大查看","wide":True}
```

`"output": {"data": "result_imageViewer"}`，在 JSON 的 data 字段提供上述值。

#### 93. `gallery` — 图片集

写入路径数组，点击缩略图查看大图。空数组清空。

```python
{"type":"gallery","name":"result_gallery","label":"图片集","wide":True}
```

`"output": {"data": "result_gallery"}`，在 JSON 的 data 字段提供上述值。

#### 94. `imageCompare` — 滑动对比

写入恰好两条图片路径或 None。通过滑块对比，滑块位置无返回值。

```python
{"type":"imageCompare","name":"result_imageCompare","label":"滑动对比","wide":True}
```

`"output": {"data": "result_imageCompare"}`，在 JSON 的 data 字段提供上述值。

#### 95. `imageCrop` — 裁剪选区

写入单张图片路径。读取 x、y、width、height 百分比对象，无图时为 null。另存裁剪图由工具箱保存 PNG，原文件路径应由输入控件另行传递。

```python
{"type":"imageCrop","name":"crop","label":"裁剪选区","wide":True}
```

`"stdin": "crop"`，脚本用 `json.load(sys.stdin)` 读取。

#### 96. `waveform` — 音频波形

写入音频路径。绘制首通道波形，点击波形定位播放，不能从它读取时间轴剪辑数据。

```python
{"type":"waveform","name":"result_waveform","label":"音频波形","wide":True}
```

`"output": {"data": "result_waveform"}`，在 JSON 的 data 字段提供上述值。

#### 97. `timeline` — 时间轴

duration 默认 60 秒，step 默认 0.1 秒。省略 tracks 时读秒数。带 tracks 时可缩放并在轨内拖动片段，读含 time 与 tracks 的对象，写入秒数可定位，写入对象可替换轨道。

```python
{"type":"timeline","name":"sequence","label":"时间轴","duration":30,"step":0.1,"markers":[{"time":5,"label":"开场"}],"tracks":[{"label":"画面","clips":[{"id":"a","label":"片段","start":0,"duration":5}]}]}
```

`"stdin": "sequence"`，脚本用 `json.load(sys.stdin)` 读取。

### 统计图

#### 98. `chart` — 横条统计

按最大值显示多条进度条。写入带 label 和非负 value 的记录数组。

```python
{"type":"chart","name":"result_chart","label":"横条统计","defaultValue":[{"label":"完成","value":5},{"label":"剩余","value":2}]}
```

`"output": {"data": "result_chart"}`，在 JSON 的 data 字段提供上述值。

#### 99. `barChart` — 柱状图

按数组顺序对比各组数值，支持正负值。

```python
{"type":"barChart","name":"result_barChart","label":"柱状图","defaultValue":[{"label":"甲","value":2},{"label":"乙","value":5}]}
```

`"output": {"data": "result_barChart"}`，在 JSON 的 data 字段提供上述值。

#### 100. `lineChart` — 折线图

按输入顺序等距连线，时序数据由脚本先排序。

```python
{"type":"lineChart","name":"result_lineChart","label":"折线图","defaultValue":[{"label":"周一","value":2},{"label":"周二","value":5}]}
```

`"output": {"data": "result_lineChart"}`，在 JSON 的 data 字段提供上述值。

#### 101. `pieChart` — 饼图

按非负部分计算占比。传实际数量即可，全部为零时没有有效扇区。

```python
{"type":"pieChart","name":"result_pieChart","label":"饼图","defaultValue":[{"label":"完成","value":7},{"label":"剩余","value":3}]}
```

`"output": {"data": "result_pieChart"}`，在 JSON 的 data 字段提供上述值。

#### 102. `scatterChart` — 散点图

按数值 x 定位，纵轴取 value 或 y。省略 x 时按序号处理。

```python
{"type":"scatterChart","name":"result_scatterChart","label":"散点图","defaultValue":[{"x":1,"y":8},{"x":5,"y":2}]}
```

`"output": {"data": "result_scatterChart"}`，在 JSON 的 data 字段提供上述值。

## 布局属性与组合

### 先安排操作区和数据区

1. 从最常用的一次操作出发，先确定打开时应该看见什么、需要选什么、执行后在哪里看结果。按用户约定设置 `defaultValue`，首次进入就给出常用范围，保留查看完整数据的入口。区分关闭重开和切回已打开的标签页，不在切页或刷新时重置用户刚选的条件。
2. 把刷新、执行、常用筛选放在数据区之外，按使用顺序紧凑排列。单条操作跟着对应记录，批量操作放在列表外。工具箱已有的停止、日志和进度入口按原有机制使用。让数据增多时只滚动列表，用户在末行也能直接刷新，无需先滚回页首。
3. 有限且明确的选项优先用 `choice`、`radio` 或开关。来自当前数据的选项用 `choices:控件名` 回填，筛选提供清除条件的方式。自由关键词才用输入框。`table`、`list`、`tree` 自带「筛选记录」，会在声明的数据列中做包含匹配；只有确需限定某一列时才另设该列筛选。不要给每列都加输入框。需要精确匹配时用单独的条件并在脚本中按字段比较。
4. 简单表单自动排列能满足要求就沿用。控件较多时，短按钮按内容宽度排列，长路径和名称分配剩余宽度，结果区通栏。先减少重复标题、重复搜索和无用留白，再调整列宽、行距和标签位置。优先让常用操作和结果同屏，避免把必用内容折叠起来，或让按钮文字、列标题换行截断。
5. 确实存在多个独立步骤时，按操作分组，使用分页或侧边导航。不要为消除滚动而隐藏必要字段、裁掉内容、强行缩小字号或禁用所有换行。若最小窗口仍有溢出，先重新安排操作和数据区，再让需要浏览的区域局部滚动。

### 按可用空间设置尺寸

- **宽度**。按插件内容区计算，扣除侧栏、卡片内边距和列间距。表格还要给选择框、排序图标、行按钮和滚动条留位置。只给长度稳定的列指定 `width`，长文本列用 `minWidth` 留出伸缩空间。窗口变宽时让数据区利用新增空间。窄窗口下只有各项仍能完整显示时才用 `collapse=False` 保持多列。
- **高度**。从窗口内容区高度中扣除页签、标题、操作区、表格外的标签与搜索行、日志栏、边距和间距，剩余空间给表格。表格自身的 `height` 是包含表头的高度上限，支持 CSS 长度表达式；`layout.height` 只设置控件外框。不要用固定的大高度撑开整页，也不要把自带滚动的表格再套进同方向的 `scroll`。
- **调试**。先放入足够多的样本，把筛选项、行按钮和实际会出现的提示都显示出来。按实际占用调整高度，检查切换条件前后按钮位置是否稳定。能检查页面元素时，比较 `.work-scroll` 的 `scrollHeight` 与 `clientHeight` 判断外层是否溢出，再实际滚动表格并点击操作。不要只看空表或最大化窗口。

省略 layout 就按声明顺序自动排。普通表单默认两列，窄区域会收成一列。parameters 下 text、file、textarea 默认通栏。ui 中 table、list、tree、textarea、code、codeEditor、fileExplorer、log、divider、heading、image、video、audio、chart、progress、files 默认通栏。可用 wide 改变普通控件的通栏设置。分页整体占一行，普通容器默认通栏。

### 容器内部

把下表片段放在根字典、页面或相应容器的 layout 内。网格属性用于 fields 网格，Flex 属性用于 row、toolbar。split 的比例用 position，column 是单列堆叠，overlay 的子项在同一格。数字尺寸按像素，轨道数字是列数或比例，字符串尺寸按 CSS 书写。

| 属性与示例 | 含义 |
|---|---|
| `"columns": 3` | 三等分。也可写 `[2,1]` 表示两列宽度比，`["160px",1]` 表示左固定、右自适应。 |
| `"minColumn": 220` | 每列最小目标宽度，按可用空间排入尽可能多的列。与 columns 同时出现时 columns 优先。 |
| `"rows": ["auto","180px"]` | 显式行高轨道。数字与数组规则和 columns 相同。 |
| `"autoRows": "minmax(40px, auto)"` | 自动增加的网格行的高度范围。 |
| `"flow": "row"` | 网格自动填入方向。column 按列放，row dense 可能让后面的内容补进空格。 |
| `"gap": 12` | 统一间距。 |
| `"rowGap": 8`、`"columnGap": 16` | 分别指定上下、左右间距。 |
| `"alignItems": "start"` | 容器内各项在交叉方向的对齐，常用 start、center、end、stretch。 |
| `"justifyItems": "stretch"` | 网格子项默认的行内对齐。 |
| `"alignContent": "start"` | 容器有剩余空间时，轨道整体在交叉方向的位置。 |
| `"justifyContent": "space-between"` | 主方向上的整体分布，工具栏常用。 |
| `"wrap": True` | Flex 子项空间不足时允许换行，False 禁止换行。 |
| `"flexDirection": "row"` | Flex 方向，可用 column 等 CSS 值。 |
| `"collapse": False` | 取消窄容器默认的子项通栏规则。需要保留多列时要显式指定 columns，并检查窄窗口。 |

### 单项尺寸和位置

放在每个子项的 layout 中。序号从 1 开始。宽度和高度作用于控件外框。网格位置只对网格直接子项生效，Flex 伸缩只对 Flex 直接子项生效。

| 属性与示例 | 含义 |
|---|---|
| `"col": 2`、`"span": 2` | 从第 2 列起，占 2 列。省略 col 自动放置，省略 span 占一列。 |
| `"row": 1`、`"rowSpan": 2` | 从第 1 行开始，占 2 行。仅写 rowSpan 会自动选起始行。 |
| `"width": "100%"`、`"height": 180` | 宽、高。不要把字段高度和表格内容区的 height 混用。 |
| `"minWidth": 140`、`"maxWidth": 360` | 限制最小与最大宽度。 |
| `"minHeight": 60`、`"maxHeight": 300` | 限制最小与最大高度。 |
| `"labelWidth": 88` | 标题放在左侧，指定标题列宽，窄区域恢复上下排列。 |
| `"margin": "0 8px"`、`"padding": 8` | 外边距、内边距。 |
| `"alignSelf": "center"`、`"justifySelf": "end"` | 单项覆盖容器对齐。justifySelf 用于网格。 |
| `"aspectRatio": "16 / 9"`、`"overflow": "auto"` | 外框比例和溢出行为。 |
| `"flexGrow": 1`、`"flexShrink": 0`、`"flexBasis": 200` | 剩余空间分配、收缩系数、初始大小。 |
| `"flex": "1 1 200px"` | 一次指定上述三个值，与分项写法择一。 |

```python
{"type":"grid","layout":{"columns":[2,1],"gap":12,"alignItems":"end"},"items":[
    {"type":"text","name":"title","label":"名称","layout":{"labelWidth":64}},
    {"type":"number","name":"count","label":"数量","defaultValue":1,"min":1},
    {"type":"toolbar","layout":{"span":2,"wrap":True},"items":[
        {"type":"search","name":"query","label":"筛选","layout":{"flex":"1 1 180px"}},
        {"type":"button","label":"获取","action":"fetch"}
    ]}
]}
```

用 sidebar 分开工作步骤时，页对象本身写 label、layout、items。section 只分组，具体控件放页面的 items。steps 的上一步和下一步只切换页面。内容区独立滚动，工具箱固定底部日志。不要给每页重复创建运行日志或第二套停止逻辑。

### 示例：常用操作在上，长列表独立滚动

下面是可独立运行的示例。默认查看待处理项，切换范围和点击刷新共用同一个只读动作。关键字搜索使用表格自带的输入框。示例假设表格以外共占 530 像素，内容区高 740 像素时，表格最多占 210 像素。实际制作时重新测量，不能照搬扣除值和最小高度。若剩余高度容不下表头和一行数据，先精简上方布局。

```python
import argparse
import json
import sys


def get_metadata():
    return {
        "title": "记录查询", "description": "按处理状态浏览记录。",
        "name": "记录查询", "category": "示例",
        "dependencies": [], "parameters": [], "kind": "interactive",
        "onOpen": "fetch",
        "layout": {"columns": ["max-content", 1], "columnGap": 12,
                   "rowGap": 8, "alignItems": "center"},
        "actions": {
            "fetch": {"args": ["--scope", "{field:scope}"], "output": "replace:items"}
        },
        "ui": [
            {"type": "button", "label": "刷新", "action": "fetch", "primary": True},
            {"type": "choice", "name": "scope", "label": "范围",
             "choices": ["待处理", "全部"], "defaultValue": "待处理",
             "onChange": "fetch", "layout": {"labelWidth": 36, "maxWidth": 260}},
            {"type": "table", "name": "items", "label": "记录", "key": "id",
             "wide": True, "selection": "none", "rows": [],
             "height": "max(96px, calc(100vh - 530px))",
             "columns": [
                 {"key": "id", "label": "编号", "sorter": "number", "width": 96},
                 {"key": "title", "label": "名称", "minWidth": 140},
                 {"key": "state", "label": "状态", "width": 112}
             ]}
        ]
    }


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--scope", choices=["待处理", "全部"], default="待处理")
    scope = parser.parse_args().scope
    rows = [{"id": i, "title": f"记录 {i}", "state": "待处理" if i % 2 else "已完成"}
            for i in range(1, 101)]
    print(json.dumps([r for r in rows if scope == "全部" or r["state"] == scope], ensure_ascii=False))


if __name__ == "__main__":
    main()
```

直接运行 `python main.py` 返回 50 条，`python main.py --scope 全部` 返回 100 条。界面中切换到全部，滚到列表末尾再刷新，检查刷新按钮仍可见、列表没有跳回顶部。关闭再打开应回到待处理。耗时查询或会写入数据的操作，根据实际需求由用户主动执行，勿照搬这里的自动触发方式。

## 表格交互的完整约定

table、list、tree 共用同一个数据接口。表格读取返回数据行数组。当前点击行、选中集合、整表是三种输入。选中与行按钮相互独立。

| 层级 | 属性与行为 |
|---|---|
| 表格 | rows 初始数组，key 默认 id，主键必须非空且在表内唯一，前后类型一致。columns 省略时展示 label 列。高度上限 height 默认 365。 |
| 选择 | selection 省略为单选，multiple 增加勾选列，none 禁止选行。rangeCopy=True 改成矩形区域复制，关闭整行选择，不能与按选中行执行的动作混用。 |
| 筛选和分页 | 自带关键字搜索。pageSize 正数启用分页，groupBy 指定分组字段，columnPicker=True 显示列选择。筛选和翻页不会把整表输入变成当前可见行。 |
| 刷新与位置 | `table`、`list`、`tree` 全量刷新由工具箱恢复可见行的位置、行内偏移和横向滚动。后台页面在重新显示时恢复。原位置超出新数据范围时以可滚动范围为限。位置按显示顺序计算，重排后同一位置的记录可能改变。插件无需发送滚动指令。 |
| 数量 | 关键字和列筛选共同决定“共 N 条”，清除筛选后按剩余条件重新统计。分页时统计全部匹配记录，树形表格统计匹配的顶层记录。“已选”单独统计。 |
| 筛选后的选中记录 | 搜索或按列筛选可能隐藏已选行，`{selected:items.id}` 仍可能包含这些行的编号。只操作当前点击的记录时，用行内按钮或右键菜单传 `{row:id}`。批量操作按业务要求确定是否包含隐藏的已选行，不能把选中范围当成可见范围。 |
| 行进度 | 列内填写 `"formatter":"progress"`，每行对应字段为 0 到 100 的数字，按 id 更新。 |
| 展示与导出 | movableColumns 开启列拖动。movableRows 开启行拖动。persist 保存列、排序、表头筛选设置，表格名需稳定。export 开启 CSV、JSON 导出，范围是筛选后的活动记录。 |
| 列 | 每列 key 对应数据字段，label 是列标题，minWidth 默认 90。支持 width、align、visible、frozen、sortable、sorter、filter、calc。例见下方。 |
| 编辑 | editable=True 才启用编辑，editor 默认 input。可用 list 与 editorParams.values 限定选择。validator 指定校验。界面中的修改未自动写回源文件。 |
| 行操作 | buttons 的每项有 label、action、可选 confirm，同时产生右键菜单。actionsWidth 默认 175。doubleClick 填操作名，双击直接触发。 |
| 变更 | onChange 可能来自选中变化、单元格编辑或行移动。编辑和移动会携带当前行，单纯改变勾选不保证有当前行。不要用一个无条件读取 row 的操作处理所有事件。 |
| 树 | 子行放 children。loadChildren 填动作名。待展开的父节点设 lazy=True、children=[]。展开时传入父行，用 children:表名 写回子行，成功后该节点不重复加载。 |

```python
{"type":"table","name":"items","label":"清单","selection":"multiple",
 "pageSize":10,"height":320,"persist":True,"columnPicker":True,"export":True,
 "movableColumns":True,"movableRows":True,"actionsWidth":120,
 "columns":[
    {"key":"id","label":"编号","frozen":True,"width":90},
    {"key":"title","label":"名称","filter":"input","editable":True,"validator":"required"},
    {"key":"level","label":"级别","editable":True,"editor":"list",
     "editorParams":{"values":["普通","优先"]}},
    {"key":"size","label":"数量","sorter":"number","align":"right","calc":"sum"}
 ],
 "rows":[{"id":1,"title":"海边","level":"普通","size":3}],
 "buttons":[{"label":"查看","action":"inspect"}],"doubleClick":"inspect"}
```

```python
{"type":"tree","name":"library","label":"素材","loadChildren":"expand",
 "rows":[{"id":"video","label":"画面","children":[],"lazy":True}]}
```

对应操作可声明 `"expand":{"args":["expand","{row:id}"],"output":"children:library"}`。脚本收到 `expand video` 后输出一行 `[{"id":"v1","label":"开场"}]`。没有子项时返回 `[]`。只有在展开动作中才能向加载中的节点写 children。

## 媒体与数据格式

预览控件接收本机文件路径，绝对路径直接定位，相对路径相对于插件目录。宿主按扩展名推断图片、视频或音频类型，每个文件上限 32 MiB，播放取决于 WebView2 解码能力。不要直接传网页地址、任意二进制或整个大视频。输入路径和输出预览分开命名。

```python
{"type":"timeline","name":"at","label":"定位","duration":60,"step":0.5,
 "markers":[{"time":10,"label":"第十秒"}],"defaultValue":5}
```

单轨定位读秒数，用 `"--at={field:at}"`。多轨用 `"stdin":"sequence"` 读取完整对象，轨道有 label 和 clips，片段有 id、label、start、duration，时间单位为秒。拖动改变同一轨的 start。时间轴只提供编辑数据，实际输出媒体由业务脚本完成。图表用数组，文本和布尔等单值通过对象字段回填。不要把只展示结果的控件当作输入。

## `main()` 函数与 argparse 的对应规则

使用自动参数时，工具箱通过 `--参数名 值` 将输入交给脚本。定义命令行时优先用 `argparse`。已有可独立运行的入口可以直接复用。未声明参数时可直接执行 main()。

### 对应关系速查表

| `get_metadata` 中的 type | argparse 写法 | 说明 |
|:--|:--|:--|
| `text` | `add_argument('--name', type=str)` | 字符串 |
| `number` | `add_argument('--name', type=int)` 或 `type=float` | 数字 |
| `boolean` | `add_argument('--name', action='store_true')` | ⚠️ 必须用 action |
| `choice` | `add_argument('--name', type=str)` | 传的是 value 值 |
| `textarea` | `add_argument('--name', type=str)` | 长文本也是字符串 |
| `file` | `add_argument('--name', type=str)` | 文件路径字符串 |
| `folder` | `add_argument('--name', type=str)` | 文件夹路径字符串 |

### 参数名对应规则

自动组装时，`get_metadata()` 中参数的 `name` 字段 **必须** 与 `argparse` 中的参数名完全一致：

```python
# get_metadata 中
{'name': 'output_path', 'type': 'folder', 'label': '保存位置', 'required': True}

# main 中 —— 必须对应
parser.add_argument('--output_path', type=str, required=True)  # ✅ 一致
# parser.add_argument('--save_path', type=str)  # ❌ 不一致，收不到 --output_path
```

---

## 第三方依赖处理

如果脚本使用了非标准库的第三方包：

1. 在 `get_metadata()` 的 `dependencies` 列表中声明
2. 在文件头部用 `try/except ImportError` 做优雅降级

```python
import argparse
try:
    import requests
    from PIL import Image
except ImportError as e:
    print(f'错误：缺少必要的依赖包 -> {e.name}')
    print('请在工具箱中为此脚本配置虚拟环境，并安装依赖。')
    raise SystemExit(1)

def get_metadata():
    return {
        'description': '读取图片并查询资料',
        'dependencies': ['requests', 'Pillow'],
        'parameters': []
    }
```

---

声明示例为 `["Pillow>=10", "qrcode[pil]"]`。pip 分发名和导入名可能不同，例如 Pillow 与 PIL。仅列真实依赖。标准库、同目录模块和外部 exe 不填入 dependencies。不要把导入失败当成成功结束。

无依赖的插件直接打开。有依赖且尚未配置的插件首次打开进入“环境与依赖”。选择已有环境即保存绑定，新建环境只创建和选中。点击“检测依赖”可检查版本、环境条件及可选依赖。需要安装时点击“一键安装”并确认。成功后留在配置页，不自动复检，点击“返回”进入插件。

已配置的插件平时直接打开，执行前不重复检测。删除绑定的虚拟环境后，受影响的插件改用 default。声明了依赖的插件下次打开时由工具箱自动检测一次，满足要求直接进入插件，缺包或版本不符则在配置页显示结果。同一插件多开共用这次检测。不要在脚本里自动安装依赖或创建环境。CLI 使用绑定的解释器，缺失时先修复环境。业务所需的文件、登录授权或外部程序由实际任务判断，不能以依赖已安装代替。

## 输出规范

脚本通过 `print()` 输出信息到工具箱底部运行日志。需要区分普通提示、警告和错误时，可选用以下前缀。示例逐行按需选用。

```python
print('🚀 开始处理...')
print('✅ 任务完成！')
print('❌ 发生错误: ...')
print('⚠️ 警告: ...')
print('ℹ️ 提示: ...')
```

---

## 操作、命令和数据通信

### 从点击到执行

1. 普通运行按钮对应 run，未声明 run 时从 parameters 自动组装参数。kind 为 interactive 时不添加默认运行按钮，必须给用户提供需要的操作入口。按钮 action、表格 buttons、菜单项、doubleClick、onChange、onOpen、loadChildren 都按操作名查找 actions。
2. 校验后收集可读控件值、各表选中记录以及事件携带的当前行。运行时只会把 args 和 stdin 指定的内容传给普通脚本。可复用一个操作，例如查询和刷新都指向 fetch。
3. 每次操作启动插件绑定环境的 Python。命令型操作在插件目录运行 main.py。自动 parameters 入口的工作目录可能为工具箱根目录。脚本定位自身资源统一使用 `Path(__file__).resolve().parent`。同一标签页一次运行一个任务。普通单击插件卡片时，若已有同一插件的标签页，切回最早打开且仍未关闭的那一页，中键或 Ctrl+单击插件卡片可开独立标签并行运行，不需要声明多开开关。各页的输入、选择、日志、进度和停止互相独立，共享环境绑定和保存的默认值。隐藏插件只移除首页入口，已打开的页仍可操作。界面保留参数和表格，脚本进程的全局变量不会跨点击保留。
4. 工具箱读日志、进度和结果，按退出码和界面回填情况显示完成或失败。停止会终止本次任务进程树，已写文件和已回填行不会自动撤销。关闭工具页会结束该页的会话。需要持久保存的数据由具体插件按用户要求处理。

### actions 字段逐项说明

```python
{
    "fetch": {"args":["list","--query={field:query}"],"output":"replace:items"},
    "inspect": {"args":["show","{row:id}"],"output":{"text":"report"}},
    "apply": {"args":["batch","--ids","{selected:items.id}","{flag:detail}","--stdin"],
              "stdin":"items","output":{"updates":"upsert:items","message":"report"}},
    "reset": {"args":["defaults"],"output":{"query":"query","detail":"detail"},"validate":False}
}
```

这是 actions 的值。按钮标识 fetch 可调用真实子命令 list。命令名由脚本决定，允许仅传 `["--mode","list"]`，没有参数就写 `[]`。不要把整条命令写成一段字符串。不要在 args 中再塞 Python 路径或 main.py。

| 参数写法 | 解析结果 | Python 接收示例 |
|---|---|---|
| `"list"` | 原样传固定子命令 | `sub.add_parser("list")` |
| `"--title={field:title}"` | 替换为单个值，保留空格和以减号开头的文本 | `cmd.add_argument("--title")` |
| `"--count", "{field:count}"` | 两项，数字转字符串传递 | `cmd.add_argument("--count", type=int)` |
| `"{flag:verbose}"` | 真值传 --verbose，假值省略。仅用布尔字段 | `cmd.add_argument("--verbose", action="store_true")` |
| `"--files", "{field:files}"` | 数组必须独占一项才逐项展开，空数组不提供值 | `cmd.add_argument("--files", nargs="*")` |
| `"--range", "{field:span}"` | 两个已填写的数字 | `cmd.add_argument("--range", nargs=2, type=float)` |
| `"{row:id}"` | 当前点击行的 id | `cmd.add_argument("id", type=int)` |
| `"{selected:items.id}"` | 表格 items 勾选记录的 id 逐项传入，未选择时拒绝执行 | `cmd.add_argument("ids", nargs="+", type=int)` |

- field 与 row 可嵌入一个参数中。flag 与 selected 必须独占数组一项。字段名由字母、数字、下划线组成，selected 中的点分隔表名和列键。字段需确实存在于当前输入或行中。
- 自动参数遇到 None、非必填空字符串时省略。显式 args 中空字符串仍会传入。可选数字可能为空时，让脚本处理空值或设合适的默认值。多值里含对象、空端、长文本或大量路径时优先用 stdin，不要让脚本猜字符串中的列表结构。
- 顶层 parameters 与 ui 可同时使用。显式 args 不会自动附带 parameters。脚本参数名可独立于控件名，例如 `"--name={field:title}"` 对应 `--name`。

### 标准输入 stdin

一次操作可传一个字段或全部可读值。`"stdin":"items"` 传表格全部行，`"stdin":"*"` 传字段名到值的对象，里面不自动附加选中集合或当前行。优先只传所需字段。表格选中编号仍用 selected。顶层值为 None 时宿主不写入内容，应避免在空值时读取。脚本需要时明确传入 --stdin，避免独立启动时等待终端输入。

多页插件按操作声明输入。普通脚本的运行按钮读取 `parameters`，应用和服务按 `command` 模板取值，带 `args` 的动作只取模板和 `stdin` 引用的字段。Python 回调仍接收完整表单。隐藏页面不会自动排除被引用的字段，`"stdin":"*"` 也包含隐藏页的可读数据。

例如批量处理页可用 `{"args":["batch","--stdin","--out={field:output}"],"stdin":"files"}`，让脚本从标准输入读取有序文件列表。单文件页用 `{"args":["single","--input={field:input}"]}`。同一页可切换文件夹和文件列表时，用互斥的 `showWhen` 分别显示对应操作，文件夹模式只传目录。不要为读取一项参数提交其他页面的大表格或文件列表。

```python
import argparse
import json
import sys

parser = argparse.ArgumentParser()
parser.add_argument("--stdin", action="store_true", help="读取 JSON 数组")
args = parser.parse_args()
rows = json.load(sys.stdin) if args.stdin else []
print(json.dumps({"count": len(rows)}, ensure_ascii=False))
```

配合 `{"args":["--stdin"],"stdin":"items","output":{"count":"total"}}`，total 是 output 控件名。stdin 无需插件额外创建临时文件。

### 标准输出 output

没有 output 时，普通输出按日志处理。启用 progress 后百分比文本如 `print("45%", flush=True)` 驱动总进度，100% 后仍以任务结束状态为准。脚本遇到业务错误时给出具体原因并以非零码退出。GUI 合并 stdout 和 stderr。命令行下最好保持 stdout 只放数据，说明和进度写到 stderr。

有 output 时，每行只输出一个完整 JSON 数组或对象。使用 `print(json.dumps(result, ensure_ascii=False, allow_nan=False), flush=True)`。不要缩进，不加“结果”等前缀，不用 print(dict) 的 Python 表示。可多次输出，工具箱逐行回填。普通日志避免整行正好是一条 JSON 数组或对象。未收到任何匹配结果时会提示失败。

| 操作里的 output 值 | 脚本输出的一整行 | 行为 |
|---|---|---|
| `"replace:items"` | `[{"id":1,"title":"A"}]` | 全量替换，按主键保留仍存在的选中行，包括树形表格的子行。移除的行不再选中。空数组清空。 |
| `"upsert:items"` | `[{"id":1,"status":"完成"}]` | 按主键更新或插入。 |
| `"remove:items"` | `[1,3]` | 从表格移除指定主键，对磁盘无操作。 |
| `"children:library"` | `[{"id":"s1","label":"片段"}]` | 填入正在展开的节点。 |
| `"choices:city"` | `[{"label":"杭州","value":"hz"}]` | 替换候选项。想同时设置默认值时先写候选再写选中值。 |
| `"info"` | `{"宽度":1280,"高度":720}` | 把整个对象交给名为 info 的 description 控件。 |
| `{"percent":"meter","message":"report"}` | `{"percent":25,"message":"第一步"}` | 将字段分别写进 progress 和 output。 |
| `{"data":["bars","trend"]}` | `{"data":[{"label":"一月","value":3}]}` | 一份数据送给多个目标。 |
| `{"updates":"upsert:items","tip":"report"}` | `{"tip":"正在汇总"}` | 每条对象可只带部分键，至少命中一个映射字段。 |

单个数字、布尔值或路径也放进一个对象后再映射。写普通控件直接用名字，不加 set: 前缀。只有支持动态候选的控件才可用 choices，包括 choice、multiselect、radio、checks、autocomplete、searchSelect、segmented、rating、cascade、transfer、treeView、treeSelect，数据结构仍须符合具体控件。程序写值不会保证触发下一轮 onChange，在同一个结果里返回必要的联动值。不要靠按钮间的隐式进程内状态传值。

### GUI、独立脚本与 AI 调用

- 在插件目录独立运行 `python main.py --help`，再按实际参数调用。命令式脚本建议用 argparse 的 add_subparsers，帮助信息写清输入、是否读取管道、结果和副作用。
- 在工具箱根目录，`python cli.py list` 列出脚本，`python cli.py info "目录名"` 看参数和按钮模板，`python cli.py venvs` 只读列出已登记的环境和解释器状态，不创建或修复环境。`python cli.py run "目录名" --help` 将参数原样交给脚本，不会替换 GUI 占位符。调用者提供真实值及所需标准输入。CLI 不读取打开窗口当前的勾选行。
- 用模板 C 的例子，按钮 sum 对应子命令 total，调用 `python cli.py run "样本统计" total 1 3`。结果直接由命令脚本打印。自动参数插件的 CLI 还可能打印运行信息，不要一概当成纯 JSON。
- `python cli.py snapshot "目录清单.md"` 会写文件，仅在需要生成清单时使用。清单可能含本地路径和参数默认值，不当成可公开分发的插件内容。
- 命令行没有界面校验和确认框。脚本独立验证业务必要输入，尤其是变更用户数据的命令。未经授权不执行破坏性操作。含空格路径作为单项参数传递，勿拼接 shell 指令。

### 其他受支持的运行入口

普通 Python 插件使用上述 args 路线即可。以下仅在确实需要宿主专用功能时采用。

- `{"kind":"service","command":["{python}","-u","server.py","--port","{port}","--root","{field:folder}"]}`。服务按钮可启动、停止、重启。server.py 自己解析参数并按预期监听。{port} 为宿主临时选择的本机端口，真正绑定由服务完成。服务进程保持前台运行，便于停止。
- `{"kind":"app","command":["bin/viewer.exe","{field:source}"]}`。按钮启动插件目录下的应用。首项用 {python} 可取绑定解释器，其他程序相对插件目录解析。command 中可替换 field 和 port，不能把整个 args 语法搬过来。例中 folder、source 需另行声明。CLI run 直接运行 main.py，不替 GUI 启动 command。
- 运行器还支持在 actions 中给出模块函数名，例如 `{"sync":"actions:sync","reset":{"handler":"actions:reset","validate":False}}`。冒号前为同目录模块名，后为函数名。工具箱传入 ui 对象，ui.values 是输入，ui.selected 按表名取选中行数组，ui.row 是当前行或 None，ui.event 为事件来源，ui.state 为本页状态字典。调用 ui.set(name,value)、ui.rows(name,rows,mode)、ui.choices(name,items)、ui.notice(text)、ui.progress(percent) 可更新界面。mode 可选 replace、upsert、remove、children。不要混填 handler 和 args。只定义回调不会生成独立命令行入口，业务函数保持独立。

```python
# 若已明确采用模块回调，这一段位于 actions.py
def sync(ui):
    chosen = ui.selected.get("items", [])
    ui.state["count"] = len(chosen)
    ui.set("report", f"已选 {len(chosen)} 条")
    ui.progress(100)
```

## 完整脚本模板

### 模板 A：有参数的脚本

此模板只检查输入并展示输出计划，不写文件。用于演示 file、folder、number 和 boolean 的自动参数传递。

```python
import argparse
import sys
from pathlib import Path

def get_metadata():
    """获取脚本元数据"""
    return {
        'name': '脚本显示名',
        'description': '这个脚本做什么的一句话描述。',
        'dependencies': [],
        'parameters': [
            {
                'name': 'input_file',
                'type': 'file',
                'label': '输入文件',
                'required': True
            },
            {
                'name': 'output_path',
                'type': 'folder',
                'label': '保存位置',
                'required': True,
                'placeholder': '选择目标文件夹'
            },
            {
                'name': 'quality',
                'type': 'number',
                'label': '质量 (1-100)',
                'defaultValue': 85
            },
            {
                'name': 'verbose',
                'type': 'boolean',
                'label': '显示详细日志',
                'defaultValue': False
            }
        ],
        'category': '工具',
        'icon': ''
    }

def main():
    # Windows 终端编码兼容（防止 emoji 输出报错）
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description='脚本描述')
    parser.add_argument('--input_file', type=str, required=True)
    parser.add_argument('--output_path', type=str, required=True)
    parser.add_argument('--quality', type=int, default=85)
    parser.add_argument('--verbose', action='store_true')
    args = parser.parse_args()

    print('🚀 开始处理...')

    # 这里示范读取输入信息和计算输出位置，实际处理按业务替换
    source = Path(args.input_file)
    folder = Path(args.output_path)
    if not source.is_file() or not folder.is_dir():
        parser.error("请选择已有的文件和输出目录")
    if not 1 <= args.quality <= 100:
        parser.error("质量应为 1 到 100")
    if args.verbose:
        print(f"源文件大小 {source.stat().st_size} 字节")
    print(f"计划输出 {folder / source.name}，质量 {args.quality}")

    print('✅ 任务完成！')

if __name__ == '__main__':
    main()
```

### 模板 B：无参数的脚本

无需输入的查询直接运行，使用工具箱提供的运行和停止按钮。

```python
def get_metadata():
    """获取脚本元数据"""
    return {
        'name': '系统信息',
        'description': '显示当前系统的基本信息。',
        'dependencies': [],
        'parameters': [],
        'category': '工具',
        'icon': ''
    }

def main():
    import sys
    import platform
    # Windows 终端编码兼容（防止 emoji 输出报错）
    sys.stdout.reconfigure(encoding='utf-8')
    print('🖥️ 系统信息')
    print(f'操作系统: {platform.system()} {platform.version()}')
    print(f'Python 版本: {platform.python_version()}')
    print(f'处理器: {platform.processor()}')
    print('✅ 完成')

if __name__ == '__main__':
    main()
```

---

### 模板 C：获取列表、查看一行、勾选求和

保存为 `scripts/样本统计/main.py`。只使用标准库。直接运行 `python main.py list`、`python main.py show 2`、`python main.py total 1 3`。界面按钮与这些命令共用同一份数据。编号 1 和 3 合计为 20。

```python
import argparse
import json
import sys


def get_metadata():
    return {
        "title": "样本统计",
        "description": "查询演示记录，查看单项或合计已选数量。",
        "category": "示例",
        "dependencies": [],
        "kind": "interactive",
        "actions": {
            "fetch": {"args": ["list"], "output": "replace:items"},
            "inspect": {"args": ["show", "{row:id}"], "output": {"text": "report"}},
            "sum": {"args": ["total", "{selected:items.id}"], "output": {"text": "report"}}
        },
        "ui": [
            {"type": "toolbar", "items": [
                {"type": "button", "label": "获取列表", "action": "fetch", "primary": True},
                {"type": "button", "label": "合计选中项", "action": "sum", "requiresSelection": "items"}
            ]},
            {"type": "table", "name": "items", "label": "样本", "selection": "multiple",
             "columns": [{"key": "id", "label": "编号"}, {"key": "amount", "label": "数量"}],
             "buttons": [{"label": "查看", "action": "inspect"}]},
            {"type": "output", "name": "report", "label": "结果", "wide": True}
        ]
    }


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    amounts = {1: 12, 2: 16, 3: 8}
    parser = argparse.ArgumentParser(description="查询样本与合计")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list", help="输出样本数组")
    show = commands.add_parser("show", help="查询一条记录")
    show.add_argument("id", type=int, choices=list(amounts))
    total = commands.add_parser("total", help="合计指定编号")
    total.add_argument("ids", nargs="+", type=int, choices=list(amounts))
    args = parser.parse_args()
    if args.command == "list":
        result = [{"id": i, "amount": n} for i, n in amounts.items()]
    elif args.command == "show":
        result = {"text": f"编号 {args.id} 的数量为 {amounts[args.id]}"}
    else:
        result = {"text": f"合计 {sum(amounts[i] for i in args.ids)}"}
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
```

### 模板 D：表单、批量任务、编辑后回传和逐行进度

保存为 `scripts/批量计算/main.py`。直接运行 `python main.py compute --factor 3 --ids 1 2` 使用示例数据。界面额外传 --stdin，让脚本接收用户编辑后的表格。使用者可改数量、勾选、计算、切到统计页，或恢复初始数据。不操作磁盘文件。

```python
import argparse
import json
import sys


def get_metadata():
    return {
        "title": "批量计算",
        "description": "按倍数计算所选记录，显示逐项结果和统计图。",
        "category": "示例",
        "dependencies": [],
        "kind": "interactive",
        "onOpen": "reset",
        "actions": {
            "reset": {"args": ["defaults"], "validate": False,
                      "output": {"rows": "replace:items", "factor": "factor",
                                 "plot": "bars", "text": "report"}},
            "calculate": {
                "progress": True,
                "args": ["compute", "--factor={field:factor}", "--ids", "{selected:items.id}",
                         "{flag:verbose}", "--stdin"],
                "stdin": "items",
                "output": {"changed": "upsert:items", "plot": "bars", "text": "report"}
            }
        },
        "ui": [{"type": "sidebar", "items": [
            {"label": "计算", "layout": {"columns": [2, 1]}, "items": [
                {"type": "number", "name": "factor", "label": "倍数", "defaultValue": 2,
                 "min": 1, "step": 1, "required": True},
                {"type": "switch", "name": "verbose", "label": "详细日志", "defaultValue": False},
                {"type": "toolbar", "items": [
                    {"type": "button", "action": "calculate", "label": "计算选中项",
                     "primary": True, "requiresSelection": "items"},
                    {"type": "button", "action": "reset", "label": "恢复数据",
                     "confirm": "恢复初始数量、倍数和计算结果？"}
                ]},
                {"type": "table", "name": "items", "label": "输入数据", "selection": "multiple",
                 "columns": [{"key": "id", "label": "编号"},
                             {"key": "amount", "label": "原数量", "editable": True, "editor": "number"},
                             {"key": "total", "label": "计算结果"}]},
                {"type": "output", "name": "report", "label": "本次结果", "wide": True}
            ]},
            {"label": "统计", "items": [
                {"type": "barChart", "name": "bars", "label": "各项计算结果", "wide": True}
            ]}
        ]}]
    }


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="逐条计算，标准输出为逐行 JSON")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("defaults", help="获取初始值")
    cmd = commands.add_parser("compute", help="更新所选行")
    cmd.add_argument("--ids", nargs="+", required=True, type=int)
    cmd.add_argument("--factor", type=int, default=2)
    cmd.add_argument("--verbose", action="store_true")
    cmd.add_argument("--stdin", action="store_true", help="从标准输入读取完整行数组")
    args = parser.parse_args()
    rows = [{"id": i, "amount": i * 5, "total": 0} for i in range(1, 4)]
    if args.command == "defaults":
        print(json.dumps({"rows": rows, "factor": 2, "plot": [], "text": "请选择记录"}, ensure_ascii=False))
        return
    if args.factor < 1:
        parser.error("倍数必须是正整数")
    if args.stdin:
        sys.stdin.reconfigure(encoding="utf-8")
        rows = json.load(sys.stdin)
    ids = set(args.ids)
    selected = [row for row in rows if row["id"] in ids]
    if len(selected) != len(ids):
        parser.error("请检查选中的记录编号")
    for i, row in enumerate(selected, 1):
        try:
            amount = float(row["amount"])
        except (ValueError, TypeError):
            parser.error(f"编号 {row['id']} 的数量必须是数字")
        row["total"] = amount * args.factor
        if args.verbose:
            print(f"已计算编号 {row['id']}", file=sys.stderr)
        print(f"{i / len(selected):.0%}", file=sys.stderr, flush=True)
        result = {"changed": [row], "text": f"完成 {i}/{len(selected)}"}
        if i == len(selected):
            result["plot"] = [{"label": str(r["id"]), "value": r["total"]} for r in rows]
        print(json.dumps(result, ensure_ascii=False, allow_nan=False), flush=True)


if __name__ == "__main__":
    main()
```

### 拆成多个文件时

将上例中独立的计算逻辑抽到同目录 calculation.py。主程序保留 get_metadata、参数解析与输出。以下两段是替换片段，按实际业务使用。

```python
# calculation.py
def multiply(amount, factor):
    return amount * factor
```

```python
# main.py 顶部
from calculation import multiply

# main() 内计算结果的位置
row["total"] = multiply(amount, args.factor)
```

### 模板 E：另存为确认后立即转换

将下面的完整脚本保存为 `scripts/文本转网页/main.py`。先选择 UTF-8 文本，再点“另存为网页”旁的“浏览”，在系统对话框中指定一个新文件名，例如 `结果.html`，点“保存”即转换。示例使用独占创建，目标已存在时会报错并保留原文件。独立调用示例为 `python main.py --source 输入.txt --dest 结果.html`。

```python
import argparse
from html import escape
from pathlib import Path


def get_metadata():
    return {
        "title": "文本转网页",
        "description": "选择文本后，指定新网页的保存位置并转换。",
        "kind": "interactive",
        "dependencies": [],
        "ui": [
            {"type": "file", "name": "source", "label": "输入文本", "required": True},
            {"type": "saveFile", "name": "dest", "label": "另存为网页",
             "fileTypes": ["网页 (*.html)"], "readOnly": True, "onChange": "convert"}
        ],
        "actions": {
            "convert": {"args": ["--source", "{field:source}", "--dest", "{field:dest}"]}
        }
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--dest", type=Path, required=True)
    args = parser.parse_args()
    text = args.source.read_text(encoding="utf-8-sig")
    with args.dest.open("x", encoding="utf-8") as output:
        output.write('<!doctype html><meta charset="utf-8"><pre>' + escape(text) + '</pre>')
    print("已生成", args.dest)
```

## 定位常见错误

| 现象 | 先检查什么 |
|---|---|
| 刷新后没有卡片 | scripts 下是否多套一层目录，main.py 能否解析，return 是否直接返回字面量字典，插件是否被隐藏。 |
| 标题、分类或路径没变 | 检查用户别名、分类和已保存默认值。修改元数据后刷新列表，关闭空闲页再打开，不清空用户配置。 |
| 创建控件失败、出现意外文本框 | 检查 type 拼写及大小写，排查重复 name、缺少 items、错误的 children、把 section 放在页面之外等情况。未知类型可能退化成普通输入。 |
| 没有运行按钮或点击无反应 | interactive 需声明自己的入口。核对 action 与 actions 键、表格是否勾选、条件是否满足、必填项是否有效、任务是否仍在执行。 |
| 提示未识别参数或等待输入 | 对照独立脚本 --help 与 args，核对下划线、布尔开关、数组、参数所在子命令。只有提供输入数据时读取 stdin。 |
| 表格没有结果 | 检查 output、单行 JSON、唯一主键、名称、数据类型。Python 单引号字典不是 JSON。不要给 replace 传含 rows 的整个对象。 |
| 选中 A 操作了 B | 行按钮取 row，批量按钮取 selected，操作依据稳定主键，不能用可见行号。 |
| 成功退出但无成果 | 检查脚本是否吞掉错误、返回码、实际结果文件和所选输出路径。进度到 100% 不证明业务完成。 |
| 命令行可用，GUI 找不到依赖或资源 | 比对绑定解释器、pip 包名、外部程序、数据路径和工作目录。不要改全局环境来掩盖路径错误。 |
| 页面被截断或参数错位 | 检查父容器、wide、列数、span、最小宽度和换行。区分 layout.columns 与 table.columns。 |
| 预览失败 | 检查路径、文件存在性、媒体类型、实际大小和解码支持。对比要两张图，裁剪只接收一张。 |

## 自检清单

交付前逐项检查。根据插件实际用到的功能判断适用性，未使用的控件不用强行加入或另作演示。前十项是基础检查，后续按实际能力继续核对。

### 基础规范

- [ ] `get_metadata()` 有 `return` 关键字
- [ ] `return` 的字典是纯字面量（无变量、无函数调用、无 f-string）
- [ ] 字典使用多行格式，不是一行
- [ ] 自动参数模式下，每个参数的 `name` 与 `argparse` 中的 `--参数名` 完全一致
- [ ] `boolean` 类型在 argparse 中使用 `action='store_true'`
- [ ] `choice` 类型有 `choices` 列表，对象形式的每项包含 `value` 和 `label`，纯字符串选项按值显示
- [ ] 文件保存到 `scripts/脚本文件夹名/main.py`
- [ ] 使用第三方依赖时确认缺包提示，文件头部采用 `try/except ImportError` 时保留必要错误并非零退出
- [ ] `main()` 开头包含 `sys.stdout.reconfigure(encoding='utf-8')`（Windows 编码兼容）
- [ ] `if __name__ == '__main__': main()` 存在于文件末尾

### 项目定位与独立运行

- [ ] 已确定实际插件目录和入口，文件结构与交付清单一致。已有脚本的业务与命令保留。
- [ ] 按钮、参数、结果均有中文名称，命令行帮助能让调用者独立确定真实参数。
- [ ] 在插件目录和其他工作目录运行时，资源、辅助模块和外部程序均可定位。
- [ ] 导入脚本不会自动运行任务，独立执行不依赖工具箱对象或当前窗口。
- [ ] 只有使用的 pip 包被声明，分发名、导入名、版本范围和额外依赖正确。
- [ ] 缺少依赖时能找到真实原因及运行环境配置入口。没有启动即重复安装、检查或无意义等待。
- [ ] 插件内没有个人绝对路径、真实凭据、用户配置或机器专属缓存。

### 界面、布局和输入

- [ ] 逐个控件核对 type、名称、标签、适用属性、默认值形状和实际返回值。所有分页及弹窗共享唯一名称。
- [ ] 省略布局时自动排列正常。自定义布局的列宽、间距、跨行跨列、伸缩及通栏符合任务。
- [ ] 首次打开、切回标签、关闭重开时，默认范围和应保留的状态符合约定。有限选项可直接选择，关键词搜索与单列筛选各有用途，清除条件后能看到预期记录。
- [ ] 在最小窗口、默认窗口、最大化及拖动缩放过程中检查实际界面。常用操作无需滚动外层页面即可使用，大窗口能看到更多结果。检查最长选项、表头、排序标记和行按钮，避免意外折叠、截断及整页横向滚动。
- [ ] 用空数据、少量数据和超出一屏的数据核对布局。滚到列表末尾后可直接操作，滚动不带走外部按钮。切换筛选、刷新、出现错误和恢复时，操作区不被遮挡，底部日志仍可见。
- [ ] 窄窗口、长文案、长路径、滚动区、折叠面板、弹窗、抽屉和分栏不遮挡操作。运行日志仍在底部。
- [ ] 分页和步骤切换后输入、选择、进度保留，当前页快捷键不会触发不可见操作。
- [ ] 同一插件打开多个标签时，各自的结果、日志和停止操作互不干扰。插件确实需要中间文件时，不让两个任务共用同一个固定文件。 关闭最早的标签页后，普通单击插件卡片应切回剩余标签中最早打开的那一页。
- [ ] 已覆盖必填、可选、空字符串、零、False、上下限、区间顺序和无效输入的实际情况。 对只读必填路径，分别核对留空、取消选择和选定路径后的提交结果。
- [ ] 选择控件的 label 与实际 value 对应，单选与多选形状正确。联动刷新后选中值有效。 级联选择验证部分路径失效。树选择验证更新候选后的分组展开、收起和叶子选择。
- [ ] 条件显隐、启用、只读、禁用及恢复行为正确。不会因隐藏值或关闭弹窗执行多余操作。
- [ ] saveFile 的交互符合需求。只选路径时不执行，自动转换时确认执行一次，取消、记住默认值和恢复默认值均不执行。检查输出文件的实际内容。
- [ ] 浏览、取消选择、保存默认路径、重新打开、拖放排序和移除行为符合所用文件控件。
- [ ] 使用文件列表时，打开插件后回到全部工具拖动卡片，再切回插件拖入外部文件，确认只进入目标列表，追加、去重、移除后重加和拖动排序结果正确。
- [ ] 多页面或多输入方式切换后，实际提交的参数和文件顺序符合当前操作，未使用的列表不会一并发送。隐藏页的媒体预览在显示时加载，切换回去后显示最新内容。
- [ ] 代码、富文本、重复行、树选择、键值和长文本的数据类型与脚本一致。

### 操作、参数和输出

- [ ] 单按钮或多按钮入口可用。每个按钮、菜单、行操作、快捷键、变更事件和首次加载都指向真实操作。
- [ ] 每个操作至少有一组可复现的输入、实际命令和预期结果。没有用动作别名代替真实子命令。
- [ ] 参数按数组传递。验证中文、空格、引号、前导减号、空数组、多选和未勾选状态中涉及的情况。
- [ ] 只传需要的字段。敏感数据不出现在命令、日志、默认值或演示素材中。
- [ ] stdin 读取条件、UTF-8、单字段与整表格式一致，独立运行不会无故等待输入。
- [ ] 逐行 JSON 可解析，每一条命中目标。结果、普通日志、错误和百分比各自呈现正确。
- [ ] 映射目标存在且支持写入，候选更新和选中值写入顺序正确。空结果清除过期数据。
- [ ] 自动打开、定时刷新和变更事件只执行需要的操作。没有意外循环、自动破坏性动作或重复执行。
- [ ] 需要用户确认的操作能取消，取消后未更改业务数据。未用 validate=False 跳过真正必需的检查。

### 表格、媒体和任务状态

- [ ] 行主键唯一且类型一致。排序、过滤、编辑、翻页后单行和批量操作仍指向正确记录。
- [ ] 未选、单选、多选、行内按钮、右键、双击、选区复制按实际使用路径检查。
- [ ] 表格支持筛选和选行时，先选中 A，再筛选到只显示 B 或无匹配。用测试数据核对实际传入的编号。操作 B 不应误处理 A，批量操作包含的记录应符合约定范围。
- [ ] 已验证涉及的全量替换、增改、移除、树展开和空行返回。编辑后的数据确实传入。
- [ ] 对可滚动的表格、列表和树形表格，在中间刷新，再滚到末尾连续刷新。对比可见行、行内偏移和横向位置。切到后台更新再切回，确认无空白或错位。核对缩短、清空、重新填入数据的结果。
- [ ] 分别搜索、按列筛选、组合筛选和清除条件，核对匹配数与选中数。树形表格选中子项后刷新、重排、移除，检查展开状态、选中编号和操作按钮是否一致。
- [ ] 列显示、持久化、筛选导出和 CSV、JSON 的实际内容正确。导出取消不会生成意外文件。
- [ ] 图表坐标、排序和数值正确。无数据、清空、替换时无残留。
- [ ] 图片、音视频、图库、对比、裁剪、波形和时间轴按实际使用的模式核对。裁剪百分比与像素区分，多轨片段起止合法。 播放中清空音视频，确认播放停止，再换入新文件验证能重新播放。
- [ ] 仅创建环境不会安装插件依赖。取消安装后保持未安装，成功后能直接运行，手动检测能读取实际版本。
- [ ] 无进度声明的普通任务不显示总进度条。有进度时检查数值、不同动作切换、独立控件和各行更新互不串值，滚动时停止按钮仍在日志栏。
- [ ] 日志能观察到真实进度和失败原因。运行时不能误触重复任务，停止入口可用。
- [ ] 中途停止后已完成部分和未完成部分状态准确。结束、失败或停止后可以再次操作。
- [ ] 服务或外部程序启动、停止和重启按实际类型检查，退出后无本次任务遗留进程。

### 交付证据

- [ ] 模板之外的成品已填入真实业务逻辑，成功路径检查实际输出，失败路径给出非零退出码。
- [ ] 对照同一组输入，核对独立脚本、工具箱 GUI 和 CLI 运行结果。没有运行条件时明确指出哪一项未测。
- [ ] 只对用户授权的样本执行操作。涉及覆盖、联网、发布、安装或真实数据变更的测试未擅自扩大范围。
- [ ] 交付说明包括插件位置、界面使用步骤、实际验证结果和已知限制。区分“已验证”“未验证”“不适用”，不把未执行项勾成通过。
