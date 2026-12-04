use reqwest::{StatusCode, Url};
use std::time::Duration;

const RELEASE_URL: &str = "https://github.com/878674207/toolbox/releases/latest";
const TAG_PREFIX: &str = "/878674207/toolbox/releases/tag/";

// 跟随正式发布页的重定向，避免未登录 GitHub API 的共享 IP 额度限制。
pub async fn latest_version() -> Result<String, String> {
    let client = reqwest::Client::builder()
        .user_agent(concat!("ToolBox/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .map_err(|_| "无法初始化版本检查，请重启工具箱后重试".to_string())?;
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
    let number = version.strip_prefix('v').unwrap_or(version);
    let parts: Vec<_> = number.split('.').collect();
    if parts.len() != 3 || !parts.iter().all(|part| {
        !part.is_empty()
            && part.bytes().all(|c| c.is_ascii_digit())
            && part.parse::<u64>().is_ok_and(|value| value <= 9_007_199_254_740_991)
    }) {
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
    #[ignore = "需要访问 GitHub，按需手动运行"]
    fn github_latest_release_is_reachable() {
        let version = tauri::async_runtime::block_on(latest_version()).unwrap();
        println!("GitHub latest release: {version}");
    }
}
