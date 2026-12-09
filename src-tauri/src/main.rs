// Prevents an additional console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(windows)]
use std::sync::atomic::AtomicIsize;
use tauri::{
    Emitter, Manager,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
use tauri_plugin_global_shortcut::ShortcutState;

mod updates;

static CLOSE_TO_TRAY: AtomicBool = AtomicBool::new(true);
#[cfg(windows)]
static PREV_WINDOW: AtomicIsize = AtomicIsize::new(0);

#[tauri::command]
fn get_app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[tauri::command]
fn get_platform() -> &'static str {
    std::env::consts::OS
}

#[tauri::command]
async fn check_latest_release() -> Result<String, String> {
    updates::latest_version().await
}

#[tauri::command]
async fn install_latest_release(app: tauri::AppHandle) -> Result<String, String> {
    #[cfg(not(windows))]
    {
        let _ = app;
        return Err("macOS 暂不支持应用内自动替换，请前往发布页下载最新安装包".into());
    }
    #[cfg(windows)]
    {
        let version = updates::latest_version().await?;
        if !updates::is_newer(&version, env!("CARGO_PKG_VERSION")) {
            return Err("当前已经是最新版本".into());
        }
        let downloaded = updates::download_release(&version).await?;
        let target = std::env::current_exe()
            .map_err(|error| format!("无法确定工具箱安装位置：{error}"))?;
        if let Err(error) = updates::launch_update_helper(&downloaded, &target) {
            let _ = std::fs::remove_file(&downloaded);
            return Err(error);
        }
        let app_handle = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(1200));
            app_handle.exit(0);
        });
        Ok(version)
    }
}

#[derive(serde::Deserialize)]
struct HttpRequest {
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    #[serde(default)]
    body: String,
    #[serde(default)]
    body_type: String,
    #[serde(default)]
    body_base64: String,
    #[serde(default)]
    form: Vec<HttpFormField>,
}

#[derive(serde::Deserialize)]
struct HttpFormField {
    name: String,
    value: String,
    #[serde(default)]
    file_name: Option<String>,
    #[serde(default)]
    file_base64: Option<String>,
}

#[derive(serde::Serialize)]
struct HttpResponse {
    status: u16,
    elapsed_ms: u128,
    url: String,
    headers: Vec<(String, String)>,
    body: String,
    truncated: bool,
    non_utf8: bool,
}

