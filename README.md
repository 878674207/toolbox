# ToolBox · 桌面小工具箱

基于 Tauri 2 的跨平台桌面工具箱（支持 **Windows** 与 **macOS**），侧边栏导航，可持续添加新工具。内置工具：

| 工具 | 功能 |
|------|------|
| 大小写转换 | 全大写 / 全小写 / 首字母大写 / 句首大写，以及 camelCase、PascalCase、snake_case、kebab-case、CONSTANT_CASE 互转，实时转换 + 一键复制 |
| 时间戳转换 | 当前秒/毫秒时间戳实时显示；时间戳 → 各时区日期时间（自动识别秒、毫秒、微秒、纳秒，可添加多个时区对比，含夏令时）；日期时间 → 时间戳（可指定按哪个时区解释输入的时间字符串），支持自由格式如 `2026-09-24 09:00`、`2026/9/4 9:5` |
| JSON 格式化 | 宽松解析（支持 `//` 与块注释、尾随逗号），树形视图可折叠、数组/对象显示元素个数徽标，悬停任意节点可 ✂ 从结果中移除（不影响输入的原始 JSON），「还原」撤销全部裁剪；格式化 / 压缩一行 / 去注释三种输出，解析失败提示行列位置 |
| 便签 | 快速文本片段：录入名称 + 内容（如 `aa` → `Aa123456789`），在任意应用中唤起工具箱输入名称回车，内容会**直接粘贴到之前的输入位置**（写剪贴板 → 隐藏工具箱 → 切回原窗口 → 模拟 Ctrl+V），支持增删改，数据仅存本机 |
| 接口请求 | 发送 HTTP 请求，支持参数和请求头逐行编辑、多种请求体、常用认证，以及在多级目录中保存和管理接口 |
| 随机字符串 | 生成由英文字母和数字组成的随机字符串，默认 16 位，可指定 1～4096 位并一键复制 |
| 文本对比 | 左右直接编辑或打开本地 UTF-8 文本文件，自动标记行和字符差异，支持差异筛选和跳转 |
| 百度翻译 | 在工具箱内使用百度翻译网页，支持文本翻译，需连接网络 |
| 全局搜索（顶栏） | uTools 式统一入口：输入数学表达式（如 `128*24+56`）→ 显示结果并复制；输入便签名 → 粘贴到之前的窗口；纯数字 → 时间戳转换并自动填入；JSON 文本 → 格式化并自动填入；工具名 → 打开工具；其他文字 → 搜索并启动本机应用（开始菜单索引），无匹配时兜底网页搜索（百度/Bing）。↑↓ 选择、回车执行、Esc 关闭；Ctrl+K 聚焦搜索框，快捷键唤起窗口时自动聚焦 |

时区逻辑（IANA 时区格式化、UTC 偏移、墙上时间 → 时间戳、夏令时边界处理）在 `ui/tools/tz.js`，JSON 解析（注释剥离、尾随逗号、宽松解析、结构统计）在 `ui/tools/jsoncore.js`，均可独立测试：

```bash
node scripts/test_tz.js        # 33 项断言
node scripts/test_jsoncore.js  # 21 项断言
```

深链：`index.html#timestamp` 直达时间戳工具；`index.html#timestamp@Asia/Tokyo,America/New_York` 可预置时区对比列表。

深浅色主题：侧边栏底部按钮切换；默认跟随系统（Windows 深浅色设置），手动切换后记忆在 localStorage（清除该存储可恢复跟随系统）。

版本提示：程序会定期检查 GitHub 的最新正式 Release，发现新版本时在侧边栏显示提示，点击后打开发布页面；检查失败不会影响使用，也不会自动下载或替换程序。

## 直接使用

### Windows
构建产物是免安装绿色版单文件：

```
src-tauri/target/release/toolbox.exe
```

双击即可运行（首次启动 Windows Defender SmartScreen 若提示，点「仍要运行」即可，因为是未签名的本地构建）。

### macOS（Apple Silicon / Intel 通用）
在 GitHub Releases 下载 `.dmg` 安装包（或在 macOS 上执行 `cd src-tauri && npx @tauri-apps/cli@^2 build --target universal-apple-darwin` 本地构建），将 `ToolBox.app` 拖入「应用程序」文件夹即可使用。

- **首次打开提示未签名**：由于未购买 Apple 开发者证书公证，首次打开若提示“已损坏”或“无法验证开发者”，在终端执行一次：
  ```bash
  xattr -cr /Applications/ToolBox.app
  ```
- **便签自动粘贴到原窗口**：需在「系统设置 → 隐私与安全性 → 辅助功能」中允许 ToolBox；未授权时会自动降级为写入剪贴板，直接按 `⌘V` 粘贴。
- **快捷键**：全局搜索支持 `⌘K`，唤起/隐藏窗口默认 `⌃Q`（可在「设置」中自定义为 `⌘ / ⌥ / ⌃ / ⇧` 组合键）。

### 双平台自动打包（GitHub Actions）
仓库已内置 [`.github/workflows/release.yml`](.github/workflows/release.yml)：推送 `v*.*.*` 标签会自动同时构建 Windows 单文件 `toolbox.exe`（含 `SHA256SUMS.txt`）与 macOS 通用 `.dmg` 并上传到 GitHub Release，也可在 Actions 页面手动触发构建下载产物。

