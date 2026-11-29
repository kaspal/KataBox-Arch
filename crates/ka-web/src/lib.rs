//! KataBox Arch in the browser (M13): the simulator compiled to `wasm32-unknown-unknown` for the
//! read-only web viewer. No file system, no clock, no threads: the page drives time.
//!
//! - [`registry_json`]: the component registry (the viewer and the desktop read the same data).
//! - [`parse_design`]: a shared or downloaded design, read strictly (the `.kbarch` parser with its
//!   migrations, unknown fields refused, `validate`), capped at [`MAX_DESIGN_BYTES`] and
//!   [`MAX_NODES`] because the input comes from a link anyone can make.
//! - [`Viewer`]: a Sandbox live run (the desktop's presets and seed), stepped by the page; its
//!   frames are the desktop's `KAF1` frames, so the desktop's decoder and packet layer draw them.

use std::sync::Arc;

use ka_core::{Design, Registry};
use ka_sim::live::LiveCore;
use ka_sim::sandbox::{SANDBOX_SEED, SandboxPreset, sandbox_scenario};
use ka_sim::{SimOptions, compile};
use wasm_bindgen::prelude::*;

/// The largest design the viewer reads (a share link decompresses to at most this).
pub const MAX_DESIGN_BYTES: usize = 256 * 1024;
/// The most cards a shared design may have.
pub const MAX_NODES: usize = 150;

fn registry() -> Registry {
    ka_core::registry::registry()
}

/// The simulator's registry as JSON.
#[wasm_bindgen]
pub fn registry_json() -> String {
    serde_json::to_string(&registry()).unwrap_or_default()
}

/// Read a design from untrusted bytes: size cap, strict parse (older formats migrate, newer
/// ones and unknown fields are refused), validation, node cap.
pub fn read_design(bytes: &[u8]) -> Result<Design, String> {
    if bytes.len() > MAX_DESIGN_BYTES {
        return Err(format!("too_large: over {} KiB", MAX_DESIGN_BYTES / 1024));
    }
    let design = ka_core::kbarch::parse(bytes, &registry()).map_err(|e| {
        let code = match e.kind {
            ka_core::kbarch::KbarchErrorKind::NewerFileSchema => "newer_file_schema",
            ka_core::kbarch::KbarchErrorKind::InvalidDesign => "invalid_design",
            _ => "invalid_file",
        };
        format!("{code}: {}", e.message)
    })?;
    if design.nodes.len() > MAX_NODES {
        return Err(format!("too_many_nodes: more than {MAX_NODES} cards"));
    }
    Ok(design)
}

/// [`read_design`] for the page: the design's canonical JSON, or an error whose message starts
/// with a stable code (`too_large`, `invalid_file`, `newer_file_schema`, `invalid_design`,
/// `too_many_nodes`).
#[wasm_bindgen]
pub fn parse_design(bytes: &[u8]) -> Result<String, JsError> {
    let design = read_design(bytes).map_err(|e| JsError::new(&e))?;
    serde_json::to_string(&design).map_err(|e| JsError::new(&e.to_string()))
}

/// The canonical `.kbarch` bytes of a design (what the desktop's Save writes): "Download".
#[wasm_bindgen]
pub fn kbarch_bytes(design_json: &str) -> Result<Vec<u8>, JsError> {
    let design = read_design(design_json.as_bytes()).map_err(|e| JsError::new(&e))?;
    ka_core::kbarch::to_bytes(&design, &registry()).map_err(|e| JsError::new(&e.message))
}

fn preset(name: &str) -> Option<SandboxPreset> {
    serde_json::from_value(serde_json::Value::String(name.into())).ok()
}

/// A Sandbox live run of one design, stepped by the page.
#[wasm_bindgen]
pub struct Viewer {
    core: LiveCore,
    nodes: Vec<String>,
    edges: Vec<String>,
    request_types: Vec<String>,
    sample_factor: f64,
    /// The preset's chaos (the Kill a node preset), for the timeline.
    chaos_json: String,
}

