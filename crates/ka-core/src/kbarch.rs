//! The `.kbarch` format (ADR 0003), without the file system: parse (strict: `schema_version`
//! newer than this build is refused, older is migrated step by step, unknown fields are refused,
//! then [`crate::validate`]) and the canonical bytes. Moved here from `ka-app` for the web viewer
//! (M13.2), which reads shared designs in the browser; `ka-app` adds the size-capped file reads
//! and the atomic writes, and maps [`KbarchError`] to its error codes.

use serde_json::Value;

use crate::{Design, Registry, SCHEMA_VERSION, validate};

/// What went wrong reading or writing a design.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KbarchErrorKind {
    InvalidFile,
    NewerFileSchema,
    InvalidDesign,
    InvalidInput,
    Internal,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KbarchError {
    pub kind: KbarchErrorKind,
    pub message: String,
}

impl KbarchError {
    pub fn new(kind: KbarchErrorKind, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
        }
    }
}

impl std::fmt::Display for KbarchError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}: {}", self.kind, self.message)
    }
}

type Result<T> = std::result::Result<T, KbarchError>;

fn invalid_file(msg: impl std::fmt::Display) -> KbarchError {
    KbarchError::new(
        KbarchErrorKind::InvalidFile,
        format!("not a valid .kbarch file: {msg}"),
    )
}

/// Refuse a design with issues, naming the first few.
pub fn check(design: &Design, registry: &Registry) -> Result<()> {
    let issues = validate(design, registry);
    if issues.is_empty() {
        return Ok(());
    }
    let first: Vec<String> = issues
        .iter()
        .take(5)
        .map(|i| {
            let code = serde_json::to_value(i.code)
                .ok()
                .and_then(|v| v.as_str().map(str::to_owned));
            format!("{} ({})", code.unwrap_or_default(), i.ids.join(", "))
        })
        .collect();
    Err(KbarchError::new(
        KbarchErrorKind::InvalidDesign,
        format!("{} issue(s): {}", issues.len(), first.join("; ")),
    ))
}

/// Parse and validate a file's bytes.
pub fn parse(bytes: &[u8], registry: &Registry) -> Result<Design> {
    let value: Value = serde_json::from_slice(bytes).map_err(invalid_file)?;
    let version = value
        .get("schema_version")
        .and_then(Value::as_u64)
        .ok_or_else(|| invalid_file("missing schema_version"))?;
    if version > u64::from(SCHEMA_VERSION) {
        return Err(KbarchError::new(
            KbarchErrorKind::NewerFileSchema,
            format!("the file is format v{version}; this app reads up to v{SCHEMA_VERSION}"),
        ));
    }
    let value = migrate(value, version, registry)?;
    let design: Design = serde_json::from_value(value).map_err(invalid_file)?;
    check(&design, registry)?;
    Ok(design)
}

/// Bring an older file up to [`SCHEMA_VERSION`]. Each format change adds a step here (and
/// a test with a file of the old version).
fn migrate(mut value: Value, version: u64, registry: &Registry) -> Result<Value> {
    let mut at = version;
    if at == 1 {
        value = v1_to_v2(value);
        at = 2;
    }
    if at == 2 {
        value = v2_to_v3(value, registry);
        at = 3;
    }
    if at == 3 {
        value = v3_to_v4(value);
        at = 4;
    }
    match at {
        4 => Ok(value),
        v => Err(invalid_file(format!("unknown schema_version {v}"))),
    }
}

/// v3 → v4 (M8): zones may carry `region_tag` and `mesh`, both optional, so a v3 file is a
/// valid v4 file once its version says so.
fn v3_to_v4(mut value: Value) -> Value {
    if let Some(obj) = value.as_object_mut() {
        obj.insert("schema_version".into(), Value::from(4));
    }
    value
}

/// The M0 placeholder defaults that differ from today's calibrated ones (commit 6f0267c,
/// before M1.2): (kind, flavour or "" for any, prop, value). Before v3 every card stored
/// every default, so a card holding exactly one of these got it from the app, not the user.
/// Every other M0 default equals today's and is dropped by the "equals the default" rule.
pub const PLACEHOLDERS_V1: &[(&str, &str, &str, f64)] = &[
    ("cache", "", "service_ms", 0.5),
    ("app", "django", "concurrency", 64.0),
    ("sql", "mysql", "concurrency", 100.0),
    ("worker", "sidekiq", "concurrency", 8.0),
    ("serverless", "cloud_run", "concurrency_limit", 1000.0),
];

