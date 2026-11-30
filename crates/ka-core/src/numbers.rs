//! The numbers cheat sheet (`content/numbers.toml`, M5.1): rough speeds and sizes for
//! back-of-the-envelope estimates. Every figure has a plain-language note and a source: a
//! URL, `needed: <suggested page>` while it is unchecked, `arithmetic` for a derived
//! constant, or `simulator` for a figure read from the registry's calibration.

use serde::{Deserialize, Serialize};

/// The sheet's sections, in display order.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum NumberGroup {
    Memory,
    Storage,
    Network,
    Servers,
    Sizes,
    Time,
}

/// Units a figure may use.
pub const NUMBER_UNITS: &[&str] = &[
    "ns", "us", "ms", "s", "B", "KB", "MB", "GB", "TB", "rps", "Gbps", "MB/s", "count",
];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct NumberFigure {
    pub id: String,
    pub group: NumberGroup,
    pub label: String,
    pub label_es: String,
    pub value: f64,
    pub unit: String,
    pub note: String,
    pub note_es: String,
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NumberSheet {
    pub figure: Vec<NumberFigure>,
}

/// What a figure's source says about it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SourceKind {
    Url,
    Needed,
    Arithmetic,
    Simulator,
    /// A convention with no single source (a typical URL's length, a peak factor).
    RuleOfThumb,
    Invalid,
}

pub fn source_kind(source: &str) -> SourceKind {
    let s = source.trim();
    if s.starts_with("https://") {
        SourceKind::Url
    } else if s
        .strip_prefix("needed:")
        .is_some_and(|r| r.trim().starts_with("https://"))
    {
        SourceKind::Needed
    } else if s == "arithmetic" {
        SourceKind::Arithmetic
    } else if s == "simulator" {
        SourceKind::Simulator
    } else if s == "rule of thumb" {
        SourceKind::RuleOfThumb
    } else {
        SourceKind::Invalid
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sources_are_classified() {
        assert_eq!(source_kind("https://a.b"), SourceKind::Url);
        assert_eq!(source_kind("needed: https://a.b"), SourceKind::Needed);
        assert_eq!(source_kind("needed: someday"), SourceKind::Invalid);
        assert_eq!(source_kind("arithmetic"), SourceKind::Arithmetic);
        assert_eq!(source_kind("simulator"), SourceKind::Simulator);
        assert_eq!(source_kind("rule of thumb"), SourceKind::RuleOfThumb);
        assert_eq!(source_kind("trust me"), SourceKind::Invalid);
    }
}

/// N2: a figure's value written for a card: three significant figures at most, grouped
/// thousands (`,` in English, a thin space in Spanish), and its unit (none for `count`).
pub fn format_value(v: f64, unit: &str, es: bool) -> String {
    let digits = if v == 0.0 {
        "0".to_owned()
    } else {
        let mut mag = 0i32;
        let mut x = v.abs();
        while x >= 10.0 {
            x /= 10.0;
            mag += 1;
        }
        while x < 1.0 {
            x *= 10.0;
            mag -= 1;
        }
        let decimals = (2 - mag).max(0) as usize;
        let scale = 10f64.powi(decimals as i32);
        let rounded = (v * scale).round() / scale;
        let s = format!("{rounded:.decimals$}");
        let (int, frac) = s.split_once('.').unwrap_or((&s, ""));
        let frac = frac.trim_end_matches('0');
        let sep = if es { "\u{202f}" } else { "," };
        let mut grouped = String::new();
        for (i, c) in int.chars().enumerate() {
            if i > 0 && (int.len() - i) % 3 == 0 && int.len() > 4 - usize::from(!es) {
                grouped.push_str(sep);
            }
            grouped.push(c);
        }
        if frac.is_empty() {
            grouped
        } else {
            format!("{grouped}{}{frac}", if es { "," } else { "." })
        }
    };
    match unit {
        "count" => digits,
        "us" => format!("{digits} µs"),
        u => format!("{digits} {u}"),
    }
}

/// N2: the flashcard of a figure: "roughly how much?" with four options a factor of ten apart,
/// the right one placed by a fixed hash of the figure's id (no randomness), and the figure's
/// note as the explanation.
pub fn number_card(f: &NumberFigure) -> crate::quiz::QuizQuestion {
    let pos = f.id.bytes().fold(2_166_136_261u32, |h, b| {
        (h ^ u32::from(b)).wrapping_mul(16_777_619)
    }) % 4;
    let values: Vec<f64> = (0..4)
        .map(|i| f.value * 10f64.powi(i - pos as i32))
        .collect();
    let opts = |es: bool| {
        values
            .iter()
            .map(|&v| format_value(v, &f.unit, es))
            .collect()
    };
    crate::quiz::QuizQuestion {
        q: format!("Roughly how much: {}?", f.label),
        q_es: format!("¿Cuánto, más o menos: {}?", f.label_es),
        q_pt: None,
        options: opts(false),
        options_es: opts(true),
        options_pt: Vec::new(),
        answer: pos,
        why: f.note.clone(),
        why_es: f.note_es.clone(),
        why_pt: None,
    }
}

#[cfg(test)]
mod card_tests {
    use super::*;

    fn fig(id: &str, value: f64, unit: &str) -> NumberFigure {
        NumberFigure {
            id: id.into(),
            group: NumberGroup::Memory,
            label: "L1 cache reference".into(),
            label_es: "Acceso a la caché L1".into(),
            value,
            unit: unit.into(),
            note: "n".into(),
            note_es: "n".into(),
            source: "arithmetic".into(),
        }
    }

    #[test]
    fn values_read_like_a_person_would_say_them() {
        assert_eq!(format_value(86_400.0, "count", false), "86,400");
        assert_eq!(format_value(86_400.0, "count", true), "86\u{202f}400");
        assert_eq!(format_value(1_000.0, "count", true), "1000");
        assert_eq!(format_value(0.5, "ms", false), "0.5 ms");
        assert_eq!(format_value(0.5, "ms", true), "0,5 ms");
        assert_eq!(format_value(100.0, "us", false), "100 µs");
        assert_eq!(format_value(12_800.0, "rps", false), "12,800 rps");
        assert_eq!(format_value(0.001, "ns", false), "0.001 ns");
    }

    #[test]
    fn a_card_has_four_powers_of_ten_with_the_figure_among_them() {
        let f = fig("memory-reference", 100.0, "ns");
        let q = number_card(&f);
        assert_eq!(q.options.len(), 4);
        assert_eq!(q.options_es.len(), 4);
        assert_eq!(q.options[q.answer as usize], "100 ns");
        // A factor of ten apart, the same for the same figure every time.
        assert_eq!(number_card(&f), q);
        let i = q.answer as usize;
        if i > 0 {
            assert_eq!(q.options[i - 1], "10 ns");
        }
        if i < 3 {
            assert_eq!(q.options[i + 1], "1,000 ns");
        }
    }

    #[test]
    fn the_right_answer_moves_between_cards() {
        let ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
        let spots: std::collections::BTreeSet<u32> = ids
            .iter()
            .map(|id| number_card(&fig(id, 1.0, "ms")).answer)
            .collect();
        assert!(spots.len() >= 3, "{spots:?}");
    }
}