impl Viewer {
    /// Native constructor (tests and the parity check).
    pub fn start(design: &Design, preset_name: &str) -> Result<Viewer, String> {
        let registry = registry();
        let preset = preset(preset_name).ok_or_else(|| format!("unknown preset {preset_name}"))?;
        let scenario = sandbox_scenario(design, &registry, preset).map_err(|e| e.to_string())?;
        let compiled = compile(design, &registry, &scenario, &SimOptions::default())
            .map_err(|e| e.to_string())?;
        let nodes = compiled.nodes.iter().map(|n| n.id.clone()).collect();
        let edges = design.edges.iter().map(|e| e.id.clone()).collect();
        let request_types = compiled.types.iter().map(|t| t.def.id.clone()).collect();
        let sample_factor = compiled.sample;
        let chaos_json = serde_json::to_string(&scenario.chaos).unwrap_or_else(|_| "[]".into());
        Ok(Viewer {
            core: LiveCore::new(Arc::new(compiled), design, SANDBOX_SEED),
            nodes,
            edges,
            request_types,
            sample_factor,
            chaos_json,
        })
    }
}

#[wasm_bindgen]
impl Viewer {
    /// `design_json` as `parse_design` returns it; `preset` is `normal`, `spike` or `kill_node`.
    #[wasm_bindgen(constructor)]
    pub fn new(design_json: &str, preset: &str) -> Result<Viewer, JsError> {
        let design = read_design(design_json.as_bytes()).map_err(|e| JsError::new(&e))?;
        Viewer::start(&design, preset).map_err(|e| JsError::new(&e))
    }

    /// Advance `dt_us` simulated µs (0 while paused) and return one `KAF1` frame.
    pub fn step(&mut self, dt_us: f64, playing: bool, speed: f64) -> Vec<u8> {
        self.core.step(dt_us.max(0.0) as u64, playing, speed)
    }

    /// Jump to `t_us` (exactly the state playing through reaches).
    pub fn seek(&mut self, t_us: f64) {
        self.core.seek(t_us.max(0.0) as u64);
    }

    pub fn now_us(&self) -> f64 {
        self.core.now_us() as f64
    }

    pub fn duration_us(&self) -> f64 {
        self.core.duration_us() as f64
    }

    pub fn finished(&self) -> bool {
        self.core.finished()
    }

    /// Node ids in frame order (a frame's node index is a position here).
    pub fn nodes_json(&self) -> String {
        serde_json::to_string(&self.nodes).unwrap_or_default()
    }

    /// Edge ids in design order (a packet's edge index).
    pub fn edges_json(&self) -> String {
        serde_json::to_string(&self.edges).unwrap_or_default()
    }

    pub fn request_types_json(&self) -> String {
        serde_json::to_string(&self.request_types).unwrap_or_default()
    }

    /// The share of requests simulated (1 = all).
    pub fn sample_factor(&self) -> f64 {
        self.sample_factor
    }

    pub fn chaos_json(&self) -> String {
        self.chaos_json.clone()
    }