/// v2 → v3 (ADR 0003): cards keep only the props the user set.
/// - LB `algorithm = "ip_hash"` becomes `"key_hash"` (the same behaviour, renamed);
/// - a prop equal to its flavour's current default is dropped (no change in behaviour);
/// - a prop equal to an M0 placeholder default is dropped, so the card picks up the
///   calibrated value;
/// - autoscaling wrappers' policies are thinned the same way.
///
/// Unknown kinds, flavours or props are left for the strict parse to refuse.
fn v2_to_v3(mut value: Value, registry: &Registry) -> Value {
    let Some(obj) = value.as_object_mut() else {
        return value;
    };
    obj.insert("schema_version".into(), Value::from(3));
    let parse = |v: Option<&Value>| v.and_then(|v| v.as_str()).map(str::to_owned);
    let thin = |kind: &str, flavour: &str, props: &mut serde_json::Map<String, Value>| {
        let Ok(k) = serde_json::from_value::<crate::ComponentKind>(Value::from(kind)) else {
            return;
        };
        let flav = serde_json::from_value::<crate::Flavour>(Value::from(flavour)).ok();
        let spec = registry.kind(k);
        if kind == "lb" && props.get("algorithm").and_then(Value::as_str) == Some("ip_hash") {
            props.insert("algorithm".into(), Value::from("key_hash"));
        }
        props.retain(|key, v| {
            let v: &Value = v;
            let current = flav
                .and_then(|f| spec.flavour(f))
                .and_then(|f| f.overrides.iter().find(|o| &o.key == key))
                .map(|o| o.value.clone())
                .or_else(|| spec.prop(key).map(|p| p.default.clone()));
            let same = |d: &crate::PropValue| match (d, v) {
                (crate::PropValue::Number(a), Value::Number(b)) => b.as_f64() == Some(*a),
                (crate::PropValue::Bool(a), Value::Bool(b)) => a == b,
                (crate::PropValue::Text(a), Value::String(b)) => a == b,
                _ => false,
            };
            if current.as_ref().is_some_and(same) {
                return false;
            }
            let placeholder = PLACEHOLDERS_V1.iter().any(|(pk, pf, pp, pv)| {
                *pk == kind
                    && (pf.is_empty() || *pf == flavour)
                    && pp == key
                    && v.as_f64() == Some(*pv)
            });
            !placeholder
        });
    };
    if let Some(nodes) = obj.get_mut("nodes").and_then(Value::as_array_mut) {
        for n in nodes {
            let (Some(kind), Some(flavour)) = (parse(n.get("kind")), parse(n.get("flavour")))
            else {
                continue;
            };
            if let Some(props) = n.get_mut("props").and_then(Value::as_object_mut) {
                thin(&kind, &flavour, props);
            }
        }
    }
    if let Some(groups) = obj.get_mut("groups").and_then(Value::as_array_mut) {
        for g in groups {
            let Some(scaling) = g.get_mut("scaling").and_then(Value::as_object_mut) else {
                continue;
            };
            let Some(flavour) = parse(scaling.get("flavour")) else {
                continue;
            };
            if let Some(props) = scaling.get_mut("props").and_then(Value::as_object_mut) {
                thin("autoscale", &flavour, props);
            }
        }
    }
    value
}

/// Props removed from the registry in v2, by kind: SQL read replicas are cards now, and
/// a CDN's hit rate is computed from its TTL and the traffic's key skew.
const REMOVED_IN_V2: &[(&str, &str)] = &[("sql", "read_replicas"), ("cdn", "hit_rate")];

/// The card size the canvas draws, for sizing migrated autoscaling wrappers.
pub const CARD: (f64, f64) = (208.0, 64.0);
pub const WRAP_PAD: f64 = 32.0;

