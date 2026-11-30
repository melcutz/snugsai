"""Tests verifying public price copy and preventing deprecated pricing regressions (#51)."""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANNED_PRICE = ".".join(["99", "99"])
BANNED_DOLLAR = f"${BANNED_PRICE}"
BANNED_SNUGS_PHRASES = [
    f"${BANNED_PRICE} a year",
    f"${BANNED_PRICE}/year",
    f"${BANNED_PRICE}/yr",
    f"${BANNED_PRICE} per year",
]
COMPETITOR_ALLOWLIST = {
    "resources/nara-baby-alternative.html",
}


def test_no_html_contains_banned_price():
    violations = []
    for p in ROOT.rglob("*.html"):
        if ".git" in p.parts:
            continue
        rel = str(p.relative_to(ROOT))
        text = p.read_text(encoding="utf-8")
        for phrase in BANNED_SNUGS_PHRASES:
            if phrase in text:
                violations.append(f"{rel} contains {phrase}")
        if rel not in COMPETITOR_ALLOWLIST and BANNED_PRICE in text:
            violations.append(f"{rel} contains {BANNED_DOLLAR}")
    assert not violations, f"Banned pricing violations found: {violations}"


def test_index_pricing_matches_stripe():
    index_text = (ROOT / "index.html").read_text(encoding="utf-8")
    assert "$11.99" in index_text
    assert "/month" in index_text
    assert "$99" in index_text
    assert "/year" in index_text
    assert BANNED_DOLLAR not in index_text


def test_switcher_pricing_matches_stripe():
    switcher_files = [
        "resources/nara-baby-alternative.html",
        "resources/huckleberry-alternative.html",
        "resources/smart-sleep-coach-closing-what-to-use-next.html",
    ]
    for rel in switcher_files:
        content = (ROOT / rel).read_text(encoding="utf-8")
        assert "$11.99 a month or $99 a year" in content
        for phrase in BANNED_SNUGS_PHRASES:
            assert phrase not in content
        if rel not in COMPETITOR_ALLOWLIST:
            assert BANNED_PRICE not in content


def test_nara_competitor_lifetime_pricing_intact():
    nara_text = (ROOT / "resources/nara-baby-alternative.html").read_text(encoding="utf-8")
    assert "$99.99 lifetime" in nara_text
    assert "a $99.99 lifetime option" in nara_text