/* 原生 HTTP 请求避免 WebView 跨域限制，限制响应大小并设置超时。 */
#[tauri::command]
async fn send_http_request(request: HttpRequest) -> Result<HttpResponse, String> {
    const MAX_RESPONSE_BYTES: usize = 2 * 1024 * 1024;
    let url = reqwest::Url::parse(&request.url).map_err(|e| format!("网址无效：{e}"))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("仅支持 HTTP 和 HTTPS 地址".into());
    }
    let method = match request.method.as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        "PUT" => reqwest::Method::PUT,
        "PATCH" => reqwest::Method::PATCH,
        "DELETE" => reqwest::Method::DELETE,
        "HEAD" => reqwest::Method::HEAD,
        "OPTIONS" => reqwest::Method::OPTIONS,
        _ => return Err("不支持该请求方法".into()),
    };
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("无法创建请求：{e}"))?;
    let mut builder = client.request(method, url);
    for (name, value) in request.headers {
        let name = reqwest::header::HeaderName::from_bytes(name.as_bytes())
            .map_err(|e| format!("请求头名称无效：{e}"))?;
        let value = reqwest::header::HeaderValue::from_str(&value)
            .map_err(|e| format!("请求头的值无效：{e}"))?;
        builder = builder.header(name, value);
    }
    if request.body_type == "form-data" {
        let mut form = reqwest::multipart::Form::new();
        for field in request.form {
            if let (Some(file_name), Some(encoded)) = (field.file_name, field.file_base64) {
                use base64::Engine;
                let bytes = base64::engine::general_purpose::STANDARD
                    .decode(encoded)
                    .map_err(|e| format!("表单文件编码无效：{e}"))?;
                form = form.part(
                    field.name,
                    reqwest::multipart::Part::bytes(bytes).file_name(file_name),
                );
            } else {
                form = form.text(field.name, field.value);
            }
        }
        builder = builder.multipart(form);
    } else if request.body_type == "binary" {
        use base64::Engine;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(request.body_base64)
            .map_err(|e| format!("二进制文件编码无效：{e}"))?;
        builder = builder.body(bytes);
    } else if !request.body.is_empty() {
        builder = builder.body(request.body);
    }
    let start = std::time::Instant::now();
    let mut response = builder.send().await.map_err(|e| format!("请求失败：{e}"))?;
    let status = response.status().as_u16();
    let url = response.url().to_string();
    let headers = response.headers().iter().map(|(name, value)| {
        (name.to_string(), value.to_str().unwrap_or("<非文本内容>").to_string())
    }).collect();
    let mut bytes = Vec::new();
    let mut truncated = false;
    while let Some(chunk) = response.chunk().await.map_err(|e| format!("读取响应失败：{e}"))? {
        let remaining = MAX_RESPONSE_BYTES - bytes.len();
        if chunk.len() > remaining {
            bytes.extend_from_slice(&chunk[..remaining]);
            truncated = true;
            break;
        }
        bytes.extend_from_slice(&chunk);
    }
    let non_utf8 = std::str::from_utf8(&bytes).is_err();
    Ok(HttpResponse {
        status,
        elapsed_ms: start.elapsed().as_millis(),
        url,
        headers,
        body: String::from_utf8_lossy(&bytes).into_owned(),
        truncated,
        non_utf8,
    })
}

#[cfg(test)]
mod http_request_tests {
    use super::{send_http_request, HttpRequest};
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;

    fn run_fixture(method: &str, response_status: &str, response_body: Vec<u8>) -> (super::HttpResponse, String, String, String) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/test?q=1", listener.local_addr().unwrap());
        let status = response_status.to_owned();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut first = String::new();
            reader.read_line(&mut first).unwrap();
            let mut headers = String::new();
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if line == "\r\n" || line.is_empty() { break; }
                headers.push_str(&line);
            }
            let length = headers.lines().find_map(|line| {
                let (key, value) = line.split_once(':')?;
                if key.eq_ignore_ascii_case("content-length") { value.trim().parse::<usize>().ok() } else { None }
            }).unwrap_or(0);
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            write!(stream, "HTTP/1.1 {status}\r\nContent-Length: {}\r\nX-Test-Response: yes\r\nConnection: close\r\n\r\n", response_body.len()).unwrap();
            let _ = stream.write_all(&response_body);
            (first, headers, String::from_utf8(body).unwrap())
        });
        let request = HttpRequest {
            method: method.into(), url, headers: vec![("X-Test".into(), "hello: world".into())],
            body: if method == "POST" { "{\"a\":1}".into() } else { String::new() },
            body_type: "json".into(), body_base64: String::new(), form: vec![],
        };
        let result = tauri::async_runtime::block_on(send_http_request(request)).unwrap();
        let (first, headers, body) = server.join().unwrap();
        (result, first, headers, body)
    }

    #[test]
    fn request_response_and_limits() {
        let (get, first, _, _) = run_fixture("GET", "200 OK", b"hello".to_vec());
        assert!(first.starts_with("GET /test?q=1 "));
        assert_eq!(get.status, 200);
        assert_eq!(get.body, "hello");
        assert!(get.headers.iter().any(|(k, v)| k == "x-test-response" && v == "yes"));

        let (post, first, headers, body) = run_fixture("POST", "201 Created", b"created".to_vec());
        assert!(first.starts_with("POST "));
        assert!(headers.to_lowercase().contains("x-test: hello: world"));
        assert_eq!(body, "{\"a\":1}");
        assert_eq!(post.status, 201);
        let (missing, _, _, _) = run_fixture("GET", "404 Not Found", b"missing".to_vec());
        assert_eq!(missing.status, 404);
        assert_eq!(missing.body, "missing");

        let (large, _, _, _) = run_fixture("GET", "200 OK", vec![b'x'; 2 * 1024 * 1024 + 1]);
        assert_eq!(large.body.len(), 2 * 1024 * 1024);
        assert!(large.truncated);
        let invalid = HttpRequest {
            method: "GET".into(), url: "ftp://example.com".into(), headers: vec![],
            body: String::new(), body_type: "none".into(), body_base64: String::new(), form: vec![],
        };
        assert!(tauri::async_runtime::block_on(send_http_request(invalid)).err().unwrap().contains("HTTP 和 HTTPS"));
    }
}

