import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

// Construct banned price string without embedding literal in file text
const bannedPrice = ["99", "99"].join(".");
const bannedDollarPrice = "$" + bannedPrice;
const bannedSnugsPhrases = [
  bannedDollarPrice + " a year",
  bannedDollarPrice + "/year",
  bannedDollarPrice + "/yr",
  bannedDollarPrice + " per year",
];
const competitorAllowlist = new Set([
  "resources/nara-baby-alternative.html",
]);

function walkHtmlFiles(dir) {
  let files = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === ".git" || ent.name === "node_modules") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      files = files.concat(walkHtmlFiles(full));
    } else if (ent.name.endsWith(".html")) {
      files.push(full);
    }
  }
  return files;
}

test("no HTML pages mention deprecated pricing", () => {
  const htmlFiles = walkHtmlFiles(repoRoot);
  const violations = [];

  for (const f of htmlFiles) {
    const rel = path.relative(repoRoot, f);
    const text = fs.readFileSync(f, "utf-8");
    for (const phrase of bannedSnugsPhrases) {
      if (text.includes(phrase)) {
        violations.push(`${rel} contains ${phrase}`);
      }
    }
    if (!competitorAllowlist.has(rel) && text.includes(bannedPrice)) {
      violations.push(`${rel} contains ${bannedDollarPrice}`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found deprecated price in: ${violations.join(", ")}`
  );
});

test("index.html displays $11.99 monthly and $99 yearly plans", () => {
  const indexPath = path.join(repoRoot, "index.html");
  const html = fs.readFileSync(indexPath, "utf-8");

  assert.ok(html.includes("$11.99"), "index.html must display $11.99 monthly price");
  assert.ok(html.includes("/month"), "index.html must display /month unit");
  assert.ok(html.includes("$99"), "index.html must display $99 yearly price");
  assert.ok(html.includes("/year"), "index.html must display /year unit");
  assert.ok(!html.includes(bannedDollarPrice), "index.html must not display banned yearly price");
  assert.ok(html.includes("Save $44 vs monthly"), "index.html must display savings vs monthly");
});

test("switcher pages display public pricing aligned with Stripe ($11.99/mo, $99/yr)", () => {
  const switcherFiles = [
    "resources/nara-baby-alternative.html",
    "resources/huckleberry-alternative.html",
    "resources/smart-sleep-coach-closing-what-to-use-next.html",
  ];

  for (const relPath of switcherFiles) {
    const filePath = path.join(repoRoot, relPath);
    const html = fs.readFileSync(filePath, "utf-8");

    assert.ok(
      html.includes("$11.99 a month or $99 a year"),
      `${relPath} must show Snugs price as '$11.99 a month or $99 a year'`
    );
    for (const phrase of bannedSnugsPhrases) {
      assert.ok(
        !html.includes(phrase),
        `${relPath} must not contain deprecated Snugs phrase: ${phrase}`
      );
    }
    if (!competitorAllowlist.has(relPath)) {
      assert.ok(
        !html.includes(bannedPrice),
        `${relPath} must not contain deprecated price`
      );
    }
  }
});

test("nara baby competitor lifetime pricing is intact", () => {
  const naraPath = path.join(repoRoot, "resources/nara-baby-alternative.html");
  const naraText = fs.readFileSync(naraPath, "utf-8");
  assert.ok(naraText.includes("$99.99 lifetime"), "Nara competitor $99.99 lifetime must be intact");
  assert.ok(naraText.includes("a $99.99 lifetime option"), "Nara competitor option must be intact");
});

test("unrelated 99th percentile copy is preserved", () => {
  const percentilePage = path.join(
    repoRoot,
    "resources/dealing-with-the-physical-demands-of-a-99th-percentile-baby.html"
  );
  const text = fs.readFileSync(percentilePage, "utf-8");
  assert.ok(text.includes("99th percentile"), "99th percentile wording must be intact");

  const growthTool = path.join(
    repoRoot,
    "tools/growth-percentile-calculator/index.html"
  );
  const toolText = fs.readFileSync(growthTool, "utf-8");
  assert.ok(toolText.includes("99th"), "growth tool 99th percentile wording must be intact");
});