/// v1 → v2 (ADR 0003, ADR 0004 F2):
/// - each Autoscaling card becomes an Autoscale wrapper around the compute cards it was
///   wired to (or a default frame at its own position), keeping its flavour and props;
///   its edges are dropped, and the wrapped cards join the wrapper;
/// - the props removed in v2 are dropped.
///
/// Works on the raw JSON, so anything unexpected is left for the strict parse to refuse.
fn v1_to_v2(mut value: Value) -> Value {
    let num = |v: &Value, k: &str| v.get(k).and_then(Value::as_f64).unwrap_or(0.0);
    let Some(obj) = value.as_object_mut() else {
        return value;
    };
    obj.insert("schema_version".into(), Value::from(2));

    let nodes = obj
        .get("nodes")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let edges = obj
        .get("edges")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let is_autoscale = |n: &Value| n.get("kind").and_then(Value::as_str) == Some("autoscale");
    let scalers: Vec<&Value> = nodes.iter().filter(|n| is_autoscale(n)).collect();
    let id_of = |v: &Value| {
        v.get("id")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_owned()
    };
    let scaler_ids: Vec<String> = scalers.iter().map(|n| id_of(n)).collect();

    let mut new_groups = Vec::new();
    let mut joins: Vec<(String, String)> = Vec::new(); // (card id, wrapper id)
    for s in &scalers {
        let sid = id_of(s);
        let targets: Vec<&Value> = edges
            .iter()
            .filter(|e| e.get("from").and_then(Value::as_str) == Some(sid.as_str()))
            .filter_map(|e| e.get("to").and_then(Value::as_str))
            .filter_map(|to| nodes.iter().find(|n| id_of(n) == to && !is_autoscale(n)))
            .collect();
        let pos = s.get("position").cloned().unwrap_or(Value::Null);
        let (position, size) = if targets.is_empty() {
            (pos.clone(), serde_json::json!({ "w": 360, "h": 240 }))
        } else {
            let xs = targets.iter().map(|t| num(&t["position"], "x"));
            let ys = targets.iter().map(|t| num(&t["position"], "y"));
            let (x0, y0) = (
                xs.clone().fold(f64::INFINITY, f64::min),
                ys.clone().fold(f64::INFINITY, f64::min),
            );
            let (x1, y1) = (
                xs.fold(f64::NEG_INFINITY, f64::max) + CARD.0,
                ys.fold(f64::NEG_INFINITY, f64::max) + CARD.1,
            );
            (
                serde_json::json!({ "x": x0 - WRAP_PAD, "y": y0 - WRAP_PAD }),
                serde_json::json!({ "w": x1 - x0 + 2.0 * WRAP_PAD, "h": y1 - y0 + 2.0 * WRAP_PAD }),
            )
        };
        let parent = targets
            .first()
            .and_then(|t| t.get("group_id").cloned())
            .or_else(|| s.get("group_id").cloned())
            .unwrap_or(Value::Null);
        for t in &targets {
            joins.push((id_of(t), sid.clone()));
        }
        new_groups.push(serde_json::json!({
            "id": sid,
            "kind": "autoscale",
            "label": s.get("label").cloned().unwrap_or(Value::from("")),
            "position": position,
            "size": size,
            "parent_id": parent,
            "scaling": {
                "flavour": s.get("flavour").cloned().unwrap_or(Value::Null),
                "props": s.get("props").cloned().unwrap_or(serde_json::json!({})),
            },
        }));
    }

    let kept_nodes: Vec<Value> = nodes
        .into_iter()
        .filter(|n| !is_autoscale(n))
        .map(|mut n| {
            let id = id_of(&n);
            let kind = n
                .get("kind")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_owned();
            if let Some(props) = n.get_mut("props").and_then(Value::as_object_mut) {
                for (k, prop) in REMOVED_IN_V2 {
                    if *k == kind {
                        props.remove(*prop);
                    }
                }
            }
            if let Some((_, wrapper)) = joins.iter().find(|(card, _)| *card == id) {
                n["group_id"] = Value::from(wrapper.clone());
            }
            n
        })
        .collect();
    let kept_edges: Vec<Value> = edges
        .into_iter()
        .filter(|e| {
            let touches = |k: &str| {
                e.get(k)
                    .and_then(Value::as_str)
                    .is_some_and(|id| scaler_ids.iter().any(|s| s == id))
            };
            !touches("from") && !touches("to")
        })
        .collect();
    obj.insert("nodes".into(), Value::from(kept_nodes));
    obj.insert("edges".into(), Value::from(kept_edges));
    if let Some(groups) = obj.get_mut("groups").and_then(Value::as_array_mut) {
        groups.extend(new_groups);
    }
    value
}

/// The bytes written for a design: validated, pretty JSON, a final newline. The same
/// design always gives the same bytes.
pub fn to_bytes(design: &Design, registry: &Registry) -> Result<Vec<u8>> {
    check(design, registry)?;
    if design.schema_version != SCHEMA_VERSION {
        return Err(KbarchError::new(
            KbarchErrorKind::InvalidInput,
            format!("schema_version must be {SCHEMA_VERSION}"),
        ));
    }
    let mut out = serde_json::to_vec_pretty(design)
        .map_err(|e| KbarchError::new(KbarchErrorKind::Internal, e.to_string()))?;
    out.push(b'\n');
    Ok(out)
}