    /// The run's results so far, as JSON.
    pub fn result_json(&self) -> String {
        serde_json::to_string(&self.core.result()).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(name: &str) -> Vec<u8> {
        std::fs::read(
            std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../content/samples/hello-traffic")
                .join(name),
        )
        .unwrap()
    }

    #[test]
    fn shared_designs_are_read_strictly() {
        let good = sample("one-server.kbarch");
        let d = read_design(&good).unwrap();
        assert!(!d.nodes.is_empty());
        assert!(
            read_design(&vec![b' '; MAX_DESIGN_BYTES + 1])
                .unwrap_err()
                .starts_with("too_large")
        );
        assert!(
            read_design(b"not json")
                .unwrap_err()
                .starts_with("invalid_file")
        );
        let mut v: serde_json::Value = serde_json::from_slice(&good).unwrap();
        v["schema_version"] = 99.into();
        assert!(
            read_design(v.to_string().as_bytes())
                .unwrap_err()
                .starts_with("newer_file_schema")
        );
        let mut v: serde_json::Value = serde_json::from_slice(&good).unwrap();
        v["surprise"] = true.into();
        assert!(
            read_design(v.to_string().as_bytes())
                .unwrap_err()
                .starts_with("invalid_file")
        );
        // 151 cards.
        let mut v: serde_json::Value = serde_json::from_slice(&good).unwrap();
        let first = v["nodes"][0].clone();
        let nodes: Vec<serde_json::Value> = (0..151)
            .map(|i| {
                let mut n = first.clone();
                n["id"] = format!("n{i}").into();
                n
            })
            .collect();
        v["nodes"] = nodes.into();
        v["edges"] = serde_json::Value::Array(vec![]);
        let e = read_design(v.to_string().as_bytes()).unwrap_err();
        assert!(
            e.starts_with("too_many_nodes") || e.starts_with("invalid_design"),
            "{e}"
        );
    }

    fn fnv(bytes: &[u8]) -> u64 {
        bytes.iter().fold(0xcbf2_9ce4_8422_2325u64, |h, b| {
            (h ^ u64::from(*b)).wrapping_mul(0x0000_0100_0000_01b3)
        })
    }

    /// M13.5 parity: the frames of a fixed schedule, hashed natively and written as a fixture;
    /// the web test runs the same schedule on the built wasm and must get the same hash.
    /// `KA_UPDATE_GOLDENS=1` rewrites it; otherwise the fixture must match.
    #[test]
    fn the_parity_fixture_matches_the_native_frames() {
        let design = String::from_utf8(sample("two-servers.kbarch")).unwrap();
        let d = read_design(design.as_bytes()).unwrap();
        let mut v = Viewer::start(&d, "spike").unwrap();
        v.seek(1_000_000.0);
        let mut all = Vec::new();
        for _ in 0..60 {
            all.extend(v.step(33_333.0, true, 1.0));
        }
        let fixture = serde_json::json!({
            "design": serde_json::to_string(&d).unwrap(),
            "preset": "spike",
            "seek_us": 1_000_000,
            "steps": 60,
            "dt_us": 33_333,
            "fnv": format!("{:016x}", fnv(&all)),
        });
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../apps/web/src/test/fixtures/parity.json");
        let want = serde_json::to_string_pretty(&fixture).unwrap()
            + "
";
        if std::env::var_os("KA_UPDATE_GOLDENS").is_some() {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, &want).unwrap();
        }
        let got = std::fs::read_to_string(&path).unwrap_or_default().replace(
            "
", "
",
        );
        assert_eq!(
            got, want,
            "parity.json is stale: KA_UPDATE_GOLDENS=1 cargo test -p ka-web"
        );
    }

    #[test]
    fn the_viewer_plays_the_desktop_sandbox_run() {
        let d = read_design(&sample("one-server.kbarch")).unwrap();
        let mut v = Viewer::start(&d, "normal").unwrap();
        let f = v.step(100_000.0, true, 1.0);
        assert_eq!(&f[..4], b"KAF1");
        assert_eq!(v.now_us(), 100_000.0);
        // Same seed and core as the desktop's live run: the frame equals the desktop's.
        let registry = registry();
        let scenario = sandbox_scenario(&d, &registry, SandboxPreset::Normal).unwrap();
        let compiled = compile(&d, &registry, &scenario, &SimOptions::default()).unwrap();
        let mut native = LiveCore::new(Arc::new(compiled), &d, SANDBOX_SEED);
        assert_eq!(native.step(100_000, true, 1.0), f);
        assert!(Viewer::start(&d, "chaos").is_err());
    }
}
