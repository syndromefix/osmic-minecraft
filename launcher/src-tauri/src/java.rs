//! Поиск Java 21 и (если не найдена) установка Eclipse Temurin JRE 21 с проверкой SHA-256.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use tokio::process::Command;

pub const REQUIRED_MAJOR: u32 = 21;

fn exe_name() -> &'static str {
    if cfg!(windows) { "java.exe" } else { "java" }
}

pub fn no_window(cmd: &mut Command) {
    #[cfg(windows)]
    {
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    #[cfg(not(windows))]
    {
        let _ = cmd;
    }
}

/// Основная версия Java по выводу `java -version`: "21.0.4" → 21, "1.8.0_x" → 8.
pub async fn java_major(java: &Path) -> Option<u32> {
    let mut cmd = Command::new(java);
    cmd.arg("-version");
    no_window(&mut cmd);
    let out = cmd.output().await.ok()?;
    let text = String::from_utf8_lossy(&out.stderr).to_string() + &String::from_utf8_lossy(&out.stdout);
    let start = text.find("version \"")? + 9;
    let rest = &text[start..];
    let ver = &rest[..rest.find('"')?];
    let mut parts = ver.split(|c| c == '.' || c == '_' || c == '-' || c == '+');
    let first: u32 = parts.next()?.parse().ok()?;
    if first == 1 { parts.next()?.parse().ok() } else { Some(first) }
}

pub fn runtime_dir(app_data: &Path) -> PathBuf {
    app_data.join("runtime")
}

fn bundled(app_data: &Path) -> PathBuf {
    runtime_dir(app_data).join("java21").join("bin").join(exe_name())
}

/// Ищет подходящую Java без скачивания: своя → встроенная в лаунчер → JAVA_HOME → PATH.
pub async fn find_java(custom: &str, app_data: &Path) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if !custom.trim().is_empty() {
        let p = PathBuf::from(custom.trim());
        candidates.push(if p.is_dir() { p.join("bin").join(exe_name()) } else { p });
    }
    candidates.push(bundled(app_data));
    if let Ok(h) = std::env::var("JAVA_HOME") {
        candidates.push(PathBuf::from(h).join("bin").join(exe_name()));
    }
    candidates.push(PathBuf::from(exe_name()));
    for c in candidates {
        if let Some(m) = java_major(&c).await {
            if m >= REQUIRED_MAJOR {
                return Some(c);
            }
        }
    }
    None
}

#[tauri::command]
pub async fn java_detect(app: tauri::AppHandle, java_path: String) -> Result<Option<String>, String> {
    use tauri::Manager;
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(find_java(&java_path, &data).await.map(|p| p.to_string_lossy().into_owned()))
}

/// Скачивает Temurin JRE 21: Windows x64 (zip), Linux x64 и aarch64 (tar.gz). Контрольная сумма берётся из API Adoptium и проверяется.
pub async fn install_java(
    client: &reqwest::Client,
    app_data: &Path,
    on_progress: impl Fn(u64, u64) + Send + Sync,
) -> Result<PathBuf, String> {
    let (os, arch, is_zip) = if cfg!(all(windows, target_arch = "x86_64")) {
        ("windows", "x64", true)
    } else if cfg!(all(target_os = "linux", target_arch = "x86_64")) {
        ("linux", "x64", false)
    } else if cfg!(all(target_os = "linux", target_arch = "aarch64")) {
        ("linux", "aarch64", false)
    } else {
        return Err("Автоматическая установка Java доступна для Windows x64 и Linux (x64, aarch64). Установите Java 21 и укажите путь в настройках.".into());
    };
    let meta: Value = client
        .get(format!("https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture={arch}&image_type=jre&os={os}&vendor=eclipse"))
        .send().await.map_err(|e| format!("Не удалось запросить Java: {e}"))?
        .error_for_status().map_err(|e| format!("Adoptium: {e}"))?
        .json().await.map_err(|e| format!("Adoptium: {e}"))?;
    let pkg = &meta[0]["binary"]["package"];
    let link = pkg["link"].as_str().ok_or("Adoptium не вернул ссылку на Java")?;
    let checksum = pkg["checksum"].as_str().ok_or("Adoptium не вернул контрольную сумму")?.to_lowercase();

    let root = runtime_dir(app_data);
    tokio::fs::create_dir_all(&root).await.map_err(|e| e.to_string())?;
    let pkg_path = root.join("java21.pkg.part");

    // скачивание + SHA-256 «на лету»
    use futures_util::StreamExt;
    use tokio::io::AsyncWriteExt;
    let resp = client.get(link).send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    let total = resp.content_length().unwrap_or(0);
    let mut file = tokio::fs::File::create(&pkg_path).await.map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut done = 0u64;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("Обрыв загрузки Java: {e}"))?;
        hasher.update(&chunk);
        file.write_all(&chunk).await.map_err(|e| e.to_string())?;
        done += chunk.len() as u64;
        on_progress(done, total);
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);
    if hex::encode(hasher.finalize()) != checksum {
        let _ = tokio::fs::remove_file(&pkg_path).await;
        return Err("Контрольная сумма Java не совпала — загрузка отклонена".into());
    }

    let tmp = root.join("java21.tmp");
    let target = root.join("java21");
    let (pp, tp, tg) = (pkg_path.clone(), tmp.clone(), target.clone());
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let _ = std::fs::remove_dir_all(&tp);
        let _ = std::fs::remove_dir_all(&tg);
        std::fs::create_dir_all(&tp).map_err(|e| e.to_string())?;
        let f = std::fs::File::open(&pp).map_err(|e| e.to_string())?;
        if is_zip {
            let mut ar = zip::ZipArchive::new(f).map_err(|e| e.to_string())?;
            for i in 0..ar.len() {
                let mut zf = ar.by_index(i).map_err(|e| e.to_string())?;
                let Some(rel) = zf.enclosed_name() else { continue }; // защита от zip-slip
                let out = tp.join(rel);
                if zf.is_dir() {
                    std::fs::create_dir_all(&out).map_err(|e| e.to_string())?;
                } else {
                    if let Some(p) = out.parent() { std::fs::create_dir_all(p).map_err(|e| e.to_string())?; }
                    let mut o = std::fs::File::create(&out).map_err(|e| e.to_string())?;
                    std::io::copy(&mut zf, &mut o).map_err(|e| e.to_string())?;
                }
            }
        } else {
            // tar::Archive::unpack отбрасывает пути с ".." и сохраняет права на исполнение (bin/java)
            tar::Archive::new(flate2::read::GzDecoder::new(f)).unpack(&tp).map_err(|e| e.to_string())?;
        }
        // внутри архива одна папка вида jdk-21.0.x+y-jre
        let inner = std::fs::read_dir(&tp).map_err(|e| e.to_string())?
            .flatten().map(|e| e.path()).find(|p| p.is_dir()).ok_or("Пустой архив Java")?;
        std::fs::rename(inner, &tg).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_dir_all(&tp);
        let _ = std::fs::remove_file(&pp);
        Ok(())
    }).await.map_err(|e| e.to_string())??;

    let java = bundled(app_data);
    match java_major(&java).await {
        Some(m) if m >= REQUIRED_MAJOR => Ok(java),
        _ => Err("Установленная Java не запускается".into()),
    }
}
