//! Anthropic list prices, for the preview's cost estimate and the usage table.
//!
//! Source: https://platform.claude.com/docs/en/models/overview, checked 2026-12-06.
//! Prices are in US dollars per million tokens (input, output). Haiku 5.5's is its "from" price.
//! An unknown model, or any OpenAI-compatible server, shows no estimate.

/// (model id, input $/MTok, output $/MTok).
pub const PRICES: [(&str, f64, f64); 3] = [
    ("claude-sonnet-5-5", 2.0, 10.0),
    ("claude-haiku-5-5", 0.10, 0.50),
    ("claude-opus-5-5", 4.0, 20.0),
];

pub fn price(model: &str) -> Option<(f64, f64)> {
    PRICES.iter().find(|p| p.0 == model).map(|p| (p.1, p.2))
}

/// The cost of a number of tokens, or `None` for a model without a listed price.
pub fn cost(model: &str, input_tokens: u64, output_tokens: u64) -> Option<f64> {
    price(model).map(|(i, o)| (input_tokens as f64 * i + output_tokens as f64 * o) / 1_000_000.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prices() {
        assert_eq!(cost("claude-sonnet-5-5", 1_000_000, 0), Some(2.0));
        assert_eq!(cost("claude-opus-5-5", 0, 1_000_000), Some(20.0));
        assert!((cost("claude-haiku-5-5", 10_000, 2_000).unwrap() - 0.002).abs() < 1e-12);
        assert_eq!(cost("llama3", 10, 10), None);
    }
}
