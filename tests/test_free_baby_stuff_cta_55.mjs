import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import ctaUtm from "../assets/js/cta-utm.js";

const { updateCtaUrl, getInboundParams, syncAllCtas } = ctaUtm;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const pagePath = path.join(repoRoot, "free-baby-stuff", "index.html");

const EXPECTED_CTA_BLOCK = [
  '          <!-- Snugs trial CTA (added Dec 28, 2026: this page is the #2 entry page in Clarity and had no trial CTA above the fold) -->',
  '          <div class="rounded-3xl p-5 sm:p-6 mb-6 text-center" style="background:#fff7ed;border:1.5px solid #ea580c;">',
  '            <p class="font-display font-bold text-xl text-gray-900 mb-2">Here for the free stuff? Snugs itself is free to try.</p>',
  '            <p class="text-gray-700 mb-4">Snugs is the AI parenting advisor that knows your baby. Ask anything about sleep, feeding, milestones and growth, and it answers knowing your baby\'s history. Full 14-day free trial, no credit card.</p>',
  '            <a href="https://app.snugs.ai/?utm_source=marketing_site&utm_medium=cta&utm_campaign=free-baby-stuff" data-cta="free-baby-stuff" class="inline-block px-8 py-3.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white font-bold rounded-full shadow-lg">Start your 14-day free trial</a>',
  '          </div>'
].join("\n");

const EXPECTED_HREF = "https://app.snugs.ai/?utm_source=marketing_site&utm_medium=cta&utm_campaign=free-baby-stuff";
const EMAIL_MARKER = "<!-- Email Capture Form (after intro) -->";

function readPageHtml() {
  return fs.readFileSync(pagePath, "utf8");
}

function extractFooterAside(html) {
  const match = html.match(/<aside\b[^>]*data-trial-block="true"[^>]*>[\s\S]*?<\/aside>/);
  return match ? match[0] : null;
}

test("tailwind config guard appears once immediately before tailwind.config", () => {
  const html = readPageHtml();
  const lines = html.split(/\r?\n/);
  const guardIndices = [];

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === "window.tailwind = window.tailwind || {};") {
      guardIndices.push(i);
    }
  }

  assert.equal(guardIndices.length, 1, "Expected tailwind guard exactly once");

  const guardIndex = guardIndices[0];
  let nextNonEmptyIndex = guardIndex + 1;
  while (nextNonEmptyIndex < lines.length && lines[nextNonEmptyIndex].trim() === "") {
    nextNonEmptyIndex++;
  }

  assert.ok(nextNonEmptyIndex < lines.length, "Expected a line following the tailwind guard");
  assert.equal(lines[nextNonEmptyIndex].trim(), "tailwind.config = {");
  assert.equal(
    lines[guardIndex].match(/^\s*/)[0],
    lines[nextNonEmptyIndex].match(/^\s*/)[0],
    "Guard line must match tailwind.config indentation"
  );
});

test("new Snugs trial CTA block sits immediately before the intro email capture form", () => {
  const html = readPageHtml();

  const ctaIndex = html.indexOf(EXPECTED_CTA_BLOCK);
  assert.notEqual(ctaIndex, -1, "Expected exact CTA block in free-baby-stuff/index.html");
  assert.equal(
    html.indexOf(EXPECTED_CTA_BLOCK, ctaIndex + 1),
    -1,
    "Expected CTA block to appear only once"
  );

  assert.ok(html.includes("Here for the free stuff? Snugs itself is free to try."));
  assert.ok(
    html.includes(
      "Snugs is the AI parenting advisor that knows your baby. Ask anything about sleep, feeding, milestones and growth, and it answers knowing your baby's history. Full 14-day free trial, no credit card."
    )
  );
  assert.ok(html.includes(`href="${EXPECTED_HREF}"`));
  assert.ok(html.includes('data-cta="free-baby-stuff"'));
  assert.ok(html.includes(">Start your 14-day free trial</a>"));

  const markerIndex = html.indexOf(EMAIL_MARKER);
  assert.notEqual(markerIndex, -1, "Expected intro email capture marker");

  const endOfCta = ctaIndex + EXPECTED_CTA_BLOCK.length;
  assert.ok(endOfCta < markerIndex, "CTA block must appear before intro email capture marker");

  const between = html.slice(endOfCta, markerIndex);
  assert.match(between, /^\s+$/, "Only whitespace may separate the CTA block and the email capture marker");
});

