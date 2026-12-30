//! Установка, проверка и запуск Minecraft Java 1.21.1 по официальным манифестам Mojang.
//!
//! Что делает `game_launch`: манифест версии → Java 21 → client.jar + библиотеки (SHA-1) → assets (SHA-1) →
//! сборка JVM/игровых аргументов из манифеста (с правилами os/features) → запуск процесса и трансляция его лога в UI.
//! Режим входа — «без лицензии» (OSMIC-ник + offline-UUID), как решено в ROADMAP. Microsoft-авторизации здесь нет.
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha1::{Digest, Sha1};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::Command;
use tokio::sync::{oneshot, Mutex};

use crate::java;
use crate::AppState;

const MC_VERSION: &str = "1.21.1";
const MANIFEST_URL: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const ASSET_BASE: &str = "https://resources.download.minecraft.net";
const UA: &str = concat!("OSMIC-Launcher/", env!("CARGO_PKG_VERSION"));
const LAUNCHER_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Clone, Default)]
pub struct GameState {
    running: Arc<AtomicBool>,
    cancel: Arc<AtomicBool>,
    kill: Arc<Mutex<Option<oneshot::Sender<()>>>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchOptions {
    nickname: String,
    game_dir: String,
    java_path: String,
    ram_mb: u32,
    width: u32,
    height: u32,
    fullscreen: bool,
    server: String,
    mode: String,
    verify_files: bool,
    launch_token: Option<String>,
}

#[derive(Serialize, Clone)]
struct Progress { stage: String, label: String, percent: f64, done: u64, total: u64 }

#[derive(Serialize, Clone)]
struct ExitInfo { code: Option<i32>, crashed: bool }

// ---------- пути ----------
pub fn default_game_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("game"))
}
pub fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("cache"))
}

