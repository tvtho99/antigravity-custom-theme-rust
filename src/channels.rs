use crate::builder::read_bounded_file;
use crate::config::atomic_write;
use crate::Result;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const MAX_CHANNEL_SOURCE_BYTES: usize = 512 * 1024;
const MAX_CHANNEL_BUNDLE_BYTES: usize = 512 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ChannelId {
    Mascot,
    Workbench,
    ContextMenu,
    TypingPolish,
    ProjectPartitions,
    InlineDiff,
    PeriodicPicker,
    EffortSlider,
    VideoWallpaper,
    ContextVial,
    BorderBeam,
    WorkspaceErgo,
    InputHelpers,
    TranscriptTools,
    TelemetryBar,
    HostPerf,
    ContextGuard,
    ComposerDrafts,
}

impl ChannelId {
    pub const ALL: [ChannelId; 18] = [
        ChannelId::Mascot,
        ChannelId::Workbench,
        ChannelId::ContextMenu,
        ChannelId::TypingPolish,
        ChannelId::ProjectPartitions,
        ChannelId::InlineDiff,
        ChannelId::PeriodicPicker,
        ChannelId::EffortSlider,
        ChannelId::VideoWallpaper,
        ChannelId::ContextVial,
        ChannelId::BorderBeam,
        ChannelId::WorkspaceErgo,
        ChannelId::InputHelpers,
        ChannelId::TranscriptTools,
        ChannelId::TelemetryBar,
        ChannelId::HostPerf,
        ChannelId::ContextGuard,
        ChannelId::ComposerDrafts,
    ];