/* ---- Win32 FFI：前台窗口记录 / 切换、模拟按键、ShellExecute ---- */
#[cfg(windows)]
mod win32 {
    use std::os::windows::ffi::OsStrExt;

    pub fn to_wide(s: &str) -> Vec<u16> {
        std::ffi::OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    #[link(name = "user32")]
    extern "system" {
        pub fn GetForegroundWindow() -> isize;
        pub fn SetForegroundWindow(h: isize) -> i32;
        pub fn IsWindow(h: isize) -> i32;
        pub fn GetWindowThreadProcessId(h: isize, pid: *mut u32) -> u32;
        pub fn AttachThreadInput(id1: u32, id2: u32, attach: i32) -> i32;
        pub fn keybd_event(bvk: u8, bscan: u8, dwflags: u32, dwextrainfo: usize);
    }
    #[link(name = "kernel32")]
    extern "system" {
        pub fn GetCurrentThreadId() -> u32;
    }
    #[link(name = "shell32")]
    extern "system" {
        pub fn ShellExecuteW(
            hwnd: isize,
            verb: *const u16,
            file: *const u16,
            params: *const u16,
            dir: *const u16,
            show: i32,
        ) -> isize;
    }

    pub const VK_CONTROL: u8 = 0x11;
    pub const VK_V: u8 = 0x56;
    pub const KEYEVENTF_KEYUP: u32 = 0x0002;
}

fn show_main(app: &tauri::AppHandle) {
    // 记录唤起前的前台窗口（用户正在操作的应用），供「粘贴到之前的窗口」使用
    #[cfg(windows)]
    {
        let fg = unsafe { win32::GetForegroundWindow() };
        PREV_WINDOW.store(fg, Ordering::Relaxed);
    }
    #[cfg(target_os = "macos")]
    {
        let _ = app.show();
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        // 唤起时通知前端聚焦全局搜索框
        let _ = win.emit("focus-search", ());
    }
}

/* ---- 全局搜索：本机应用索引（Windows 开始菜单 / macOS Applications） ---- */

#[derive(serde::Serialize, Clone)]
struct AppEntry {
    name: String,
    path: String,
}

#[cfg(windows)]
fn collect_apps(dir: &std::path::Path, out: &mut Vec<AppEntry>, depth: u32) {
    if depth > 4 {
        return;
    }
    let rd = match std::fs::read_dir(dir) {
        Ok(r) => r,
        Err(_) => return,
    };
    for entry in rd.flatten() {
        let p = entry.path();
        if p.is_dir() {
            collect_apps(&p, out, depth + 1);
        } else if let Some(ext) = p.extension().and_then(|e| e.to_str()) {
            let lext = ext.to_ascii_lowercase();
            if lext == "lnk" || lext == "url" {
                let name = p
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_default();
                if !name.is_empty() {
                    out.push(AppEntry {
                        name,
                        path: p.to_string_lossy().to_string(),
                    });
                }
            }
        }
    }
}

#[cfg(target_os = "macos")]
fn collect_mac_apps(dir: &std::path::Path, out: &mut Vec<AppEntry>, depth: u32) {
    if depth > 2 {
        return;
    }
    let rd = match std::fs::read_dir(dir) {
        Ok(r) => r,
        Err(_) => return,
    };
    for entry in rd.flatten() {
        let p = entry.path();
        let is_app = p
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("app"));
        if is_app {
            let name = p
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            if !name.is_empty() {
                out.push(AppEntry {
                    name,
                    path: p.to_string_lossy().to_string(),
                });
            }
        } else if p.is_dir() {
            collect_mac_apps(&p, out, depth + 1);
        }
    }
}

