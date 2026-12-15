# DSH 个性化 / 自定义壁纸插件

为 **DeepSeek Harness Web UI** 准备的外观插件：图片背景、界面配色、工作区、输入框、分区字体与文字投影。
所有改动都是「草稿 → 点应用」两段式，未点「应用」不会影响正在使用的界面。

一个可以直接安装的 Harness bundle：纯 JavaScript，无构建步骤，无第三方依赖。

![type](https://img.shields.io/badge/type-DSH%20bundle-4d6bfe) ![license](https://img.shields.io/badge/license-MIT-green)

---

## 功能

### 图片背景
- 本地图片（自动压缩后存进浏览器）或图片链接，默认是一张随深浅主题变化的渐变
- 不透明度、缩放、水平/垂直位置、模糊度，带实时预览
- 位置与缩放按「cover × 缩放」计算显式像素尺寸，两个轴都能真正移动
- 壁纸就是**窗口背景层**：外壳框架与内容列让位，面板浮在壁纸之上

### 界面颜色
- 纯色背景（壁纸背后的底色，关闭壁纸时即整个窗口背景）+ 背景不透明度
- 对话区域字体：英文/中文字体分别选择、文字颜色、文字投影（颜色可自定义）

### 输入框
- 输入框背景 / 不透明度 / 文字颜色
- 发送按钮颜色与图标颜色（仅作用于输入区）
- 亚克力：半透明时模糊背后的对话内容，输入框文字保持清晰（可开关）

### 工作区
- 左侧 / 右侧（镜像整个框架，注意右侧模式下拖拽手柄会隐藏）
- 颜色与不透明度独立设置；「新对话」按钮单独配色
- 亚克力：模糊工作区背后的壁纸（可开关）
- 工作区字体（中/英 + 文字颜色）

### 设置窗口 & 顶部菜单栏
- 面板颜色 / 面板不透明度 / 强调色
- 菜单与弹窗字体（中/英 + 文字颜色）
- 顶部菜单栏独立配色，不再跟随工作区；Windows 标题栏的最小化/关闭按钮同步跟随

---

## 安装

需要 DeepSeek Harness（桌面版或带 Web UI 的版本）。以下四种方式任选其一，**都要重启一次应用**才生效，安装后设置页出现在 **设置 → 个性化**。

### 1. 从 GitHub 安装（推荐）

```bash
dsh plugin --profile <profile> add github:shirasuazusa24-cyber/DeepSeek-Harness-Simple-Personalization
# 或完整地址： dsh plugin --profile <profile> add https://github.com/shirasuazusa24-cyber/DeepSeek-Harness-Simple-Personalization
```

### 2. 从 npm 安装（发布之后）

```bash
dsh plugin --profile <profile> add <包名>
```

发布前请把 `package.json` 的 `name` 改成你拥有的名字（`@local/` 前缀只用于本地，npm 不收）。

### 3. 从 `.tgz` 安装（不需要仓库、不需要 registry）

把 `npm pack` 生成的 `local-dsh-wallpaper-1.1.0.tgz` 发给对方，然后：

```bash
dsh plugin --profile <profile> add <绝对路径>/local-dsh-wallpaper-1.1.0.tgz
```

也可以放到任意 HTTP 地址上，`add https://…/local-dsh-wallpaper-1.1.0.tgz` 同样可行。

**本仓库已发布 v1.1.0**，可直接用 Release 里的文件：

```bash
dsh plugin --profile <profile> add https://github.com/shirasuazusa24-cyber/DeepSeek-Harness-Simple-Personalization/releases/download/v1.1.0/local-dsh-wallpaper-1.1.0.tgz
```

### 4. 从本地目录安装 （开发 / 自用）

```bash
dsh plugin --profile <profile> add link:<本仓库绝对路径>
```

### 图形界面

以上任何一种 spec 都可以在 **设置 → 插件 → 安装** 的输入框里直接粘贴：`github:owner/repo`、包名、`.tgz` 绝对路径或 URL、目录绝对路径都认。

> 提示：GitHub 直连慢的话，安装对话框里有「使用镜像」的备选路径。

### 5. 一键脚本（Windows）

把 `install-dsh-wallpaper.cmd`、`install-dsh-wallpaper.ps1` 和 `.tgz` 放在**同一个目录**，双击 `.cmd` 即可：

- 自动找到 DeepSeek Harness 安装目录里的 CLI（`resources\runtime\cli\bin\dsh.cmd`）
- 自动选 profile（优先 `%DSH_PROFILE%`，否则 `desktop`）
- 执行 `dsh plugin --profile <profile> add <tgz>`，装完提示重启
- `-DryRun` 只打印将执行的命令，不做任何修改；`-Restart` 装完自动重启应用
- 安装前最好**完全退出** Harness（node_modules 被占用时 pnpm 会失败，脚本会提示）

```text
install-dsh-wallpaper.cmd              # 双击
install-dsh-wallpaper.cmd -DryRun      # 预览
install-dsh-wallpaper.cmd -Restart     # 装完自动重启
```

卸载：`dsh plugin --profile <profile> remove @local/dsh-wallpaper`。

## 开发

- 没有构建步骤：`client.js` 就是浏览器直接加载的模块
- 修改后重启应用（或刷新窗口）生效；安装是 linked 方式，不会复制文件
- 语法自检：`node --check client.js`

## 实现概要

| 关注点 | 做法 |
| --- | --- |
| 壁纸 | `html` 铺底色，`body::before` 放图片，`body::after` 是纯色纱罩 |
| 面板透明度 | `ctx.theme.overrideTokens()` 覆盖 `--dsw-alias-bg-*` / `--dsw-specific-sidebar-fill` |
| 分区字体 | `font-family` 作用域化到 `.centerCol` / `.sidebarCol` / 弹窗 |
| 输入框 | 仅覆盖 `[data-composer-seat]` 子树的 `--dsw-specific-input-major` 与 `--dsw-alias-button-info-fill` |
| 亚克力 | `backdrop-filter: blur(20px) saturate(140%)` |
| 导航图标 | 注册 `settings.section.icon` 槽位（id 与设置分区相同），使用 `currentColor` 线性 SVG |

## 兼容性

- 依赖客户端服务 `slots` / `theme` / `locale`（声明在 `inject` 中）。
  早期版本漏了后两个服务，会在启动时序上导致令牌层失效（壁纸被不透明层盖住）以及界面固定英文——这两个问题已在当前版本修复。
- 适配 **DSH 0.3.0-rc.2**（Windows 桌面版），`engines.dsh` 声明为 `^0.3.0-rc.2`。
- 输入框、菜单等优先使用稳定的 `data-*` 属性（`data-composer-seat`、`data-composer-card`、`data-trigger-menu`、`data-windows-titlebar`）；
  布局列（`_frame`、`_sidebarCol`、`_centerCol`、`_rightbarCol`、`_handle`）和新的侧栏/输入区类名后缀仍是宿主实现细节，升级后若个别区域失效，改 `client.js` 里对应的选择器即可。

## 存储

设置保存在浏览器 `localStorage`，键 `dsh-wallpaper.settings.v3`。点「应用」后约 350ms 持久化；「恢复默认」有二次确认。

## 许可

[MIT](./LICENSE)