    pub const fn as_str(self) -> &'static str {
        match self {
            ChannelId::Mascot => "mascot",
            ChannelId::Workbench => "workbench",
            ChannelId::ContextMenu => "contextMenu",
            ChannelId::TypingPolish => "typingPolish",
            ChannelId::ProjectPartitions => "projectPartitions",
            ChannelId::InlineDiff => "inlineDiff",
            ChannelId::PeriodicPicker => "periodicPicker",
            ChannelId::EffortSlider => "effortSlider",
            ChannelId::VideoWallpaper => "videoWallpaper",
            ChannelId::ContextVial => "contextVial",
            ChannelId::BorderBeam => "borderBeam",
            ChannelId::WorkspaceErgo => "workspaceErgo",
            ChannelId::InputHelpers => "inputHelpers",
            ChannelId::TranscriptTools => "transcriptTools",
            ChannelId::TelemetryBar => "telemetryBar",
            ChannelId::HostPerf => "hostPerf",
            ChannelId::ContextGuard => "contextGuard",
            ChannelId::ComposerDrafts => "composerDrafts",
        }
    }

    pub const fn file_stem(self) -> &'static str {
        match self {
            ChannelId::Mascot => "mascot",
            ChannelId::Workbench => "workbench",
            ChannelId::ContextMenu => "context_menu",
            ChannelId::TypingPolish => "typing_polish",
            ChannelId::ProjectPartitions => "partitions",
            ChannelId::InlineDiff => "inline_diff",
            ChannelId::PeriodicPicker => "periodic_picker",
            ChannelId::EffortSlider => "effort_slider",
            ChannelId::VideoWallpaper => "video_wallpaper",
            ChannelId::ContextVial => "context_vial",
            ChannelId::BorderBeam => "border_beam",
            ChannelId::WorkspaceErgo => "workspace_ergo",
            ChannelId::InputHelpers => "input_helpers",
            ChannelId::TranscriptTools => "transcript_tools",
            ChannelId::TelemetryBar => "telemetry_bar",
            ChannelId::HostPerf => "host_perf",
            ChannelId::ContextGuard => "context_guard",
            ChannelId::ComposerDrafts => "composer_drafts",
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            ChannelId::Mascot => "Pixel Companions (Mascot Rig & Hop)",
            ChannelId::Workbench => "Workbench Enhancer (Code Fold & Outline)",
            ChannelId::ContextMenu => "Context Menu & /btw Shortcuts",
            ChannelId::TypingPolish => "Smooth Caret & Velvet Stream Fade",
            ChannelId::ProjectPartitions => "Sidebar Project Partitions (3-Level)",
            ChannelId::InlineDiff => "Inline Diff Preview",
            ChannelId::PeriodicPicker => "2D Flat Periodic Model Picker v2 (Fiber)",
            ChannelId::EffortSlider => "Reasoning Effort Slider v2 (Obsidian Prism Style)",
            ChannelId::VideoWallpaper => "Live Video Wallpaper (MP4/WebM)",
            ChannelId::ContextVial => "Legacy Floating Context Vial (Optional)",
            ChannelId::BorderBeam => "Composer Border Beam, Quota Halo & Sidebar Beam",
            ChannelId::WorkspaceErgo => "Compact Layout, Bubble Tint, Focus Guard & Outline",
            ChannelId::InputHelpers => "SSH Paste, Long-Paste Attach & >20MB File Drop",
            ChannelId::TranscriptTools => "Full-Text Transcript Search & Markdown Export",
            ChannelId::TelemetryBar => "Chat Telemetry Bar (Quota, tok/s, TTFT, Cache, Context)",
            ChannelId::HostPerf => "Host Performance Accelerator & Battery Guard",
            ChannelId::ContextGuard => "Context Guard & Safe Auto-Compact Shield",
            ChannelId::ComposerDrafts => "Composer Draft Persistence (Per-Conversation)",
        }
    }

    pub const fn source_files(self) -> &'static [&'static str] {
        match self {
            ChannelId::Mascot => &["mascot_hop.js", "mascot_rig.js"],
            ChannelId::Workbench => &["workbench.js"],
            ChannelId::ContextMenu => &["context_menu.js"],
            ChannelId::TypingPolish => &["typing_polish.js"],
            ChannelId::ProjectPartitions => &["partitions.js"],
            ChannelId::InlineDiff => &["inline_diff.js"],
            ChannelId::PeriodicPicker => &["model_fiber_bridge.js", "periodic_picker.js"],
            ChannelId::EffortSlider => &["model_fiber_bridge.js", "effort_slider.js"],
            ChannelId::VideoWallpaper => &["video_wallpaper.js"],
            ChannelId::ContextVial => &["context_vial.js"],
            ChannelId::BorderBeam => &["border_beam.js"],
            ChannelId::WorkspaceErgo => &["workspace_ergo.js"],
            ChannelId::InputHelpers => &["input_helpers.js"],
            ChannelId::TranscriptTools => &["transcript_tools.js"],
            ChannelId::TelemetryBar => &["telemetry_proxy.js", "telemetry_bar.js"],
            ChannelId::HostPerf => &["host_perf.js"],
            ChannelId::ContextGuard => &["context_guard.js"],
            ChannelId::ComposerDrafts => &["composer_drafts.js"],
        }
    }

    pub const fn budget_bytes(self) -> usize {
        match self {
            ChannelId::Mascot => 128 * 1024,
            ChannelId::Workbench => 48 * 1024,
            ChannelId::ContextMenu => 24 * 1024,
            ChannelId::TypingPolish => 32 * 1024,
            ChannelId::ProjectPartitions => 64 * 1024,
            ChannelId::InlineDiff => 64 * 1024,
            ChannelId::PeriodicPicker => 64 * 1024,
            ChannelId::EffortSlider => 84 * 1024,
            ChannelId::VideoWallpaper => 32 * 1024,
            ChannelId::ContextVial => 48 * 1024,
            ChannelId::BorderBeam => 36 * 1024,
            ChannelId::WorkspaceErgo => 36 * 1024,
            ChannelId::InputHelpers => 28 * 1024,
            ChannelId::TranscriptTools => 48 * 1024,
            ChannelId::TelemetryBar => 84 * 1024,
            ChannelId::HostPerf => 24 * 1024,
            ChannelId::ContextGuard => 20 * 1024,
            ChannelId::ComposerDrafts => 16 * 1024,
        }
    }

    pub const fn default_enabled(self) -> bool {
        match self {
            ChannelId::Mascot
            | ChannelId::Workbench
            | ChannelId::ContextMenu
            | ChannelId::TypingPolish
            | ChannelId::InlineDiff
            | ChannelId::PeriodicPicker
            | ChannelId::EffortSlider
            | ChannelId::WorkspaceErgo
            | ChannelId::InputHelpers
            | ChannelId::TranscriptTools
            | ChannelId::TelemetryBar
            | ChannelId::HostPerf => true,
            ChannelId::ProjectPartitions
            | ChannelId::VideoWallpaper
            | ChannelId::ContextVial
            | ChannelId::BorderBeam
            | ChannelId::ContextGuard
            | ChannelId::ComposerDrafts => false,
        }
    }

    pub fn should_enable(self, config: &Map<String, Value>) -> bool {
        match self {
            ChannelId::Mascot => config
                .get("mascot")
                .and_then(Value::as_str)
                .map(|v| v != "off")
                .unwrap_or(true),
            ChannelId::Workbench => config
                .get("workbenchEnhancer")
                .and_then(Value::as_bool)
                .unwrap_or(true),
            ChannelId::ContextMenu => config
                .get("contextMenu")
                .and_then(Value::as_bool)
                .unwrap_or(true),
            ChannelId::TypingPolish => {
                let caret = config
                    .get("smoothCaret")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                let fade = config
                    .get("streamFade")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                caret || fade
            }
            ChannelId::ProjectPartitions => config
                .get("projectPartitions")
                .and_then(Value::as_bool)
                .unwrap_or(false),
            ChannelId::InlineDiff => config
                .get("inlineDiff")
                .and_then(Value::as_bool)
                .unwrap_or(true),
            ChannelId::PeriodicPicker => config
                .get("periodicPicker")
                .and_then(Value::as_bool)
                .unwrap_or(true),
            ChannelId::EffortSlider => {
                let slider = config
                    .get("effortSlider")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                let mem = config
                    .get("effortMemory")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                slider || mem
            }
            ChannelId::VideoWallpaper => config
                .get("videoWallpaper")
                .and_then(Value::as_bool)
                .unwrap_or(false),
            ChannelId::ContextVial => config
                .get("contextVial")
                .and_then(Value::as_bool)
                .unwrap_or(false),
            ChannelId::BorderBeam => {
                let working = config
                    .get("composerWorkingBeam")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                let halo = config
                    .get("composerQuotaHalo")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                let sidebar = config
                    .get("sidebarRunningBeam")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                working || halo || sidebar
            }
            ChannelId::WorkspaceErgo => {
                let badge = config
                    .get("taskbarBadge")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                let outline = config
                    .get("keepTurnOutline")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                let compact = config
                    .get("compactChat")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                let tint = config
                    .get("userBubbleTint")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                let pin = config
                    .get("pinOverview")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                let focus_guard = config
                    .get("strictInputFocus")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                let limit = config
                    .get("sidebarProjectLimit")
                    .and_then(Value::as_i64)
                    .unwrap_or(0);
                badge || outline || compact || tint || pin || focus_guard || limit != 0
            }
            ChannelId::InputHelpers => {
                let ssh = config
                    .get("sshCommandPaste")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                let drop_big = config
                    .get("largeFileDrop")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                let collapse = config
                    .get("pasteCollapse")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                ssh || drop_big || collapse
            }
            ChannelId::TranscriptTools => {
                let search = config
                    .get("transcriptSearch")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                let export = config
                    .get("markdownExport")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                search || export
            }
            ChannelId::TelemetryBar => config
                .get("telemetryBar")
                .and_then(Value::as_bool)
                .unwrap_or(true),
            ChannelId::HostPerf => {
                let hp = config
                    .get("hostPerf")
                    .and_then(Value::as_bool)
                    .unwrap_or(true);
                let batt = config
                    .get("batterySaver")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                hp || batt
            }
            ChannelId::ContextGuard => config
                .get("contextGuard")
                .and_then(Value::as_bool)
                .unwrap_or(false),
            ChannelId::ComposerDrafts => config
                .get("composerDrafts")
                .and_then(Value::as_bool)
                .unwrap_or(false),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuiltChannel {
    pub id: ChannelId,
    pub file: String,
    pub hash: String,
    pub bytes: usize,
    pub budget_bytes: usize,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ChannelManifest {
    pub channels: BTreeMap<String, BuiltChannel>,
}

/// Deterministic 64-bit FNV-1a hex hash (zero external crates).
pub fn fnv1a_64_hex(bytes: &[u8]) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in bytes {
        hash ^= u64::from(b);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

pub fn channel_dist_path(dist_channels_dir: &Path, id: ChannelId) -> PathBuf {
    dist_channels_dir.join(format!("{}.js", id.file_stem()))
}

pub fn channel_manifest_path(dist_channels_dir: &Path) -> PathBuf {
    dist_channels_dir.join("manifest.json")
}

/// Compiles all present `engine/channels/*` source modules into `dist/channels/*.js`
/// and writes `dist/channels/manifest.json`.
pub fn build_channels(
    src_channels_dir: &Path,
    dist_channels_dir: &Path,
) -> Result<Vec<BuiltChannel>> {
    if !src_channels_dir.is_dir() {
        return Ok(Vec::new());
    }
    fs::create_dir_all(dist_channels_dir)?;
    let mut built = Vec::new();
    let mut manifest = ChannelManifest::default();

    for id in ChannelId::ALL {
        let mut combined = String::new();
        let mut found_any = false;
        for rel in id.source_files() {
            let path = src_channels_dir.join(rel);
            if !path.is_file() {
                continue;
            }
            found_any = true;
            let raw = String::from_utf8(read_bounded_file(&path, MAX_CHANNEL_SOURCE_BYTES)?)?;
            if !combined.is_empty() {
                combined.push('\n');
            }
            combined.push_str(&raw);
        }
        if !found_any {
            continue;
        }
        let bytes = combined.len();
        if bytes > MAX_CHANNEL_BUNDLE_BYTES {
            return Err(format!(
                "Channel '{}' bundle ({bytes} B) exceeds hard limit ({MAX_CHANNEL_BUNDLE_BYTES} B)",
                id.as_str()
            )
            .into());
        }
        let hash = fnv1a_64_hex(combined.as_bytes());
        let wrapped = format!(
            "/* agy-channel:{} hash:{} */\n{}\n",
            id.as_str(),
            hash,
            combined
        );
        let out_file = channel_dist_path(dist_channels_dir, id);
        atomic_write(&out_file, wrapped.as_bytes())?;
        let entry = BuiltChannel {
            id,
            file: format!("{}.js", id.file_stem()),
            hash,
            bytes: wrapped.len(),
            budget_bytes: id.budget_bytes(),
        };
        manifest
            .channels
            .insert(id.as_str().to_string(), entry.clone());
        built.push(entry);
    }

    if !built.is_empty() {
        let manifest_bytes = serde_json::to_vec_pretty(&manifest)?;
        atomic_write(&channel_manifest_path(dist_channels_dir), &manifest_bytes)?;
    }

    Ok(built)
}

/// Reads a compiled channel script and computes its current hash.
pub fn read_compiled_channel(
    dist_channels_dir: &Path,
    id: ChannelId,
) -> Result<Option<(String, String)>> {
    let path = channel_dist_path(dist_channels_dir, id);
    if !path.is_file() {
        return Ok(None);
    }
    let bytes = read_bounded_file(&path, MAX_CHANNEL_BUNDLE_BYTES + 256)?;
    let hash = fnv1a_64_hex(&bytes);
    let source = String::from_utf8(bytes)?;
    Ok(Some((hash, source)))
}

/// Computes a lightweight stamp across all files in `dir` for `--watch-themes` / hot-reload.
pub fn dir_stamp(dir: &Path) -> Vec<(String, SystemTime, u64)> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        if !meta.is_file() {
            continue;
        }
        if let Ok(modified) = meta.modified() {
            out.push((
                entry.file_name().to_string_lossy().into_owned(),
                modified,
                meta.len(),
            ));
        }
    }
    out.sort_by(|a, b| a.0.cmp(&b.0));
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn should_enable_respects_defaults_and_off_toggles() {
        let empty = Map::new();
        assert!(ChannelId::Mascot.should_enable(&empty));
        assert!(ChannelId::Workbench.should_enable(&empty));
        assert!(!ChannelId::ProjectPartitions.should_enable(&empty));
        assert!(!ChannelId::VideoWallpaper.should_enable(&empty));
        assert!(!ChannelId::ContextVial.should_enable(&empty));
        assert!(ChannelId::TelemetryBar.should_enable(&empty));
        assert!(ChannelId::HostPerf.should_enable(&empty));
        assert!(!ChannelId::ContextGuard.should_enable(&empty));
        assert!(!ChannelId::ComposerDrafts.should_enable(&empty));

        let off_cfg = json!({
            "mascot": "off",
            "workbenchEnhancer": false,
            "smoothCaret": false,
            "streamFade": false,
            "projectPartitions": true,
            "videoWallpaper": true,
            "contextVial": true
        });
        let map = off_cfg.as_object().unwrap();
        assert!(!ChannelId::Mascot.should_enable(map));
        assert!(!ChannelId::Workbench.should_enable(map));
        assert!(!ChannelId::TypingPolish.should_enable(map));
        assert!(ChannelId::ProjectPartitions.should_enable(map));
        assert!(ChannelId::VideoWallpaper.should_enable(map));
        assert!(ChannelId::ContextVial.should_enable(map));
    }

    #[test]
    fn build_channels_combines_sources_and_writes_manifest() {
        let root = std::env::temp_dir().join(format!("agy-ch-build-{}", std::process::id()));
        let src = root.join("engine_channels");
        let dist = root.join("dist_channels");
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&src).unwrap();
        fs::write(src.join("mascot_hop.js"), "/* hop */").unwrap();
        fs::write(src.join("mascot_rig.js"), "/* rig */").unwrap();

        let built = build_channels(&src, &dist).unwrap();
        assert_eq!(built.len(), 1);
        assert_eq!(built[0].id, ChannelId::Mascot);
        let (hash, code) = read_compiled_channel(&dist, ChannelId::Mascot)
            .unwrap()
            .unwrap();
        assert!(!hash.is_empty());
        assert!(code.contains("/* hop */"));
        assert!(code.contains("/* rig */"));
        assert!(channel_manifest_path(&dist).is_file());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn all_repo_channels_compile_within_their_byte_budgets() {
        let src = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("engine")
            .join("channels");
        let dist = std::env::temp_dir().join(format!("agy-budget-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dist);
        let built = build_channels(&src, &dist).unwrap();
        assert_eq!(built.len(), ChannelId::ALL.len());
        for ch in &built {
            assert!(
                ch.bytes <= ch.budget_bytes,
                "Channel '{}' ({} B) exceeded budget ({} B)",
                ch.id.as_str(),
                ch.bytes,
                ch.budget_bytes
            );
        }
        let _ = fs::remove_dir_all(&dist);
    }
}