> 后续改动或新增功能时的 Windows / macOS 双平台同步开发与检查清单见：[docs/cross-platform.md](docs/cross-platform.md)。

**托盘常驻**：点窗口 × 只是隐藏到系统托盘（不退出），托盘图标左键点击可唤起窗口，右键菜单可「显示主窗口 / 退出」；全局快捷键（默认 **Ctrl+Q**，可在应用内「设置」中录制修改）随时唤起 / 隐藏窗口；重复双击 exe 不会开第二个实例，而是把已有窗口唤到前台；开机自启时**静默启动**（不弹窗，直接藏在托盘）。真正退出请用托盘右键菜单的「退出」。

**设置页**（侧边栏底部 ⚙ 设置，不占用工具列表）：

| 设置项 | 说明 |
|--------|------|
| 全局快捷键 | 点「修改」后按下想要的组合键即可（需包含 Ctrl / Alt / Shift 之一），立即生效，冲突时提示 |
| 侧边栏工具 | 拖动或使用上下按钮调整工具顺序，按需显示或隐藏；隐藏的工具仍可通过顶部搜索使用，设置保存在本机 |
| 开机自动启动 | 写入系统注册表 Run 项 |
| 窗口置顶 | 始终保持在其他窗口之上 |
| 点 × 隐藏到托盘 | 关闭后可取消，使点 × 直接退出应用 |
| 版本更新 | 检查最新正式版本后可一键下载、SHA-256 校验、替换并自动重启；通过发布页检查，避免匿名 API 额度限制，失败时显示原因并可打开发布页 |

快捷键与窗口行为保存在 localStorage（WebView2 用户数据目录），开机自启保存在系统注册表。

## 请作者喝咖啡 ☕

如果这个工具箱对你有帮助，欢迎请作者喝杯咖啡，是持续更新的动力～

<p align="center">
  <img src="docs/donate-wechat.jpg" width="240" alt="微信收款码" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="docs/donate-alipay.jpg" width="240" alt="支付宝收款码" />
</p>
<p align="center">
  <sub>微信支付（左） · 支付宝（右），金额不限，心意最浓 🙌</sub>
</p>

## 开发

环境要求：较新的稳定版 Rust（MSVC 工具链；已用 1.97 验证）、WebView2 Runtime（Win10/11 自带）。前端为零 npm 依赖的纯静态页面，无需 Node。

```bash
cd src-tauri
cargo build --release   # 构建，产物在 target/release/toolbox.exe
cargo run               # 调试运行（带控制台，便于看报错）
```

## 如何新增一个工具

1. 在 `ui/tools/` 下新建 `mytool.js`，内容形如：

```js
(function () {
  registerTool({
    id: 'my-tool',          // 唯一 id
    name: '我的工具',        // 侧边栏显示名
    icon: '🔧',              // 侧边栏图标（字符）
    mount(panel) {           // panel 是该工具的容器 <section>，首次点击时调用一次
      panel.innerHTML = '<h2>你好</h2>';
    },
  });
})();
```

2. 在 `ui/index.html` 中、`app.js` 之前引入：`<script src="tools/mytool.js"></script>`

完成。侧边栏与面板切换由框架自动处理。可复用的公共能力在 `ui/app.js`：`copyText(text, btn)`（带“已复制”反馈）和 `copyButton(getText)`。

## 项目结构

```
toolbox/
├── ui/                    # 前端（构建时整体嵌入 exe）
│   ├── index.html
│   ├── style.css          # 深色主题
│   ├── app.js             # 框架：侧边栏、hash 深链路由
│   ├── core.js            # 框架：工具注册表、复制工具函数
│   └── tools/
│       ├── case.js        # 大小写转换
│       ├── tz.js          # 时区纯函数（可独立单测）
│       ├── timestamp.js   # 时间戳转换
│       ├── jsoncore.js    # JSON 宽松解析纯函数（可独立单测）
│       └── json.js        # JSON 格式化（树形视图 + 格式化/压缩/去注释）
├── src-tauri/
│   ├── src/main.rs        # Tauri 入口（无自定义命令，逻辑全在前端）
│   ├── tauri.conf.json    # 窗口与打包配置
│   └── icons/icon.ico
└── scripts/
    ├── make_icon.py       # 从生成的 PNG 制作多尺寸 Windows 图标（需要 Pillow）
    ├── test_tz.js         # 时区逻辑单元测试（node 运行）
    ├── cdp_shot.js        # CDP 自动化验证：真实点击/输入 + 断言 + 截图
    └── shot.ps1           # 运行截图辅助脚本
```

UI 自动化验证方式（cdp_shot.js）：以调试端口启动应用后运行，脚本会真实输入时间戳、点开下拉、断言数值并截图：

```bash
export WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9222"
src-tauri/target/release/toolbox.exe &   # Windows 下正常启动即可，环境变量会被 WebView2 读取
node scripts/cdp_shot.js                 # 14 项断言 + 2 张截图
```
