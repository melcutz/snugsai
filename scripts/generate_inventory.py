#!/usr/bin/env python3
"""Generate docs/PRODUCT_INVENTORY.md from tracked content HTML files and sitemap.xml."""

import csv
import html as html_lib
import os
import re
import subprocess
from datetime import date
from pathlib import Path
from xml.etree import ElementTree as ET

BASE = Path(__file__).resolve().parent.parent
SITE = "https://snugs.ai/"
EXCLUDED_PREFIXES = ("og/", "scripts/")

PURPOSE_OVERRIDES = {
    "index.html": "Homepage",
    "contact.html": "Contact page",
    "privacy.html": "Privacy policy",
    "terms.html": "Terms of service",
    "resources/index.html": "Resources hub (topic index)",
    "tools/sleep-milestone-calculator/index.html": "Sleep milestone calculator tool",
    "resources/pregnancy/index.html": "Pregnancy guides hub",
    "resources/newborn/index.html": "Newborn (0-3mo) guides hub",
    "resources/baby/index.html": "Baby (4-12mo) guides hub",
    "resources/toddler/index.html": "Toddler (1-3yr) guides hub",
    "resources/dads/index.html": "Dad guides hub",
    "free-baby-stuff/index.html": "Free Baby Stuff hub",
    "free-baby-stuff/roundup-1/index.html": "Free Baby Stuff Weekly Roundup #1",
}


def tracked_content_html() -> list[str]:
    out = subprocess.check_output(
        ["git", "ls-files", "*.html"], cwd=BASE, text=True
    )
    return sorted(
        p for p in out.splitlines()
        if p and not p.startswith(EXCLUDED_PREFIXES)
    )


def sitemap_locs() -> set[str]:
    tree = ET.parse(BASE / "sitemap.xml")
    return {
        e.text.strip()[len(SITE):]
        for e in tree.getroot().iter()
        if e.tag.endswith("loc") and e.text and e.text.strip().startswith(SITE)
    }


def url_rel_for_file(rel: str) -> str:
    if rel == "index.html":
        return ""
    if rel.endswith("/index.html"):
        return rel[:-len("index.html")]
    return rel


def extract_title(path: Path) -> str:
    text = path.read_text(encoding="utf-8", errors="ignore")
    m = re.search(r"<title>(.*?)</title>", text, re.S | re.I)
    if not m:
        return path.name
    raw = html_lib.unescape(re.sub(r"\s+", " ", m.group(1)).strip())
    return raw.split(" | ")[0].strip()


def main():
    rows = list(csv.DictReader(open(BASE / "seo" / "classification.csv")))
    by_path = {r["path"]: r for r in rows}
    locs = sitemap_locs()
    gen_date = os.environ.get("INVENTORY_DATE") or date.today().isoformat()

    all_files = []
    noindex_count = 0
    redirect_count = 0

    for rel in tracked_content_html():
        url_rel = url_rel_for_file(rel)
        indexable = url_rel in locs
        fp = BASE / rel
        html_text = fp.read_text(encoding="utf-8", errors="ignore")

        if not indexable:
            if 'http-equiv="refresh"' in html_text:
                redirect_count += 1
            elif re.search(r'<meta[^>]*name="robots"[^>]*noindex', html_text, re.I):
                noindex_count += 1

        if rel in PURPOSE_OVERRIDES:
            purpose = PURPOSE_OVERRIDES[rel]
        elif rel in by_path:
            purpose = by_path[rel]["title"].split(" | ")[0]
        else:
            purpose = extract_title(fp)

        all_files.append((rel, purpose, indexable))

    output_path = BASE / "docs" / "PRODUCT_INVENTORY.md"
    output_path.parent.mkdir(exist_ok=True)

    indexable_count = sum(1 for _, _, idx in all_files if idx)
    not_indexable_count = len(all_files) - indexable_count

    with open(output_path, "w", encoding="utf-8") as f:
        f.write("# Product Inventory\n\n")
        f.write(f"Generated: {gen_date}\n\n")
        f.write("| Path | Purpose | Indexable |\n")
        f.write("|------|---------|-----------|\n")
        for rel, purpose, indexable in all_files:
            idx_str = "Yes" if indexable else "No"
            f.write(f"| {rel} | {purpose} | {idx_str} |\n")

        f.write(f"\n**Total pages:** {len(all_files)}  \n")
        f.write(f"**Indexable pages:** {indexable_count}  \n")
        f.write(
            f"**Not indexable pages:** {not_indexable_count} "
            f"({noindex_count} noindex, {redirect_count} redirect stubs)  \n"
        )

    print(f"Written to {output_path}")
    print(
        f"Total: {len(all_files)}, Indexable: {indexable_count}, "
        f"Not indexable: {not_indexable_count} ({noindex_count} noindex + {redirect_count} redirects)"
    )


if __name__ == "__main__":
    main()
