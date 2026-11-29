//! The deterministic core of a live run (plan M1.3; moved here from `ka-app` for the web
//! viewer, M13.1): it steps the engine, keeps a snapshot every 5 simulated seconds, seeks, and
//! encodes `KAF1` frames. No clock, no thread, no channel: `ka-app`'s `LiveRun` paces it to wall
//! time on the desktop, and `ka-web` drives it from the browser.
//!
//! - `LiveCore` is the deterministic part: it steps the engine, keeps a snapshot every
//!   5 simulated seconds, seeks, and encodes frames. It has no clock and no thread, so tests
//!   drive it directly.
//! - `LiveRun` owns a `LiveCore` on a worker thread and paces it to wall time × speed.
//!   Wall time is allowed here; it never enters `ka-sim` (ADR 0006).
//! - A `FrameSink` takes the frames, which decouples this from Tauri.
//!
//! **Frame format** (`KAF1`, little-endian; `lib/runFrames.ts` decodes it):
//!
//! ```text
//! header   magic "KAF1" [4] | kind u8 (1 = frame) | flags u8 (1 playing, 2 finished)
//!          | frame u32 | t_ms u32 | window_ms u16 (simulated ms since the previous frame)
//!          | speed f32 | p95_ms f32 | rps f32 | error_rate f32 | cost_month f32
//!          | node_count u16 | packet_count u16
//!          | packet_total u32 (hops and events in the window before thinning)
//!          | stale_rate f32 (stale reads over reads so far)
//!          | retried f32 (failed attempts retried so far: not errors)        (52 bytes)
//! node     idx u16 | util % u8 | queue u16 (saturating) | flags u8 (1 down, 2 overloaded)
//! packet   edge idx u16 | type u8 (bits 0-2 the request type, bit 3 async, bit 4 cache
//!          hit at the edge's far end, bit 5 dropped there, bit 6 travels the edge from its
//!          target to its source; hits and drops have travel 0)
//!          | start u16 (ms after the window began) | travel u16 (tenths of a ms)
//! ```
//!
//! Hops and events are thinned separately (a deterministic stride), so drops stay visible.
//!
//! Tiles (p95, rps, error rate) describe the last completed simulated second; cost is per
//! month at the traffic seen so far. Utilisation is measured over the frame's window.

use std::collections::BTreeMap;
use std::sync::Arc;

use ka_core::Design;

use crate::{Compiled, Engine, RunResult};

pub const MAGIC: &[u8; 4] = b"KAF1";
pub const HEADER_BYTES: usize = 52;
pub const NODE_BYTES: usize = 6;
pub const PACKET_BYTES: usize = 7;
/// A snapshot every 5 simulated seconds bounds the re-simulation a seek needs.
pub const SNAPSHOT_EVERY_US: u64 = 5_000_000;
/// At most this many hops and this many hit/drop events per frame (about 3,000 hops a
/// second, ~1,500 on screen at once).
pub const MAX_HOPS_PER_FRAME: usize = 100;
pub const MAX_EVENTS_PER_FRAME: usize = 30;
pub const SPEEDS: [f64; 6] = [0.25, 0.5, 1.0, 2.0, 4.0, 8.0];

pub const FLAG_PLAYING: u8 = 1;
pub const FLAG_FINISHED: u8 = 2;
pub const NODE_DOWN: u8 = 1;
pub const NODE_OVERLOADED: u8 = 2;
pub const PACKET_ASYNC: u8 = 8;
pub const PACKET_HIT: u8 = 16;
pub const PACKET_DROP: u8 = 32;
pub const PACKET_REVERSE: u8 = 64;

/// The deterministic heart of a live run.
pub struct LiveCore {
    engine: Engine,
    /// Engine states at 0, 5, 10… simulated seconds (each taken on first arrival).
    snapshots: BTreeMap<u64, Engine>,
    /// (from node, to node) → design edge index, and whether that runs against the edge.
    edge_of: BTreeMap<(u32, u32), (u16, bool)>,
    /// Busy server-µs per node at the start of the current window.
    prev_busy: Vec<f64>,
    prev_t: u64,
    last_util: Vec<u8>,
    frame_no: u32,
}

