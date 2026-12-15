# DSH-skillmanager · Skill 管理器

> Version v0.1.2 · A Visual Skill Manager plugin for DeepSeek Harness (DSH).

DSH 的输入框工具条上挂一个「Skill 管理器」芯片：点开是左侧一级目录（第一梯队 / 第二梯队 / Minimax H3 / 未分类 …），
再点一层就是该目录下的技能，回车即把 `/技能名 ` 插进输入框。所有技能扫描自本机的 `~/.dsh/skills`，工程本身不包含用户的本地技能。

## 功能 Features

- **两级目录浏览**：左侧一级目录树，一级目录右侧用括号数字显示二级子目录数量，例如 `potato 编程（2）`；点击目录或子目录后在右侧查看技能。
- **技能安装 / 管理**：支持安装文件夹或 zip（可顺手写简介）、删除到回收站、打开技能所在路径、跨目录搜索、把所有技能一键打包成 zip。
- **自动读取 SKILL.md**：每次安装 / 更新技能时自动解析 `SKILL.md`，生成简短摘要与「功能预览」并写入 `.selector.json`；鼠标悬停技能行或点击「功能预览」可查看完整介绍。
- **自定义编辑**：每个技能的名称标题、简介、功能预览、所属目录均可自定义编辑。
- **目录与技能排序**：拖拽调整目录顺序、在目录之间移动技能（未分类目录为兜底虚拟目录）。
- **删除目录**：编辑模式或目录管理页可删除一级 / 二级目录；删除父目录会连同子目录一起移除，其中的技能自动移到「未分类」。
- **收藏夹**：技能行左侧五角星按钮一键收藏；「收藏夹」始终置顶显示在所有一级目录最上方。
- **亮 / 暗皮肤**：面板工具栏中的日/月按钮可一键切换白天 / 夜间模式，选择会被记住。
- **多语言**：中文 / English 界面文案随系统语言切换。

## 目录结构 Directory structure

```
DSH-skillmanager/
├── index.js            Host 半：HTTP 路由、鉴权门、日志
├── client.js           Client 半：芯片、面板、编辑表单、预览浮层、拖拽与主题
├── lib/
│   ├── skills.js       领域层：扫描 / 安装 / 删除 / 分组 / 排序 / 收藏 / 摘要与预览生成 / 打包
│   ├── zip.js          纯 Node 的 zip 读写实现（zlib inflateRaw/deflateRaw）
│   ├── dialog.js       Windows 文件夹 / 文件选择框
│   └── pick.ps1        选择框 PowerShell 脚本
├── locale/
│   ├── zh.json         中文文案
│   └── en.json         英文文案
├── _test/
│   ├── zip.test.mjs    zip 读写与安全测试
│   ├── skills.test.mjs 领域层测试
│   ├── host.test.mjs   宿主路由测试
│   └── client.test.mjs 客户端渲染与交互测试（假 React）
├── docs/
│   └── preview.png     界面预览图
├── cordis.patch.yml    DSH 插件清单补丁
├── icon.svg            插件图标
├── package.json        包信息（name: dsh-skillmanager, version: 0.1.2）
└── README.md           本文件
```

## 简介 Summary (中 / EN)

**中文：** DSH-skillmanager 是为 DeepSeek Harness 打造的可视化技能管理器（v0.1.2）。它在输入框上方提供两级目录与技能列表，支持安装/删除/搜索/打包、目录级联删除、拖拽排序、收藏夹、亮暗皮肤，并能在每次安装技能时自动读取 `SKILL.md` 生成摘要与功能预览。所有技能数据位于用户本机的 `~/.dsh/skills`，本仓库只包含插件工程文件。v0.1.2 修复了包重命名后前端模块 ID 未同步导致的输入框工具条芯片不显示问题。

**English:** DSH-skillmanager (v0.1.2) is a visual skill manager plugin for DeepSeek Harness. It provides a two-level directory and skill browser from the composer toolbar, with install/delete/search/zip-export, cascading directory deletion, drag-and-drop sorting, favorites, light/dark themes, and automatic `SKILL.md` summaries and feature previews on every install. User skills live in `~/.dsh/skills` and are not included in this repository. v0.1.2 fixes the missing composer chip caused by the front-end module ID not matching the renamed package.

## 安装 / 使用 Install

将本目录作为本地 DSH 插件包链接或放入 DSH profile 的插件依赖中，并在 profile 的 `dsh.profile.bundles` 中启用 `dsh-skillmanager`。
当前版本插件标题显示为「Skill 管理器」，工具栏按钮与面板均支持拖拽、收藏、悬停预览与皮肤切换。

## 数据存储 Data

- 技能目录：`~/.dsh/skills/<技能目录>/SKILL.md`（可用 `DSH_HOME` 覆盖根目录）
- 配置与元数据：`~/.dsh/skills/.selector.json`（分组、目录树、简介、标题、功能预览、收藏、排序等；不存本地技能文件本身）
- 回收站：`~/.dsh/skills/.trash`（默认保留 30 天，可在配置中调整）

## 测试 Tests

```bash
cd DSH-skillmanager
node --test _test/zip.test.mjs _test/skills.test.mjs _test/host.test.mjs _test/client.test.mjs
```

`client.test.mjs` 通过假 React 渲染各界面并用假 `fetch` 检查交互逻辑；真实间距、字体与视觉样式需在 DSH 实际界面中确认。