// ---------- прогресс ----------
#[derive(Clone)]
struct Reporter { app: AppHandle, stage: &'static str, label: String, base: f64, span: f64 }
impl Reporter {
    fn new(app: &AppHandle, stage: &'static str, label: &str, base: f64, span: f64) -> Self {
        Self { app: app.clone(), stage, label: label.to_string(), base, span }
    }
    fn report(&self, done: u64, total: u64) {
        let frac = if total > 0 { (done as f64 / total as f64).min(1.0) } else { 0.0 };
        let _ = self.app.emit("game://progress", Progress {
            stage: self.stage.into(), label: self.label.clone(), percent: self.base + self.span * frac, done, total,
        });
    }
}
fn log(app: &AppHandle, line: impl Into<String>) {
    let _ = app.emit("game://log", line.into());
}

// ---------- хеши и загрузка ----------
async fn sha1_file(path: &Path) -> Option<String> {
    let p = path.to_path_buf();
    tokio::task::spawn_blocking(move || {
        use std::io::Read;
        let mut f = std::fs::File::open(p).ok()?;
        let mut h = Sha1::new();
        let mut buf = vec![0u8; 64 * 1024];
        loop {
            let n = f.read(&mut buf).ok()?;
            if n == 0 { break; }
            h.update(&buf[..n]);
        }
        Some(hex::encode(h.finalize()))
    }).await.ok().flatten()
}

async fn is_valid(path: &Path, sha1: &str, size: u64, deep: bool) -> bool {
    match tokio::fs::metadata(path).await {
        Ok(m) if m.is_file() && (size == 0 || m.len() == size) => {
            if deep && !sha1.is_empty() { sha1_file(path).await.map(|h| h.eq_ignore_ascii_case(sha1)).unwrap_or(false) } else { true }
        }
        _ => false,
    }
}

/// Скачивает файл во временный `.part`, сверяет SHA-1 и только затем переименовывает (повреждённый файл не остаётся).
async fn download(client: &reqwest::Client, url: &str, dest: &Path, sha1: &str, cancel: &AtomicBool, rep: Option<&Reporter>) -> Result<(), String> {
    if let Some(p) = dest.parent() { tokio::fs::create_dir_all(p).await.map_err(|e| e.to_string())?; }
    let part = dest.with_extension("part");
    let mut last = String::new();
    for attempt in 1..=3 {
        if cancel.load(Ordering::Relaxed) { return Err("Отменено".into()); }
        let res: Result<(), String> = async {
            let resp = client.get(url).send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
            let total = resp.content_length().unwrap_or(0);
            let mut f = tokio::fs::File::create(&part).await.map_err(|e| e.to_string())?;
            let mut h = Sha1::new();
            let mut done = 0u64;
            let mut s = resp.bytes_stream();
            while let Some(c) = s.next().await {
                if cancel.load(Ordering::Relaxed) { return Err("Отменено".into()); }
                let c = c.map_err(|e| e.to_string())?;
                h.update(&c);
                f.write_all(&c).await.map_err(|e| e.to_string())?;
                done += c.len() as u64;
                if let Some(r) = rep { r.report(done, total); }
            }
            f.flush().await.map_err(|e| e.to_string())?;
            if !sha1.is_empty() && !hex::encode(h.finalize()).eq_ignore_ascii_case(sha1) {
                return Err("контрольная сумма не совпала".into());
            }
            tokio::fs::rename(&part, dest).await.map_err(|e| e.to_string())
        }.await;
        match res {
            Ok(()) => return Ok(()),
            Err(e) if e == "Отменено" => { let _ = tokio::fs::remove_file(&part).await; return Err(e); }
            Err(e) => { last = e; tokio::time::sleep(Duration::from_millis(400 * attempt)).await; }
        }
    }
    let _ = tokio::fs::remove_file(&part).await;
    Err(format!("Не удалось скачать {url}: {last}"))
}

struct Job { url: String, dest: PathBuf, sha1: String, size: u64 }

async fn download_many(app: &AppHandle, client: &reqwest::Client, jobs: Vec<Job>, deep: bool, cancel: &Arc<AtomicBool>, rep: Reporter) -> Result<(), String> {
    let total = jobs.len() as u64;
    let done = Arc::new(AtomicU64::new(0));
    rep.report(0, total);
    let results: Vec<Result<(), String>> = futures_util::stream::iter(jobs)
        .map(|job| {
            let (client, cancel, done, rep) = (client.clone(), cancel.clone(), done.clone(), rep.clone());
            async move {
                if cancel.load(Ordering::Relaxed) { return Err("Отменено".to_string()); }
                if !is_valid(&job.dest, &job.sha1, job.size, deep).await {
                    download(&client, &job.url, &job.dest, &job.sha1, &cancel, None).await?;
                }
                let d = done.fetch_add(1, Ordering::Relaxed) + 1;
                if d % 20 == 0 || d == total { rep.report(d, total); }
                Ok(())
            }
        })
        .buffer_unordered(12)
        .collect().await;
    let _ = app;
    results.into_iter().collect::<Result<Vec<_>, _>>().map(|_| ())
}

// ---------- правила манифеста ----------
fn os_name() -> &'static str {
    if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "osx" } else { "linux" }
}
fn arch_ok(a: &str) -> bool {
    match a {
        "x86" => cfg!(target_arch = "x86"),
        "arm64" => cfg!(target_arch = "aarch64"),
        "x86_64" => cfg!(target_arch = "x86_64"),
        _ => true,
    }
}
fn rules_allow(rules: Option<&Value>, features: &HashMap<&str, bool>) -> bool {
    let Some(arr) = rules.and_then(|r| r.as_array()) else { return true };
    let mut allowed = false;
    for r in arr {
        let allow = r["action"].as_str() == Some("allow");
        let mut m = true;
        if let Some(os) = r.get("os") {
            if let Some(n) = os["name"].as_str() { if n != os_name() { m = false; } }
            if let Some(a) = os["arch"].as_str() { if !arch_ok(a) { m = false; } }
        }
        if let Some(f) = r.get("features").and_then(|f| f.as_object()) {
            for (k, v) in f {
                if features.get(k.as_str()).copied().unwrap_or(false) != v.as_bool().unwrap_or(false) { m = false; }
            }
        }
        if m { allowed = allow; }
    }
    allowed
}
fn subst(s: &str, vars: &HashMap<String, String>) -> String {
    let mut out = s.to_string();
    for (k, v) in vars { out = out.replace(&format!("${{{k}}}"), v); }
    out
}
fn collect_args(arr: Option<&Value>, features: &HashMap<&str, bool>, vars: &HashMap<String, String>) -> Vec<String> {
    let mut out = Vec::new();
    for a in arr.and_then(|a| a.as_array()).into_iter().flatten() {
        if let Some(s) = a.as_str() { out.push(subst(s, vars)); continue; }
        if !rules_allow(a.get("rules"), features) { continue; }
        match &a["value"] {
            Value::String(s) => out.push(subst(s, vars)),
            Value::Array(v) => for x in v { if let Some(s) = x.as_str() { out.push(subst(s, vars)); } },
            _ => {}
        }
    }
    out
}

