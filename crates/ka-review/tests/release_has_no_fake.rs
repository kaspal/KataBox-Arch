//! Plan D7: a release build has no fake provider. The release gate runs
//! `cargo test --release -p ka-review --test release_has_no_fake`; in a debug build the test
//! checks the opposite, so it runs green everywhere.

/// The marker, built at run time (reversed) so this test's own binary never holds it.
fn marker() -> Vec<u8> {
    "1v_REDIVORP_EKAF_AK".bytes().rev().collect()
}

#[test]
fn release_builds_have_no_fake_provider() {
    let all = ka_review::ProviderKind::all();
    let exe = std::fs::read(std::env::current_exe().unwrap()).unwrap();
    let m = marker();
    let has_marker = exe.windows(m.len()).any(|w| w == m.as_slice());
    if cfg!(debug_assertions) {
        assert!(all.contains(&"fake"));
    } else {
        assert_eq!(all, ["anthropic", "openai-compat"]);
        assert!(
            !has_marker,
            "the fake provider's marker is in a release binary"
        );
    }
}
