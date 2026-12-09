use reqwest::{Client, StatusCode, Url};
#[cfg(windows)]
use sha2::{Digest, Sha256};
#[cfg(windows)]
use std::ffi::OsStr;
#[cfg(windows)]
use std::fs;
#[cfg(windows)]
use std::path::{Path, PathBuf};
#[cfg(windows)]
use std::process::{Command, Stdio};
use std::time::Duration;
#[cfg(windows)]
use std::time::{Instant, SystemTime, UNIX_EPOCH};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const REPOSITORY: &str = "878674207/toolbox";
const RELEASE_URL: &str = "https://github.com/878674207/toolbox/releases/latest";
const TAG_PREFIX: &str = "/878674207/toolbox/releases/tag/";
#[cfg(windows)]
const CHECKSUM_ASSET: &str = "SHA256SUMS.txt";
#[cfg(any(windows, test))]
const EXECUTABLE_ASSET: &str = "toolbox.exe";
#[cfg(windows)]
const UPDATE_MODE: &str = "--apply-update";
#[cfg(windows)]
const MAX_CHECKSUM_BYTES: u64 = 64 * 1024;
#[cfg(windows)]
const MAX_UPDATE_BYTES: u64 = 64 * 1024 * 1024;

fn release_client(timeout_secs: u64) -> Result<Client, String> {
    Client::builder()
        .user_agent(concat!("ToolBox/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(timeout_secs))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .map_err(|_| "无法初始化更新组件，请重启工具箱后重试".to_string())
}

// 跟随正式发布页的重定向，避免未登录 GitHub API 的共享 IP 额度限制。
pub async fn latest_version() -> Result<String, String> {
    let client = release_client(20)?;
    // 只读取响应头及最终地址，不下载发布页正文或安装包。
    let response = client.head(RELEASE_URL).send().await.map_err(|error| {
        if error.is_timeout() {
            "连接 GitHub 发布页超时，请稍后重试或打开发布页查看"
        } else if error.is_connect() {
            "无法连接 GitHub 发布页，请检查网络或系统代理"
        } else {
            "访问 GitHub 发布页失败，请稍后重试或打开发布页查看"
        }
        .to_string()
    })?;
    version_from_response(response.status(), response.url())
}

fn valid_version(value: &str) -> bool {
    let number = value.strip_prefix('v').unwrap_or(value);
    let parts: Vec<_> = number.split('.').collect();
    parts.len() == 3
        && parts.iter().all(|part| {
            !part.is_empty()
                && part.bytes().all(|c| c.is_ascii_digit())
                && part.parse::<u64>().is_ok_and(|value| value <= 9_007_199_254_740_991)
        })
}

#[cfg(any(windows, test))]
fn version_parts(value: &str) -> Option<[u64; 3]> {
    if !valid_version(value) {
        return None;
    }
    let number = value.strip_prefix('v').unwrap_or(value);
    let mut parts = number.split('.').map(|part| part.parse::<u64>().ok());
    Some([parts.next()??, parts.next()??, parts.next()??])
}

#[cfg(windows)]
pub fn is_newer(latest: &str, current: &str) -> bool {
    match (version_parts(latest), version_parts(current)) {
        (Some(latest), Some(current)) => latest > current,
        _ => false,
    }
}

#[cfg(all(not(windows), test))]
pub fn is_newer(latest: &str, current: &str) -> bool {
    match (version_parts(latest), version_parts(current)) {
        (Some(latest), Some(current)) => latest > current,
        _ => false,
    }
}

#[cfg(windows)]
fn asset_url(version: &str, asset: &str) -> String {
    format!("https://github.com/{REPOSITORY}/releases/download/{version}/{asset}")
}

#[cfg(windows)]
fn status_error(status: StatusCode, resource: &str) -> String {
    if status == StatusCode::TOO_MANY_REQUESTS || status == StatusCode::FORBIDDEN {
        format!("GitHub 暂时限制访问（HTTP {status}），请稍后重试")
    } else if status == StatusCode::NOT_FOUND {
        format!("未找到更新{resource}，请打开发布页查看")
    } else {
        format!("下载更新{resource}失败（HTTP {status}），请稍后重试")
    }
}

#[cfg(any(windows, test))]
fn checksum_from_manifest(manifest: &str) -> Option<String> {
    manifest.lines().find_map(|line| {
        let mut fields = line.split_whitespace();
        let digest = fields.next()?.to_ascii_lowercase();
        let name = fields.next()?.trim_start_matches('*');
        (name == EXECUTABLE_ASSET
            && digest.len() == 64
            && digest.bytes().all(|byte| byte.is_ascii_hexdigit()))
        .then_some(digest)
    })
}

#[cfg(windows)]
fn sha256(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

#[cfg(windows)]
pub async fn download_release(version: &str) -> Result<PathBuf, String> {
    if !valid_version(version) {
        return Err("最新版本号格式无效，请打开发布页查看".into());
    }
    let client = release_client(180)?;

    let checksum_response = client
        .get(asset_url(version, CHECKSUM_ASSET))
        .send()
        .await
        .map_err(|error| update_network_error(&error, "校验文件"))?;
    if !checksum_response.status().is_success() {
        return Err(status_error(checksum_response.status(), "校验文件"));
    }
    if checksum_response.content_length().unwrap_or(0) > MAX_CHECKSUM_BYTES {
        return Err("更新校验文件异常，已停止安装".into());
    }
    let checksum_bytes = checksum_response
        .bytes()
        .await
        .map_err(|error| update_network_error(&error, "校验文件"))?;
    if checksum_bytes.len() as u64 > MAX_CHECKSUM_BYTES {
        return Err("更新校验文件异常，已停止安装".into());
    }
    let manifest = std::str::from_utf8(&checksum_bytes)
        .map_err(|_| "更新校验文件不是有效的文本".to_string())?;
    let expected = checksum_from_manifest(manifest)
        .ok_or_else(|| "更新校验文件中没有 toolbox.exe".to_string())?;

    let executable_response = client
        .get(asset_url(version, EXECUTABLE_ASSET))
        .send()
        .await
        .map_err(|error| update_network_error(&error, "程序"))?;
    if !executable_response.status().is_success() {
        return Err(status_error(executable_response.status(), "程序"));
    }
    if executable_response.content_length().unwrap_or(0) > MAX_UPDATE_BYTES {
        return Err("更新程序体积异常，已停止安装".into());
    }
    let executable = executable_response
        .bytes()
        .await
        .map_err(|error| update_network_error(&error, "程序"))?;
    if executable.len() as u64 > MAX_UPDATE_BYTES
        || executable.len() < 5 * 1024 * 1024
        || !executable.starts_with(b"MZ")
    {
        return Err("下载的更新程序无效，已停止安装".into());
    }
    if sha256(&executable) != expected {
        return Err("更新文件校验失败，已停止安装".into());
    }

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis();
    let path = std::env::temp_dir().join(format!(
        "toolbox-update-{}-{stamp}-{}.exe",
        version.trim_start_matches('v'),
        std::process::id()
    ));
    fs::write(&path, executable)
        .map_err(|error| format!("无法保存更新程序：{error}"))?;
    Ok(path)
}

#[cfg(windows)]
fn update_network_error(error: &reqwest::Error, resource: &str) -> String {
    if error.is_timeout() {
        format!("下载更新{resource}超时，请检查网络或系统代理")
    } else if error.is_connect() {
        format!("无法连接 GitHub 下载更新{resource}，请检查网络或系统代理")
    } else {
        format!("下载更新{resource}失败，请稍后重试")
    }
}

#[cfg(windows)]
fn ensure_target_writable(target: &Path) -> Result<(), String> {
    let directory = target
        .parent()
        .ok_or_else(|| "无法确定工具箱安装目录".to_string())?;
    let check = directory.join(format!(".toolbox-update-check-{}.tmp", std::process::id()));
    fs::write(&check, b"")
        .map_err(|_| "工具箱当前所在目录没有写入权限，请将工具箱放到可写目录后重试".to_string())?;
    let _ = fs::remove_file(check);
    Ok(())
}

#[cfg(windows)]
pub fn launch_update_helper(downloaded: &Path, target: &Path) -> Result<(), String> {
    ensure_target_writable(target)?;
    let mut command = Command::new(downloaded);
    command
        .arg(UPDATE_MODE)
        .arg(target)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    command.creation_flags(0x0800_0000);
    command
        .spawn()
        .map_err(|error| format!("无法启动更新程序：{error}"))?;
    Ok(())
}

#[cfg(windows)]
fn file_sha256(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|error| format!("读取更新程序失败：{error}"))?;
    Ok(sha256(&bytes))
}

#[cfg(windows)]
fn apply_update(target: &Path) {
    let source = match std::env::current_exe() {
        Ok(path) => path,
        Err(_) => return,
    };
    let source_hash = match file_sha256(&source) {
        Ok(hash) => hash,
        Err(_) => return,
    };
    let deadline = Instant::now() + Duration::from_secs(30);
    loop {
        let replaced = fs::copy(&source, target).is_ok()
            && file_sha256(target).is_ok_and(|hash| hash == source_hash);
        if replaced {
            break;
        }
        if Instant::now() >= deadline {
            let _ = fs::write(
                std::env::temp_dir().join("toolbox-update-error.log"),
                format!("failed to replace {}", target.display()),
            );
            let _ = Command::new(target).spawn();
            return;
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    let mut command = Command::new(target);
    if let Some(directory) = target.parent() {
        command.current_dir(directory);
    }
    let _ = command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}

pub fn handle_apply_update_mode() -> bool {
    #[cfg(not(windows))]
    {
        false
    }
    #[cfg(windows)]
    {
        let args: Vec<_> = std::env::args_os().collect();
        if args.get(1).map(|arg| arg == OsStr::new(UPDATE_MODE)) != Some(true) {
            return false;
        }
        let target = args
            .get(2)
            .map(PathBuf::from)
            .filter(|path| path.is_absolute() && path.extension() == Some(OsStr::new("exe")));
        if args.len() == 3 {
            if let Some(target) = target {
                apply_update(&target);
            }
        }
        true
    }
}

pub fn cleanup_stale_update_files() {
    #[cfg(windows)]
    {
        let Ok(entries) = fs::read_dir(std::env::temp_dir()) else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if !name.starts_with("toolbox-update-") || path.extension() != Some(OsStr::new("exe")) {
                continue;
            }
            let stale = entry
                .metadata()
                .and_then(|metadata| metadata.modified())
                .ok()
                .and_then(|modified| modified.elapsed().ok())
                .is_some_and(|age| age > Duration::from_secs(24 * 60 * 60));
            if stale {
                let _ = fs::remove_file(path);
            }
        }
    }
}

fn version_from_response(status: StatusCode, url: &Url) -> Result<String, String> {
    if status == StatusCode::TOO_MANY_REQUESTS || status == StatusCode::FORBIDDEN {
        return Err(format!("GitHub 暂时限制访问（HTTP {status}），请稍后重试"));
    }
    if status == StatusCode::NOT_FOUND {
        return Err("未找到正式发布版本，请打开发布页查看".into());
    }
    if !status.is_success() {
        return Err(format!("GitHub 发布页返回 HTTP {status}，请稍后重试"));
    }
    if url.scheme() != "https"
        || url.host_str() != Some("github.com")
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
    {
        return Err("GitHub 返回了无法识别的发布地址，请打开发布页查看".into());
    }
    let version = url.path().strip_prefix(TAG_PREFIX).unwrap_or_default();
    if !valid_version(version) {
        return Err("未能识别最新正式版本，请打开发布页查看".into());
    }
    Ok(version.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_url_and_status_validation() {
        let release = Url::parse("https://github.com/878674207/toolbox/releases/tag/v0.4.0").unwrap();
        assert_eq!(version_from_response(StatusCode::OK, &release).unwrap(), "v0.4.0");
        for url in [
            RELEASE_URL,
            "https://github.com/878674207/toolbox/releases/tag/untagged-123",
            "https://github.com/878674207/toolbox/releases/tag/v0.4.1-beta",
            "https://github.com/878674207/toolbox/releases/tag/v0.4",
            "https://github.com/878674207/toolbox/releases/tag/v0.4.0/extra",
            "https://github.com/878674207/toolbox/releases/tag/v9007199254740992.0.0",
            "https://github.com/other/repo/releases/tag/v0.4.0",
            "https://example.com/878674207/toolbox/releases/tag/v0.4.0",
            "http://github.com/878674207/toolbox/releases/tag/v0.4.0",
        ] {
            assert!(version_from_response(StatusCode::OK, &Url::parse(url).unwrap()).is_err(), "{url}");
        }
        assert!(version_from_response(StatusCode::FORBIDDEN, &release).unwrap_err().contains("限制访问"));
        assert!(version_from_response(StatusCode::TOO_MANY_REQUESTS, &release).unwrap_err().contains("限制访问"));
        assert!(version_from_response(StatusCode::NOT_FOUND, &release).unwrap_err().contains("未找到"));
        assert!(version_from_response(StatusCode::BAD_GATEWAY, &release).unwrap_err().contains("502"));
    }

    #[test]
    fn version_comparison() {
        assert!(is_newer("v0.10.0", "0.9.9"));
        assert!(is_newer("v0.4.2", "0.4.1"));
        assert!(!is_newer("v0.4.1", "0.4.1"));
        assert!(!is_newer("v0.4.0", "0.4.1"));
        assert!(!is_newer("invalid", "0.4.1"));
    }

    #[test]
    fn checksum_manifest_parsing() {
        let digest = "a".repeat(64);
        assert_eq!(
            checksum_from_manifest(&format!("{digest}  toolbox.exe\n")),
            Some(digest)
        );
        assert!(checksum_from_manifest("not-a-digest  toolbox.exe").is_none());
        assert!(checksum_from_manifest(&format!("{}  other.exe", "b".repeat(64))).is_none());
    }

    #[test]
    #[ignore = "需要访问 GitHub，按需手动运行"]
    fn github_latest_release_is_reachable() {
        let version = tauri::async_runtime::block_on(latest_version()).unwrap();
        println!("GitHub latest release: {version}");
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "需要访问 GitHub，按需手动运行"]
    fn latest_release_downloads_and_verifies() {
        let version = tauri::async_runtime::block_on(latest_version()).unwrap();
        let downloaded = tauri::async_runtime::block_on(download_release(&version)).unwrap();
        let hash = file_sha256(&downloaded).unwrap();
        println!("Downloaded {version}: {hash}");
        let _ = fs::remove_file(downloaded);
    }
}