/// Offline-UUID как в самом Minecraft: UUID v3 от "OfflinePlayer:<ник>".
fn offline_uuid(name: &str) -> String {
    let mut b = md5::compute(format!("OfflinePlayer:{name}")).0;
    b[6] = (b[6] & 0x0f) | 0x30;
    b[8] = (b[8] & 0x3f) | 0x80;
    let h = hex::encode(b);
    format!("{}-{}-{}-{}-{}", &h[0..8], &h[8..12], &h[12..16], &h[16..20], &h[20..32])
}

fn valid_nick(n: &str) -> bool {
    (3..=16).contains(&n.len()) && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

// ---------- манифест версии ----------
async fn fetch_json_cached(client: &reqwest::Client, url: &str, cache: &Path, sha1: &str) -> Result<Value, String> {
    let online: Result<Vec<u8>, String> = async {
        let r = client.get(url).send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
        r.bytes().await.map(|b| b.to_vec()).map_err(|e| e.to_string())
    }.await;
    match online {
        Ok(bytes) => {
            if !sha1.is_empty() && !hex::encode(Sha1::digest(&bytes)).eq_ignore_ascii_case(sha1) {
                return Err("Манифест Mojang не прошёл проверку SHA-1".into());
            }
            if let Some(p) = cache.parent() { let _ = tokio::fs::create_dir_all(p).await; }
            let _ = tokio::fs::write(cache, &bytes).await;
            serde_json::from_slice(&bytes).map_err(|e| e.to_string())
        }
        Err(e) => {
            // нет сети — используем кэш (игру, уже установленную, можно запустить офлайн)
            let bytes = tokio::fs::read(cache).await.map_err(|_| format!("Нет связи с серверами Mojang: {e}"))?;
            serde_json::from_slice(&bytes).map_err(|e| e.to_string())
        }
    }
}

// ---------- команды ----------
#[tauri::command]
pub async fn game_is_running(state: State<'_, AppState>) -> Result<bool, String> {
    Ok(state.game.running.load(Ordering::Relaxed))
}

#[tauri::command]
pub async fn game_stop(state: State<'_, AppState>) -> Result<(), String> {
    state.game.cancel.store(true, Ordering::Relaxed);
    if let Some(tx) = state.game.kill.lock().await.take() { let _ = tx.send(()); }
    Ok(())
}

#[tauri::command]
pub async fn game_launch(app: AppHandle, state: State<'_, AppState>, opts: LaunchOptions) -> Result<(), String> {
    let gs = state.game.clone();
    if gs.running.swap(true, Ordering::SeqCst) { return Err("Игра уже запущена".into()); }
    gs.cancel.store(false, Ordering::Relaxed);
    match prepare_and_spawn(&app, &gs, opts).await {
        Ok(()) => Ok(()),
        Err(e) => { gs.running.store(false, Ordering::SeqCst); Err(e) }
    }
}

async fn prepare_and_spawn(app: &AppHandle, gs: &GameState, o: LaunchOptions) -> Result<(), String> {
    if !valid_nick(&o.nickname) { return Err("Недопустимый никнейм".into()); }
    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let game_dir = if o.game_dir.trim().is_empty() { default_game_dir(app)? } else { PathBuf::from(o.game_dir.trim()) };
    let cache = cache_dir(app)?;
    tokio::fs::create_dir_all(&game_dir).await.map_err(|e| format!("Папка игры недоступна: {e}"))?;
    let client = reqwest::Client::builder().user_agent(UA).connect_timeout(Duration::from_secs(15)).build().map_err(|e| e.to_string())?;
    let cancel = &gs.cancel;

    // 1. Манифест версии
    Reporter::new(app, "manifest", "Получаем манифест версии…", 0.0, 3.0).report(0, 0);
    let all = fetch_json_cached(&client, MANIFEST_URL, &cache.join("version_manifest_v2.json"), "").await?;
    let entry = all["versions"].as_array().and_then(|v| v.iter().find(|x| x["id"] == MC_VERSION)).ok_or("Версия 1.21.1 не найдена в манифесте Mojang")?;
    let vurl = entry["url"].as_str().ok_or("Манифест версии повреждён")?;
    let vsha = entry["sha1"].as_str().unwrap_or("");
    let ver = fetch_json_cached(&client, vurl, &cache.join(format!("{MC_VERSION}.json")), vsha).await?;
    log(app, format!("Манифест {MC_VERSION} получен"));

    // 2. Java 21
    let java_exe = match java::find_java(&o.java_path, &app_data).await {
        Some(p) => p,
        None => {
            let rep = Reporter::new(app, "java", "Загружаем Java 21…", 3.0, 22.0);
            let r2 = rep.clone();
            log(app, "Java 21 не найдена — устанавливаем Temurin JRE 21");
            java::install_java(&client, &app_data, move |d, t| r2.report(d, t)).await?
        }
    };
    log(app, format!("Java: {}", java_exe.display()));

    // 3. client.jar + библиотеки
    let mut features: HashMap<&str, bool> = HashMap::new();
    features.insert("has_custom_resolution", !o.fullscreen);
    features.insert("is_quick_play_multiplayer", !o.server.is_empty());

    let libs_dir = game_dir.join("libraries");
    let client_jar = game_dir.join("versions").join(MC_VERSION).join(format!("{MC_VERSION}.jar"));
    let mut jobs: Vec<Job> = Vec::new();
    let c = &ver["downloads"]["client"];
    jobs.push(Job { url: c["url"].as_str().ok_or("Нет client.jar в манифесте")?.into(), dest: client_jar.clone(), sha1: c["sha1"].as_str().unwrap_or("").into(), size: c["size"].as_u64().unwrap_or(0) });
    let mut classpath: Vec<String> = Vec::new();
    let mut seen = HashSet::new();
    for lib in ver["libraries"].as_array().into_iter().flatten() {
        if !rules_allow(lib.get("rules"), &features) { continue; }
        let a = &lib["downloads"]["artifact"];
        let (Some(path), Some(url)) = (a["path"].as_str(), a["url"].as_str()) else { continue };
        if !seen.insert(path.to_string()) { continue; }
        let dest = libs_dir.join(path);
        classpath.push(dest.to_string_lossy().into_owned());
        jobs.push(Job { url: url.into(), dest, sha1: a["sha1"].as_str().unwrap_or("").into(), size: a["size"].as_u64().unwrap_or(0) });
    }
    classpath.push(client_jar.to_string_lossy().into_owned());
    let n_libs = jobs.len();
    download_many(app, &client, jobs, o.verify_files, &gs.cancel, Reporter::new(app, "libraries", "Проверяем библиотеки…", 25.0, 10.0)).await?;
    log(app, format!("Библиотеки и клиент проверены: {n_libs} файлов"));

    // 4. assets
    let ai = &ver["assetIndex"];
    let ai_id = ai["id"].as_str().ok_or("Нет assetIndex")?.to_string();
    let assets_root = game_dir.join("assets");
    let index_path = assets_root.join("indexes").join(format!("{ai_id}.json"));
    if !is_valid(&index_path, ai["sha1"].as_str().unwrap_or(""), ai["size"].as_u64().unwrap_or(0), true).await {
        download(&client, ai["url"].as_str().ok_or("Нет URL индекса assets")?, &index_path, ai["sha1"].as_str().unwrap_or(""), cancel, None).await?;
    }
    let index: Value = serde_json::from_slice(&tokio::fs::read(&index_path).await.map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let mut ajobs: Vec<Job> = Vec::new();
    let mut hashes = HashSet::new();
    for (_, obj) in index["objects"].as_object().into_iter().flatten() {
        let Some(h) = obj["hash"].as_str() else { continue };
        if h.len() < 2 || !hashes.insert(h.to_string()) { continue; }
        ajobs.push(Job { url: format!("{ASSET_BASE}/{}/{h}", &h[..2]), dest: assets_root.join("objects").join(&h[..2]).join(h), sha1: h.into(), size: obj["size"].as_u64().unwrap_or(0) });
    }
    let n_assets = ajobs.len();
    download_many(app, &client, ajobs, o.verify_files, &gs.cancel, Reporter::new(app, "assets", "Проверяем ресурсы игры…", 35.0, 57.0)).await?;
    log(app, format!("Ресурсы проверены: {n_assets} файлов"));

    if cancel.load(Ordering::Relaxed) { return Err("Отменено".into()); }

    // 5. Аргументы запуска
    Reporter::new(app, "launch", "Запускаем Minecraft…", 94.0, 6.0).report(0, 0);
    let natives = game_dir.join("natives").join(MC_VERSION);
    tokio::fs::create_dir_all(&natives).await.map_err(|e| e.to_string())?;
    let sep = if cfg!(windows) { ";" } else { ":" };
    let mut vars: HashMap<String, String> = HashMap::new();
    let mut set = |k: &str, v: String| { vars.insert(k.into(), v); };
    set("auth_player_name", o.nickname.clone());
    set("version_name", MC_VERSION.into());
    set("game_directory", game_dir.to_string_lossy().into_owned());
    set("assets_root", assets_root.to_string_lossy().into_owned());
    set("assets_index_name", ai_id);
    set("auth_uuid", offline_uuid(&o.nickname));
    set("auth_access_token", "0".into());
    set("clientid", "".into());
    set("auth_xuid", "".into());
    set("user_type", "legacy".into());
    set("version_type", ver["type"].as_str().unwrap_or("release").into());
    set("natives_directory", natives.to_string_lossy().into_owned());
    set("launcher_name", "OSMIC".into());
    set("launcher_version", LAUNCHER_VERSION.into());
    set("classpath", classpath.join(sep));
    set("classpath_separator", sep.into());
    set("library_directory", libs_dir.to_string_lossy().into_owned());
    set("resolution_width", o.width.to_string());
    set("resolution_height", o.height.to_string());
    set("quickPlayMultiplayer", o.server.clone());

    let ram = o.ram_mb.clamp(1024, 65536);
    let mut args: Vec<String> = vec![format!("-Xmx{ram}M"), format!("-Xms{}M", ram.min(1024)), "-Dosmic.launcher=1".into()];
    args.extend(collect_args(ver["arguments"].get("jvm"), &features, &vars));
    args.push(ver["mainClass"].as_str().ok_or("Нет mainClass")?.into());
    args.extend(collect_args(ver["arguments"].get("game"), &features, &vars));
    if o.fullscreen { args.push("--fullscreen".into()); }

    let mut cmd = Command::new(&java_exe);
    cmd.args(&args).current_dir(&game_dir).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).kill_on_drop(false);
    // Токен входа передаётся через окружение (а не аргументы), чтобы не светиться в списке процессов.
    if let Some(t) = o.launch_token.as_deref().filter(|t| !t.is_empty()) { cmd.env("OSMIC_LAUNCH_TOKEN", t); }
    cmd.env("OSMIC_TARGET_MODE", &o.mode);
    java::no_window(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("Не удалось запустить Java: {e}"))?;

    if let Some(out) = child.stdout.take() { pump(app.clone(), out); }
    if let Some(err) = child.stderr.take() { pump(app.clone(), err); }

    let (tx, rx) = oneshot::channel::<()>();
    *gs.kill.lock().await = Some(tx);
    let (app3, gs3) = (app.clone(), gs.clone());
    tokio::spawn(async move {
        let mut killed = false;
        let status = tokio::select! {
            s = child.wait() => s.ok(),
            _ = rx => { killed = true; let _ = child.kill().await; child.wait().await.ok() }
        };
        let code = status.and_then(|s| s.code());
        gs3.running.store(false, Ordering::SeqCst);
        *gs3.kill.lock().await = None;
        let _ = app3.emit("game://exit", ExitInfo { code, crashed: !killed && code != Some(0) });
    });
    let _ = app.emit("game://started", ());
    Ok(())
}

/// Читает вывод процесса игры построчно и отправляет в интерфейс (событие game://log).
fn pump<R: tokio::io::AsyncRead + Unpin + Send + 'static>(app: AppHandle, r: R) {
    tokio::spawn(async move {
        let mut lines = BufReader::new(r).lines();
        while let Ok(Some(l)) = lines.next_line().await {
            let l: String = if l.chars().count() > 600 { l.chars().take(600).collect::<String>() + "…" } else { l };
            let _ = app.emit("game://log", l);
        }
    });
}