#[tauri::command]
fn search_apps(query: String) -> Vec<AppEntry> {
    static CACHE: std::sync::Mutex<Option<Vec<AppEntry>>> = std::sync::Mutex::new(None);
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return vec![];
    }
    let mut cache = CACHE.lock().unwrap();
    if cache.is_none() {
        let mut all = Vec::new();
        #[cfg(windows)]
        {
            let prog_data = std::env::var("ProgramData").unwrap_or_else(|_| "C:\\ProgramData".into());
            collect_apps(
                std::path::Path::new(&prog_data)
                    .join("Microsoft/Windows/Start Menu/Programs")
                    .as_path(),
                &mut all,
                0,
            );
            let app_data = std::env::var("APPDATA").unwrap_or_default();
            if !app_data.is_empty() {
                collect_apps(
                    std::path::Path::new(&app_data)
                        .join("Microsoft/Windows/Start Menu/Programs")
                        .as_path(),
                    &mut all,
                    0,
                );
            }
        }
        #[cfg(target_os = "macos")]
        {
            collect_mac_apps(std::path::Path::new("/Applications"), &mut all, 0);
            collect_mac_apps(std::path::Path::new("/System/Applications"), &mut all, 0);
            if let Ok(home) = std::env::var("HOME") {
                if !home.is_empty() {
                    collect_mac_apps(
                        std::path::Path::new(&home).join("Applications").as_path(),
                        &mut all,
                        0,
                    );
                }
            }
            // 按名称去重（避免系统与应用目录重复条目）
            let mut seen = std::collections::HashSet::new();
            all.retain(|entry| seen.insert(entry.name.to_lowercase()));
        }
        *cache = Some(all);
    }
    let mut matched: Vec<AppEntry> = cache
        .as_ref()
        .unwrap()
        .iter()
        .filter(|a| a.name.to_lowercase().contains(&q))
        .take(8)
        .cloned()
        .collect();
    matched.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    matched
}

#[tauri::command]
fn launch_app(path: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        // ShellExecuteW 是系统「打开」的正统方式，能正确处理 .lnk / .url
        let file = win32::to_wide(&path);
        let verb = win32::to_wide("open");
        let r = unsafe {
            win32::ShellExecuteW(
                0,
                verb.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                5, // SW_SHOW
            )
        };
        if r <= 32 {
            return Err(format!("ShellExecuteW failed with code {r}"));
        }
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        let status = std::process::Command::new("open")
            .arg(&path)
            .status()
            .map_err(|e| format!("无法启动应用：{e}"))?;
        if !status.success() {
            return Err(format!("open 退出码异常：{status}"));
        }
        Ok(())
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        let _ = path;
        Err("当前系统暂不支持启动本机应用".into())
    }
}

/* 用系统默认浏览器打开网址（仅允许 http/https） */
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("only http(s) urls are allowed".into());
    }
    #[cfg(windows)]
    {
        let file = win32::to_wide(&url);
        let verb = win32::to_wide("open");
        let r = unsafe {
            win32::ShellExecuteW(
                0,
                verb.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                5,
            )
        };
        if r <= 32 {
            return Err(format!("ShellExecuteW failed with code {r}"));
        }
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        let status = std::process::Command::new("open")
            .arg(&url)
            .status()
            .map_err(|e| format!("无法打开浏览器：{e}"))?;
        if !status.success() {
            return Err(format!("open 退出码异常：{status}"));
        }
        Ok(())
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        let status = std::process::Command::new("xdg-open")
            .arg(&url)
            .status()
            .map_err(|e| format!("无法打开浏览器：{e}"))?;
        if !status.success() {
            return Err(format!("xdg-open 退出码异常：{status}"));
        }
        Ok(())
    }
}

