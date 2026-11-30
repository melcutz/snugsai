"""Tests verifying public price copy and preventing deprecated pricing regressions (#51)."""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANNED_PRICE = ".".join(["99", "99"])
BANNED_DOLLAR = f"${BANNED_PRICE}"


def test_no_html_contains_banned_price():
    violations = []
    for p in ROOT.rglob("*.html"):
        if ".git" in p.parts:
            continue
        text = p.read_text(encoding="utf-8")
        if BANNED_PRICE in text:
            violations.append(str(p.relative_to(ROOT)))
    assert not violations, f"Files contain {BANNED_DOLLAR}: {violations}"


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
        assert BANNED_PRICE not in content