impl LiveCore {
    pub fn new(compiled: Arc<Compiled>, design: &Design, seed: u64) -> LiveCore {
        let index: BTreeMap<&str, u32> = compiled
            .nodes
            .iter()
            .enumerate()
            .map(|(i, n)| (n.id.as_str(), i as u32))
            .collect();
        let mut edge_of = BTreeMap::new();
        for (i, e) in design.edges.iter().enumerate() {
            if let (Some(&a), Some(&b)) = (index.get(e.from.as_str()), index.get(e.to.as_str())) {
                edge_of.insert((a, b), (i as u16, false));
            }
        }
        // A hop with no edge its way may travel one backwards (a pull, an answer).
        for (i, e) in design.edges.iter().enumerate() {
            if let (Some(&a), Some(&b)) = (index.get(e.from.as_str()), index.get(e.to.as_str())) {
                edge_of.entry((b, a)).or_insert((i as u16, true));
            }
        }
        let n = compiled.nodes.len();
        let mut engine = Engine::new(compiled, seed);
        engine.set_trace(true);
        let mut snapshots = BTreeMap::new();
        snapshots.insert(0, engine.clone());
        LiveCore {
            engine,
            snapshots,
            edge_of,
            prev_busy: vec![0.0; n],
            prev_t: 0,
            last_util: vec![0; n],
            frame_no: 0,
        }
    }

    pub fn now_us(&self) -> u64 {
        self.engine.now_us()
    }

    pub fn duration_us(&self) -> u64 {
        self.engine.duration_us()
    }

    pub fn finished(&self) -> bool {
        self.engine.finished()
    }

    pub fn result(&self) -> RunResult {
        self.engine.result()
    }

    /// A fingerprint of the engine state, for tests (equal states print equal results).
    pub fn engine(&self) -> &Engine {
        &self.engine
    }

    /// Advance to `t` (µs), keeping a snapshot at every 5 s boundary crossed.
    fn advance(&mut self, t: u64) {
        let mut next = (self.engine.now_us() / SNAPSHOT_EVERY_US + 1) * SNAPSHOT_EVERY_US;
        while next <= t && next <= self.engine.duration_us() {
            self.engine.advance_to(next);
            if !self.snapshots.contains_key(&next) {
                let mut snap = self.engine.clone();
                snap.take_packets();
                self.snapshots.insert(next, snap);
            }
            next += SNAPSHOT_EVERY_US;
        }
        self.engine.advance_to(t);
    }

    /// Advance by `dt_us` simulated µs (0 while paused) and encode a frame. Reaching the
    /// end of the run drains the last requests at once (no one watches the drain).
    pub fn step(&mut self, dt_us: u64, playing: bool, speed: f64) -> Vec<u8> {
        let target = self.engine.now_us() + dt_us;
        self.advance(target);
        if dt_us > 0 && self.engine.now_us() >= self.engine.duration_us() {
            self.engine.run();
        }
        self.frame(playing, speed)
    }

    /// Jump to `t_us`: restore the nearest snapshot at or before it, then re-simulate. The
    /// state is exactly the one playing through would reach (tested).
    pub fn seek(&mut self, t_us: u64) {
        let t = t_us.min(self.engine.duration_us());
        let (_, snap) = self
            .snapshots
            .range(..=t)
            .next_back()
            .expect("the snapshot at 0 is always there");
        self.engine = snap.clone();
        self.advance(t);
        self.engine.take_packets();
        let snap = self.engine.snapshot();
        self.prev_busy = snap.nodes.iter().map(|n| n.busy_us).collect();
        self.prev_t = snap.t_us;
    }