/* 把内容粘贴到唤起工具箱之前的窗口：写剪贴板 → 隐藏自己 → 切回原窗口 → 模拟粘贴。 */
#[tauri::command]
fn paste_to_previous(app: tauri::AppHandle, text: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
        cb.set_text(text).map_err(|e| e.to_string())?;

        let prev = PREV_WINDOW.load(Ordering::Relaxed);
        let valid = prev != 0 && unsafe { win32::IsWindow(prev) } != 0;
        if !valid {
            return Err("没有记录到之前的窗口".into());
        }

        if let Some(win) = app.get_webview_window("main") {
            let _ = win.hide(); // 焦点离开工具箱
        }
        std::thread::sleep(std::time::Duration::from_millis(150));

        unsafe {
            let cur_tid = win32::GetCurrentThreadId();
            let mut pid: u32 = 0;
            let target_tid = win32::GetWindowThreadProcessId(prev, &mut pid);
            if target_tid != 0 && target_tid != cur_tid {
                win32::AttachThreadInput(cur_tid, target_tid, 1);
            }
            win32::SetForegroundWindow(prev);
            if target_tid != 0 && target_tid != cur_tid {
                win32::AttachThreadInput(cur_tid, target_tid, 0);
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(120));

        // 纯 Ctrl+V，无任何修饰键残留，不会触发目标应用的菜单栏
        unsafe {
            win32::keybd_event(win32::VK_CONTROL, 0, 0, 0);
            win32::keybd_event(win32::VK_V, 0, 0, 0);
            win32::keybd_event(win32::VK_V, 0, win32::KEYEVENTF_KEYUP, 0);
            win32::keybd_event(win32::VK_CONTROL, 0, win32::KEYEVENTF_KEYUP, 0);
        }
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
        cb.set_text(text).map_err(|e| e.to_string())?;

        // 隐藏本应用后，macOS 会自动把焦点交还给上一个前台应用
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.hide();
        }
        let _ = app.hide();
        std::thread::sleep(std::time::Duration::from_millis(180));

        let output = std::process::Command::new("osascript")
            .args([
                "-e",
                r#"tell application "System Events" to keystroke "v" using command down"#,
            ])
            .output()
            .map_err(|e| format!("无法执行粘贴脚本：{e}"))?;

        if !output.status.success() {
            return Err("已复制到剪贴板，请直接按 ⌘V 粘贴（在「系统设置 → 隐私与安全性 → 辅助功能」允许工具箱后可自动粘贴）".into());
        }
        Ok(())
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        let _ = app;
        let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
        cb.set_text(text).map_err(|e| e.to_string())?;
        Err("已复制到剪贴板，请手动粘贴".into())
    }
}

#[tauri::command]
fn set_shortcut(app: tauri::AppHandle, shortcut: String) -> Result<(), String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};
    let parsed: Shortcut = shortcut
        .parse()
        .map_err(|e| format!("invalid shortcut '{shortcut}': {e}"))?;
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    gs.register(parsed).map_err(|e| e.to_string())
}

#[tauri::command]
fn set_autostart(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    use tauri_plugin_autostart::ManagerExt;
    let autolaunch = app.autolaunch();
    if enabled {
        autolaunch.enable().map_err(|e| e.to_string())
    } else {
        // 条目本就不存在时视为已关闭，避免报“找不到文件”
        if autolaunch.is_enabled().unwrap_or(false) {
            autolaunch.disable().map_err(|e| e.to_string())
        } else {
            Ok(())
        }
    }
}

