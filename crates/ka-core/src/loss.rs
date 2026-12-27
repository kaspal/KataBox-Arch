//! What "this part is gone" means for each kind of card (ADR 0041). The review switches parts
//! off and measures what happens; this says, as data, which cards can be switched off whole,
//! which lose one of several copies, and which are left out, with the reason.
//!
//! It also says who shares traffic out by itself, for the question about a missing load
//! balancer.

use serde::{Deserialize, Serialize};

use crate::design::{Node, PropValue};
use crate::registry::{ComponentKind, Registry};

/// Why a card is never switched off by the review.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum LeftOut {
    /// The people and devices that use the system.
    Client,
    /// Somebody else runs it on many machines: the user can't add a second one.
    Provider,
    /// One card stands for a cluster that keeps its own copies, and the simulator has no honest
    /// picture of one of its machines dying.
    OwnCopies,
    /// No request goes through it, so its loss shows in no number.
    NotOnThePath,
}

/// How a card is lost.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Losing {
    /// It exists once: the whole card dies.
    Whole,
    /// It stands for this many copies: one of them dies.
    OneOf(u32),
    LeftOut(LeftOut),
}

/// The setting that says how many copies a card stands for.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Copies {
    /// The card is one machine; a second one is a second card.
    One,
    /// `instances` (an autoscaled card starts with its policy's minimum).
    Instances,
    /// A cache's `nodes`: each holds a part of the keys.
    Nodes,
    /// The kind keeps copies of its own while this setting is at least this much; under it, the
    /// card is alone.
    Own(&'static str, f64),
    Left(LeftOut),
}

fn copies_of(kind: ComponentKind) -> Copies {
    use ComponentKind as K;
    match kind {
        K::Client => Copies::Left(LeftOut::Client),
        // Names, edge caches, object storage, functions and other companies' APIs: the provider
        // runs them on many machines in many places. (A lake table is files in such a storage.)
        K::Dns | K::Cdn | K::Object | K::Lakehouse | K::Serverless | K::External => {
            Copies::Left(LeftOut::Provider)
        }
        // Brokers: one card is a cluster (or a hosted service) that writes each message to
        // several machines, and it has no setting for them.
        K::Queue | K::Stream | K::Pubsub | K::Dlq => Copies::Left(LeftOut::OwnCopies),
        // Data stores that say how many copies of each record they keep.
        K::Nosql => Copies::Own("replication_factor", 2.0),
        K::Search => Copies::Own("replicas", 1.0),
        K::Scheduler | K::Autoscale | K::Metrics | K::Logs | K::Tracing | K::Config => {
            Copies::Left(LeftOut::NotOnThePath)
        }
        K::Cache => Copies::Nodes,
        K::Sql | K::Vector | K::Ratelimit => Copies::One,
        K::Waf
        | K::Lb
        | K::Gateway
        | K::Ws
        | K::Idp
        | K::App
        | K::Micro
        | K::Worker
        | K::Infer
        | K::Batch
        | K::Media
        | K::Coord
        | K::Warehouse
        | K::Tsdb
        | K::Dbproxy
        | K::Graph
        | K::Streamproc
        | K::Mqtt
        | K::Connector => Copies::Instances,
    }
}

/// A number the card sets, or its product's or kind's default.
fn number(registry: &Registry, n: &Node, key: &str) -> Option<f64> {
    let spec = registry.kind(n.kind);
    let own = n.props.get(key).or_else(|| {
        spec.flavour(n.flavour)
            .and_then(|f| f.overrides.iter().find(|o| o.key == key))
            .map(|o| &o.value)
    });
    match own.or_else(|| spec.prop(key).map(|p| &p.default)) {
        Some(PropValue::Number(v)) => Some(*v),
        _ => None,
    }
}

/// How `node` is lost. `instances` is how many copies it runs with at the start (the compiled
/// design knows an autoscaled card's).
pub fn losing(registry: &Registry, node: &Node, instances: f64) -> Losing {
    // A model behind another company's API is theirs, like any outside service.
    if node.kind == ComponentKind::Infer
        && registry
            .kind(node.kind)
            .flavour(node.flavour)
            .is_some_and(|f| f.hidden_props.iter().any(|p| p == "instances"))
    {
        return Losing::LeftOut(LeftOut::Provider);
    }
    let of = |v: f64| {
        if v >= 2.0 {
            Losing::OneOf(v.round() as u32)
        } else {
            Losing::Whole
        }
    };
    match copies_of(node.kind) {
        Copies::One => Losing::Whole,
        Copies::Instances => of(instances),
        Copies::Nodes => of(number(registry, node, "nodes").unwrap_or(1.0)),
        Copies::Own(key, from) => {
            if number(registry, node, key).unwrap_or(0.0) >= from {
                Losing::LeftOut(LeftOut::OwnCopies)
            } else {
                Losing::Whole
            }
        }
        Copies::Left(why) => Losing::LeftOut(why),
    }
}