test("footer trial block is preserved unchanged vs origin/main and comment updated", () => {
  const html = readPageHtml();
  const currentAside = extractFooterAside(html);
  assert.ok(currentAside, "Expected footer <aside data-trial-block=\"true\"> block");

  const originMainHtml = execFileSync(
    "git",
    ["show", "origin/main:free-baby-stuff/index.html"],
    { cwd: repoRoot, encoding: "utf8" }
  );
  const originAside = extractFooterAside(originMainHtml);
  assert.ok(originAside, "Expected footer aside on origin/main");
  assert.equal(currentAside, originAside, "Footer trial block must remain unchanged vs origin/main");

  const asideStart = html.indexOf(currentAside);
  const lookback = html.slice(Math.max(0, asideStart - 300), asideStart);
  const commentMatches = lookback.match(/<!--[\s\S]*?-->/g);
  assert.ok(commentMatches && commentMatches.length > 0, "Expected HTML comment before footer trial block");
  const footerComment = commentMatches[commentMatches.length - 1];
  assert.equal(footerComment.includes("Exactly one"), false, "Footer comment must not claim 'Exactly one'");
});

test("both email capture forms remain present", () => {
  const html = readPageHtml();
  assert.ok(html.includes('id="subscribe-form"'), "Expected intro email capture form id=\"subscribe-form\"");
  assert.ok(html.includes('id="subscribe-form-footer"'), "Expected footer email capture form id=\"subscribe-form-footer\"");
});

test("inbound UTM passthrough rewrites the new CTA href and preserves defaults without inbound params", () => {
  const html = readPageHtml();
  assert.match(html, /<script[^>]+src=["']\/assets\/js\/cta-utm\.js["'][^>]*>/i);

  const linkMatch = html.match(/<a\s+[^>]*data-cta="free-baby-stuff"[^>]*>/i);
  assert.ok(linkMatch, "Expected anchor with data-cta=\"free-baby-stuff\"");
  const hrefMatch = linkMatch[0].match(/href="([^"]+)"/i);
  assert.ok(hrefMatch, "Expected href on new CTA anchor");
  const rawHref = hrefMatch[1];
  assert.equal(rawHref, EXPECTED_HREF);

  // Without inbound params: written UTMs are preserved.
  const noInboundHref = updateCtaUrl(rawHref, "free-baby-stuff", null);
  const noInboundUrl = new URL(noInboundHref);
  assert.equal(noInboundUrl.searchParams.get("utm_source"), "marketing_site");
  assert.equal(noInboundUrl.searchParams.get("utm_medium"), "cta");
  assert.equal(noInboundUrl.searchParams.get("utm_campaign"), "free-baby-stuff");

  // With inbound params: inbound values replace defaults while placement moves to cta/utm_content.
  const mockStorage = {
    _data: {},
    getItem(k) { return Object.prototype.hasOwnProperty.call(this._data, k) ? this._data[k] : null; },
    setItem(k, v) { this._data[k] = String(v); }
  };
  const inbound = getInboundParams(
    { search: "?utm_source=newsletter&utm_medium=email&utm_campaign=dec&ref=abc" },
    mockStorage
  );
  assert.deepEqual(inbound, {
    utm_source: "newsletter",
    utm_medium: "email",
    utm_campaign: "dec",
    ref: "abc"
  });

  const rewrittenHref = updateCtaUrl(rawHref, "free-baby-stuff", inbound);
  const rewrittenUrl = new URL(rewrittenHref);
  assert.equal(rewrittenUrl.hostname, "app.snugs.ai");
  assert.equal(rewrittenUrl.searchParams.get("utm_source"), "newsletter");
  assert.equal(rewrittenUrl.searchParams.get("utm_medium"), "email");
  assert.equal(rewrittenUrl.searchParams.get("utm_campaign"), "dec");
  assert.equal(rewrittenUrl.searchParams.get("ref"), "abc");
  assert.equal(rewrittenUrl.searchParams.get("cta"), "free-baby-stuff");
  assert.equal(rewrittenUrl.searchParams.get("utm_content"), "free-baby-stuff");

  // Verify syncAllCtas rewrites a DOM-like anchor element for the new CTA.
  const attrs = { href: rawHref, "data-cta": "free-baby-stuff" };
  const fakeAnchor = {
    getAttribute(name) { return attrs[name] ?? null; },
    setAttribute(name, value) { attrs[name] = value; }
  };
  const fakeDoc = {
    querySelectorAll() { return [fakeAnchor]; }
  };
  syncAllCtas(fakeDoc, inbound);
  const syncedUrl = new URL(attrs.href);
  assert.equal(syncedUrl.searchParams.get("utm_source"), "newsletter");
  assert.equal(syncedUrl.searchParams.get("utm_medium"), "email");
  assert.equal(syncedUrl.searchParams.get("utm_campaign"), "dec");
  assert.equal(syncedUrl.searchParams.get("ref"), "abc");
  assert.equal(syncedUrl.searchParams.get("cta"), "free-baby-stuff");
});