    fn frame(&mut self, playing: bool, speed: f64) -> Vec<u8> {
        let snap = self.engine.snapshot();
        let window_us = snap.t_us.saturating_sub(self.prev_t);
        let packets = self.engine.take_packets();
        let finished = self.engine.finished();
        self.frame_no = self.frame_no.wrapping_add(1);

        let mut out = Vec::with_capacity(
            HEADER_BYTES
                + snap.nodes.len() * NODE_BYTES
                + (MAX_HOPS_PER_FRAME + MAX_EVENTS_PER_FRAME) * PACKET_BYTES,
        );
        out.extend_from_slice(MAGIC);
        out.push(1);
        out.push(
            if playing && !finished {
                FLAG_PLAYING
            } else {
                0
            } | if finished { FLAG_FINISHED } else { 0 },
        );
        out.extend_from_slice(&self.frame_no.to_le_bytes());
        let shown_us = snap.t_us.min(self.engine.duration_us());
        out.extend_from_slice(&((shown_us / 1000) as u32).to_le_bytes());
        out.extend_from_slice(&((window_us / 1000).min(u64::from(u16::MAX)) as u16).to_le_bytes());
        let (p95, rps, err) = match &snap.last_second {
            Some(s) => {
                let done = s.ok + s.errors;
                (
                    s.p95_ms,
                    s.requests,
                    if done > 0.0 { s.errors / done } else { 0.0 },
                )
            }
            None => (0.0, 0.0, 0.0),
        };
        for v in [speed, p95, rps, err, snap.cost_month] {
            out.extend_from_slice(&(v as f32).to_le_bytes());
        }
        out.extend_from_slice(&(snap.nodes.len() as u16).to_le_bytes());
        // Thin hops and events evenly to their caps (a deterministic stride).
        let mapped: Vec<_> = packets
            .iter()
            .filter_map(|p| self.edge_of.get(&(p.from, p.to)).map(|e| (*e, p)))
            .collect();
        let thin = |events: bool, cap: usize| {
            let all: Vec<_> = mapped
                .iter()
                .filter(|(_, p)| (p.hit || p.drop) == events)
                .collect();
            let stride = all.len().div_ceil(cap).max(1);
            all.into_iter().step_by(stride).collect::<Vec<_>>()
        };
        let mut chosen = thin(false, MAX_HOPS_PER_FRAME);
        chosen.extend(thin(true, MAX_EVENTS_PER_FRAME));
        out.extend_from_slice(&(chosen.len() as u16).to_le_bytes());
        out.extend_from_slice(&(mapped.len().min(u32::MAX as usize) as u32).to_le_bytes());
        out.extend_from_slice(&(snap.stale_rate as f32).to_le_bytes());
        out.extend_from_slice(&(snap.retried as f32).to_le_bytes());
        debug_assert_eq!(out.len(), HEADER_BYTES);

        for (i, n) in snap.nodes.iter().enumerate() {
            let util = if window_us > 0 && n.servers > 0.0 {
                let u = (n.busy_us - self.prev_busy[i]) / (n.servers * window_us as f64);
                (u.clamp(0.0, 1.0) * 100.0).round() as u8
            } else {
                self.last_util[i]
            };
            self.last_util[i] = util;
            self.prev_busy[i] = n.busy_us;
            let flags = if n.down { NODE_DOWN } else { 0 }
                | if util >= 95 || n.queue >= 1.0 {
                    NODE_OVERLOADED
                } else {
                    0
                };
            out.extend_from_slice(&(i as u16).to_le_bytes());
            out.push(util);
            out.extend_from_slice(&(n.queue.round().min(f64::from(u16::MAX)) as u16).to_le_bytes());
            out.push(flags);
        }
        let window_start = self.prev_t;
        for ((edge, reverse), p) in chosen {
            let ty = (p.ty.min(7) as u8)
                | if *reverse { PACKET_REVERSE } else { 0 }
                | if p.is_async { PACKET_ASYNC } else { 0 }
                | if p.hit { PACKET_HIT } else { 0 }
                | if p.drop { PACKET_DROP } else { 0 };
            let start_ms =
                (p.start_us.saturating_sub(window_start) / 1000).min(u64::from(u16::MAX));
            let travel = (p.travel_us / 100).min(u64::from(u16::MAX));
            out.extend_from_slice(&edge.to_le_bytes());
            out.push(ty);
            out.extend_from_slice(&(start_ms as u16).to_le_bytes());
            out.extend_from_slice(&(travel as u16).to_le_bytes());
        }
        self.prev_t = snap.t_us;
        out
    }
}
