//! Sending a request until it gives valid output (plan §2.4): send, parse and validate; on a
//! failure send one repair turn with the validator's messages; then give up with `InvalidOutput`.
//! Every step can be cancelled from the UI.

use crate::contract::{AiOutput, Ctx, parse, schema_text};
use crate::error::{ReviewError, snippet};
use crate::provider::{Msg, Provider, Request, Response, Role, Usage};
use tokio::sync::watch;

/// The UI's Cancel. Dropping the sender never cancels.
pub fn cancel_pair() -> (watch::Sender<bool>, watch::Receiver<bool>) {
    watch::channel(false)
}

/// A validated answer and the tokens every attempt spent (repairs included; plan D5).
#[derive(Clone, PartialEq, Debug)]
pub struct Outcome {
    pub output: AiOutput,
    pub usage: Usage,
    /// The model's final text (stored for follow-up threads; it's the model's, not the user's).
    pub text: String,
    pub repaired: bool,
}

async fn cancelled(cancel: &mut watch::Receiver<bool>) {
    if cancel.wait_for(|c| *c).await.is_err() {
        std::future::pending::<()>().await;
    }
}

async fn send(
    p: &dyn Provider,
    req: &Request,
    cancel: &mut watch::Receiver<bool>,
) -> Result<Response, ReviewError> {
    if *cancel.borrow() {
        return Err(ReviewError::Cancelled);
    }
    tokio::select! {
        r = p.complete(req) => r,
        _ = cancelled(cancel) => Err(ReviewError::Cancelled),
    }
}

/// The repair turn: the model's own answer back, and what was wrong with it.
pub fn repair_request(req: &Request, bad_text: &str, errs: &[String]) -> Request {
    let mut r = req.clone();
    r.messages.push(Msg {
        role: Role::Assistant,
        text: if bad_text.trim().is_empty() {
            "{}".into()
        } else {
            bad_text.to_string()
        },
    });
    let list = errs
        .iter()
        .map(|e| format!("- {e}"))
        .collect::<Vec<_>>()
        .join("\n");
    r.messages.push(Msg {
        role: Role::User,
        text: format!("That answer did not pass validation:\n{list}\n\nReply again with one corrected JSON object only, matching this schema:\n{}", schema_text(req.feature)),
    });
    r
}

/// Sends `req` and returns validated output, repairing once.
pub async fn complete_validated(
    p: &dyn Provider,
    req: &Request,
    ctx: &Ctx,
    mut cancel: watch::Receiver<bool>,
) -> Result<Outcome, ReviewError> {
    let first = send(p, req, &mut cancel).await?;
    let mut usage = first.usage;
    match parse(req.feature, &first.text, ctx) {
        Ok(output) => Ok(Outcome {
            output,
            usage,
            text: first.text,
            repaired: false,
        }),
        Err(errs) => {
            let again = send(p, &repair_request(req, &first.text, &errs), &mut cancel).await?;
            usage += again.usage;
            match parse(req.feature, &again.text, ctx) {
                Ok(output) => Ok(Outcome {
                    output,
                    usage,
                    text: again.text,
                    repaired: true,
                }),
                Err(errs) => Err(ReviewError::InvalidOutput {
                    reason: snippet(&errs.join("; ")),
                }),
            }
        }
    }
}
