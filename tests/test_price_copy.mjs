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
    const text = fs.readFileSync(f, "utf-8");
    if (text.includes(bannedPrice)) {
      violations.push(path.relative(repoRoot, f));
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found deprecated price (${bannedDollarPrice}) in: ${violations.join(", ")}`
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
    assert.ok(
      !html.includes(bannedPrice),
      `${relPath} must not contain deprecated price`
    );
  }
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