#[tauri::command]
fn get_autostart(app: tauri::AppHandle) -> Result<bool, String> {
    use tauri_plugin_autostart::ManagerExt;
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn set_always_on_top(app: tauri::AppHandle, enabled: bool) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_always_on_top(enabled);
    }
}

#[tauri::command]
fn set_close_to_tray(enabled: bool) {
    CLOSE_TO_TRAY.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn win_minimize(app: tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.minimize();
    }
}

#[tauri::command]
fn win_toggle_maximize(app: tauri::AppHandle) -> bool {
    if let Some(win) = app.get_webview_window("main") {
        let maximized = win.is_maximized().unwrap_or(false);
        if maximized {
            let _ = win.unmaximize();
            return false;
        } else {
            let _ = win.maximize();
            return true;
        }
    }
    false
}

#[tauri::command]
fn win_is_maximized(app: tauri::AppHandle) -> bool {
    app.get_webview_window("main")
        .and_then(|win| win.is_maximized().ok())
        .unwrap_or(false)
}

#[tauri::command]
fn win_close(app: tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        if CLOSE_TO_TRAY.load(Ordering::Relaxed) {
            let _ = win.hide();
        } else {
            let _ = win.close();
        }
    }
}

fn main() {
    if updates::handle_apply_update_mode() {
        return;
    }
    updates::cleanup_stale_update_files();

    tauri::Builder::default()
        // 单实例：重复启动时唤起已有窗口并退出新进程（必须最先注册）
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main(app);
        }))
        // 全局快捷键：唤起 / 隐藏主窗口（具体组合可在应用设置中修改）
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        if let Some(win) = app.get_webview_window("main") {
                            let visible = win.is_visible().unwrap_or(false);
                            let minimized = win.is_minimized().unwrap_or(false);
                            if visible && !minimized {
                                let _ = win.hide();
                                #[cfg(target_os = "macos")]
                                {
                                    let _ = app.hide();
                                }
                            } else {
                                show_main(app);
                            }
                        }
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            // 自启时带 --minimized 参数：开机启动不弹窗，静默隐藏到托盘
            Some(vec!["--minimized"]),
        ))
        .invoke_handler(tauri::generate_handler![
            get_app_version,
            get_platform,
            check_latest_release,
            install_latest_release,
            send_http_request,
            set_shortcut,
            set_autostart,
            get_autostart,
            set_always_on_top,
            set_close_to_tray,
            win_minimize,
            win_toggle_maximize,
            win_is_maximized,
            win_close,
            search_apps,
            launch_app,
            open_url,
            paste_to_previous
        ])
        .setup(|app| {
            use tauri_plugin_global_shortcut::GlobalShortcutExt;

            // 开机自启带 --minimized 参数：静默启动，窗口不弹出（藏在托盘）
            let start_minimized = std::env::args().any(|a| a == "--minimized");
            if !start_minimized {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                }
            }

            // 默认快捷键 Ctrl+Q；被占用不影响启动，用户可在设置中另选
            if let Err(e) = app.global_shortcut().register("Control+KeyQ") {
                eprintln!("global shortcut register failed: {e}");
            }

            // 托盘：左键点击唤起窗口，右键菜单可显示/退出
            let show = tauri::menu::MenuItem::with_id(app, "show", "显示主窗口 (快捷键)", true, None::<&str>)?;
            let quit = tauri::menu::MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = tauri::menu::Menu::with_items(app, &[&show, &quit])?;
            TrayIconBuilder::with_id("main")
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("工具箱 · 在设置中可自定义快捷键")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        // 点 X：默认隐藏到托盘；可在设置中改为直接退出
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if CLOSE_TO_TRAY.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen {
                has_visible_windows,
                ..
            } = event
            {
                if !has_visible_windows {
                    show_main(app_handle);
                }
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app_handle, event);
        });
}
