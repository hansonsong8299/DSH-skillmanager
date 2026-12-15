# DSH-skillmanager

DeepSeek Harness 的技能管理插件。输入框下方会多一个「Skill 管理器」按钮，点开就能按目录选择技能，可以给每个 skill 自定义名称和简介。

![Skill 管理器界面](docs/preview.png)

技能都读自 `~/.dsh/skills`。仓库里只有插件本身，不包含任何用户技能。

## 功能

- 浏览技能：通过建立文件夹的形式管理 skill，最多二级目录
- 安装技能：可以从本地文件夹或 zip 安装，安装技能的时候会写一个 skill 简介
- 管理技能：删除的技能会放进回收站。也可以打开技能所在文件夹、搜索所有目录里的技能，或者把技能打包成 zip
- 自动简介：安装或更新技能时读取 `SKILL.md`，生成一段简介和功能预览。鼠标停在技能上可以看到简介，点「功能预览」查看完整内容。
- 修改内容：技能标题、简介、功能预览和所属目录都能编辑。目录可以新建、改名、拖拽排序和删除。
- 删除目录：删除一个目录时，它的子目录会一起删除，里面的技能会移到「未分类」。
- 收藏功能：点星标把技能加入收藏夹，收藏夹置顶在最上面

## 目录结构

```
DSH-skillmanager/
├── index.js        插件后端：HTTP 路由、鉴权和日志
├── client.js       插件前端：工具条按钮、技能面板、编辑界面、预览和主题
├── lib/
│   ├── skills.js   技能扫描、安装、删除、分组、排序、收藏、摘要和打包
│   ├── zip.js      zip 读写
│   └── dialog.js   系统文件选择框
├── locale/
│   ├── zh.json     中文界面文字
│   └── en.json     英文界面文字
├── docs/
│   └── preview.png 界面截图
├── cordis.patch.yml  插件清单
├── icon.svg          插件图标
├── package.json      包信息
└── README.md
```

## 几个位置

- 技能目录：`~/.dsh/skills`
- 配置和目录数据：`~/.dsh/skills/.selector.json`
- 回收站：`~/.dsh/skills/.trash`
