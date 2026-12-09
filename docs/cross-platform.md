# Windows & macOS 双平台同步开发规范

> **核心原则**：本项目同时支持 **Windows** 与 **macOS**。后续任何功能新增、界面调整、配置修改或依赖引入，都必须同步考虑两个平台，确保双端代码同时修改、同时可编译、行为一致或有优雅降级。

---

## 一、改动涉及以下位置时，必须双端同步修改

### 1. 窗口与打包配置（最容易漏改）
- [`src-tauri/tauri.conf.json`](../src-tauri/tauri.conf.json)（主配置 / Windows 生效）
- [`src-tauri/tauri.macos.conf.json`](../src-tauri/tauri.macos.conf.json)（macOS 覆盖配置）
- [`src-tauri/capabilities/default.json`](../src-tauri/capabilities/default.json)（窗口与核心权限）

**注意事项**：
- `tauri.macos.conf.json` 中的 `app.windows` 数组会**整体覆盖**主配置。因此只要调整了窗口尺寸（`width` / `height` / `minWidth` / `minHeight`）、标题或默认属性，**必须同时修改这两个 JSON 文件**。
- 保持窗口模式差异：Windows 使用 `decorations: false` + 前端右上角自绘控制按钮；macOS 使用 `decorations: true` + `titleBarStyle: "Overlay"` + `hiddenTitle: true`（原生左上角红绿灯）。
- 升级版本号时，同步修改 `src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 和 `ui/index.html` 中的默认展示版本号。

---

### 2. Rust 原生后端能力
- [`src-tauri/src/main.rs`](../src-tauri/src/main.rs)
- [`src-tauri/src/updates.rs`](../src-tauri/src/updates.rs)

涉及系统级调用时，必须同时实现或妥善处理 `#[cfg(windows)]` 与 `#[cfg(target_os = "macos")]`：

| 能力 | Windows 实现 | macOS 实现 |
| :--- | :--- | :--- |
| 本机应用搜索 (`search_apps`) | 扫描开始菜单 `.lnk` / `.url` | 扫描 `/Applications`、`/System/Applications`、`~/Applications` 下的 `.app` |
| 启动应用 (`launch_app`) | Win32 `ShellExecuteW` | `open <path>` |
| 打开网页 (`open_url`) | Win32 `ShellExecuteW` | `open <url>` |
| 粘贴到原窗口 (`paste_to_previous`) | `arboard` + Win32 切前台 + `Ctrl+V` | `arboard` + `app.hide()` + AppleScript `⌘V`（无辅助功能权限时降级提示手动 `⌘V`） |
| 窗口显示 / 隐藏 | `win.show()` / `win.hide()` | 呼出时加 `app.show()`；隐藏时加 `app.hide()`；监听 `RunEvent::Reopen` 响应点击 Dock 图标 |
| 版本更新 (`updates.rs`) | 下载 `toolbox.exe` + `SHA256SUMS.txt` 校验原地替换 | 保留版本检查，安装引导跳转 GitHub Release 下载 `.dmg` |

**条件编译规范**：
- 任何只在一个平台用到的 `use`、`const`、`static` 或辅助函数，必须加 `#[cfg(windows)]` 或 `#[cfg(target_os = "macos")]`，避免另一平台编译报错或产生警告。
- 若新增了仅单平台可实现的功能，另一平台必须返回明确的中文提示或降级方案，不要留空静默失效。

---

### 3. 前端外壳、快捷键与样式
- [`ui/index.html`](../ui/index.html)
- [`ui/core.js`](../ui/core.js)（平台识别 `IS_MAC` 与 `html[data-platform]`）
- [`ui/style.css`](../ui/style.css)
- [`ui/globalsearch.js`](../ui/globalsearch.js)
- [`ui/updates.js`](../ui/updates.js)
- [`ui/tools/settings.js`](../ui/tools/settings.js)

**注意事项**：
- **顶栏与侧边栏结构改动**：修改顶栏高度、侧边栏顶部间距或窗口控制区时，必须同时检查 Windows（显示 `#win-controls`）与 macOS（`html[data-platform="macos"]` 隐藏 `#win-controls`、顶部保留 `.mac-titlebar-drag` 避开原生红绿灯）两种布局，防止遮挡或错位。
- **快捷键监听与文案**：新增前端快捷键时同时兼容 `e.ctrlKey || e.metaKey`，界面提示按 `IS_MAC` 显示对应键位（如 `Ctrl K` / `⌘ K`、`Ctrl/Alt` / `⌃/⌥/⌘`）。
- **文件路径与剪贴板**：前端逻辑中不要假设路径分隔符一定是 `\`；涉及剪贴板尽量复用 `ui/core.js` 的 `copyText`。
- **更新交互**：改动更新提示或设置页更新按钮时，保持 Windows 自动安装与 macOS 跳转发布页两条路径均可用，并保持 `scripts/test_updates.js` 通过。

---

### 4. 应用图标
- [`scripts/make_icon.py`](../scripts/make_icon.py)
- `src-tauri/icons/`

更换图标时，替换 `src-tauri/icons/toolbox-generated.png` 后执行：
```bash
python scripts/make_icon.py
```
一次同步更新 `icon.ico`（Windows）、`icon.icns`（macOS）及 `32x32.png` / `128x128.png` / `128x128@2x.png` / `icon.png`。

---

## 二、新增一个工具时的双平台检查清单

- [ ] **纯前端工具**：确认样式同时适配浅色/深色主题、无固定 Windows 字体依赖、快捷键兼容 `Ctrl` 与 `⌘`。
- [ ] **涉及 Rust 命令**：已同时编写 Windows 与 macOS 分支（或提供明确的跨平台 crate 实现），且无单平台未使用的导入/变量警告。
- [ ] **涉及窗口/权限**：已同步更新 `tauri.conf.json`、`tauri.macos.conf.json` 和 `capabilities/default.json`。
- [ ] **涉及文档**：同步更新 `README.md` 中的工具列表与两平台差异说明（如有）。

---

## 三、提交与发版前的验证流程

### 1. 本地验证（Windows）
```bash
node scripts/test_tz.js
node scripts/test_jsoncore.js
node scripts/test_diff.js
node scripts/test_updates.js
node scripts/test_diff_ui.js
node scripts/test_http_folders.js
cargo test --manifest-path src-tauri/Cargo.toml
cargo build --release --manifest-path src-tauri/Cargo.toml
```

### 2. 双平台 CI 构建验证（GitHub Actions）
- 配置文件：[`.github/workflows/release.yml`](../.github/workflows/release.yml)
- 推送代码后，可在 GitHub Actions 页面手动触发 `Build & Release (Windows + macOS)` 验证双端都能顺利编译打包（`build-windows` 与 `build-macos` 全绿）。
- 正式发布时打标签推送（如 `git tag v0.4.3 && git push origin v0.4.3`），自动同时产出并上传：
  - Windows：`toolbox.exe` + `SHA256SUMS.txt`
  - macOS：`ToolBox_*_universal.dmg`（Apple Silicon + Intel 通用）