/// What a kind does with the traffic clients send it, for the question "what spreads the
/// traffic?".
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Front {
    /// It shares requests out: a balancer, or a service that runs on many machines behind one
    /// address.
    Spreads,
    /// Servers: with several of them, somebody has to choose one for each request.
    Server,
    /// Requests pass through it to the next card.
    Passes,
    /// Clients don't send requests here, or the question doesn't fit.
    Other,
}

pub fn front(kind: ComponentKind) -> Front {
    use ComponentKind as K;
    match kind {
        K::Lb
        | K::Dns
        | K::Cdn
        | K::Gateway
        | K::Ws
        | K::Serverless
        | K::External
        | K::Object
        | K::Idp
        | K::Mqtt
        | K::Queue
        | K::Stream
        | K::Pubsub => Front::Spreads,
        K::App | K::Micro => Front::Server,
        K::Waf | K::Ratelimit => Front::Passes,
        _ => Front::Other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::design::Point;
    use crate::registry::{Flavour, registry};
    use std::collections::BTreeMap;

    fn node(kind: ComponentKind, flavour: Option<Flavour>, props: &[(&str, f64)]) -> Node {
        Node {
            id: "n".into(),
            kind,
            flavour: flavour.unwrap_or(registry().kind(kind).default_flavour),
            label: String::new(),
            position: Point { x: 0.0, y: 0.0 },
            props: props
                .iter()
                .map(|(k, v)| ((*k).to_owned(), PropValue::Number(*v)))
                .collect::<BTreeMap<_, _>>(),
            group_id: None,
        }
    }

    #[test]
    fn a_card_with_an_instances_setting_is_never_taken_for_one_machine() {
        for k in ComponentKind::ALL {
            let has = registry().kind(k).prop("instances").is_some();
            assert_eq!(copies_of(k) == Copies::Instances, has, "{}", k.id());
        }
    }

    #[test]
    fn alone_with_copies_or_left_out() {
        use ComponentKind as K;
        let r = registry();
        let l = |n: &Node, i: f64| losing(&r, n, i);
        assert_eq!(l(&node(K::Lb, None, &[]), 1.0), Losing::Whole);
        assert_eq!(l(&node(K::App, None, &[]), 8.0), Losing::OneOf(8));
        assert_eq!(l(&node(K::Sql, None, &[]), 1.0), Losing::Whole);
        assert_eq!(l(&node(K::Cache, None, &[]), 1.0), Losing::Whole);
        assert_eq!(
            l(&node(K::Cache, None, &[("nodes", 3.0)]), 1.0),
            Losing::OneOf(3)
        );
        assert_eq!(
            l(&node(K::Nosql, None, &[]), 1.0),
            Losing::LeftOut(LeftOut::OwnCopies)
        );
        assert_eq!(
            l(&node(K::Nosql, None, &[("replication_factor", 1.0)]), 1.0),
            Losing::Whole
        );
        assert_eq!(
            l(&node(K::Search, None, &[("replicas", 0.0)]), 1.0),
            Losing::Whole
        );
        // A model on your own machines is yours; one behind an API is not.
        assert_eq!(
            l(&node(K::Infer, Some(Flavour::ClaudeApi), &[]), 2.0),
            Losing::LeftOut(LeftOut::Provider)
        );
        assert_eq!(
            l(&node(K::Infer, Some(Flavour::Vllm), &[]), 2.0),
            Losing::OneOf(2)
        );
    }

    #[test]
    fn the_kinds_that_spread_by_themselves() {
        use ComponentKind as K;
        for k in [K::Lb, K::Dns, K::Cdn, K::Gateway, K::Serverless] {
            assert_eq!(front(k), Front::Spreads, "{}", k.id());
        }
        assert_eq!(front(K::App), Front::Server);
        assert_eq!(front(K::Waf), Front::Passes);
    }
}
