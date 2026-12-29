/* global document, getComputedStyle */
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");
const { marked } = require("marked");
const { chromium } = require("playwright");
const { blastRadius } = require("../lib/core/analytics");
const { buildReport } = require("../lib/core/report");
const { version } = require("../package.json");

const root = join(__dirname, "..");
const liveAsset = "assets/live-pr-walkthrough.png";
const livePreviewStart = "<!-- live-report-screenshot:start -->";
const livePreviewEnd = "<!-- live-report-screenshot:end -->";

function previewHtml() {
  const files = [
    "api/projects.js",
    "lib/project-access.js",
    "lib/project-store.js",
    "lib/validation.js",
    "lib/logging.js",
    "docs/projects.md",
    ".github/workflows/checks.yml",
  ];
  const report = buildReport({
    pullRequest: { number: 42, requested_reviewers: [{ login: "alex" }, { login: "jules" }] },
    commitCount: 3,
    adjustedScore: 68,
    state: { fatigue: false, lateWeek: 1 },
    br: blastRadius(files),
    safety: { testsTouched: false, publicTouched: true },
    additions: 146,
    deletions: 32,
    overlaps: [{ number: 41, title: "Update project API pagination", overlap: 2 }],
    sensitive: [],
    mentions: ["Alex", "Jules"],
    own: { busFactor: 2 },
    version: `v${version}`,
  });
  // Marked renders the rest of GitHub-flavored Markdown, but not GitHub's alert blocks.
  const html = marked
    .parse(report)
    .replace(
      /<blockquote>\s*<p>\[!NOTE\]\s*([\s\S]*?)<\/p>\s*<\/blockquote>/,
      '<div class="markdown-alert markdown-alert-note"><p class="markdown-alert-title">Note</p><p>$1</p></div>',
    );
  const css = readFileSync(require.resolve("github-markdown-css/github-markdown.css"), "utf8");

  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Merge M8 report preview</title>
<style>
${css}
:root { color-scheme: light dark; }
body { margin: 0; }
.preview { padding: 24px; background: var(--bgColor-muted); }
.comment { border: 1px solid var(--borderColor-default); border-radius: 8px; background: var(--bgColor-default); }
.comment header { display: flex; align-items: center; gap: 8px; padding: 12px 20px; border-bottom: 1px solid var(--borderColor-default); }
.avatar { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; background: #5965dc; color: white; font-size: 11px; font-weight: 700; }
.comment-body { padding: 24px; overflow-wrap: anywhere; }
.comment-body > :first-child { margin-top: 0; }
.comment-body details { margin-bottom: 8px; }
</style>
<main class="markdown-body preview">
  <article class="comment">
    <header><span class="avatar" aria-hidden="true">M8</span><strong>Merge M8</strong></header>
    <div class="comment-body">${html}</div>
  </article>
</main>
</html>`;
}

function livePreview(commentUrl) {
  const match =
    /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/([1-9]\d*)#(issuecomment-[1-9]\d*)$/.exec(
      commentUrl,
    );
  if (!match) {
    throw new Error("Use a GitHub pull request comment link ending in #issuecomment-<number>.");
  }
  const [, prNumber, commentId] = match;
  const readme = readFileSync(join(root, "README.md"), "utf8");
  const start = readme.indexOf(livePreviewStart);
  const end = readme.indexOf(livePreviewEnd);
  if (start < 0 || end < start)
    throw new Error("The live screenshot section is missing from README.md.");
  const newline = readme.includes("\r\n") ? "\r\n" : "\n";
  const section = [
    livePreviewStart,
    "",
    `![Merge M8 report on pull request #${prNumber} with the changed-file walkthrough expanded](./${liveAsset})`,
    "",
    `[Open the original GitHub comment](${commentUrl}).`,
    "",
  ].join(newline);

  return {
    readme: readme.slice(0, start) + section + readme.slice(end),
    commentId,
    prUrl: commentUrl.split("#")[0],
  };
}

async function captureLive(browser, { prUrl, commentId }) {
  const page = await browser.newPage({
    viewport: { width: 1240, height: 1440 },
    deviceScaleFactor: 2,
    colorScheme: "light",
  });
  const response = await page.goto(prUrl, { waitUntil: "domcontentloaded" });
  if (!response?.ok()) {
    throw new Error(`GitHub returned ${response?.status() ?? "no response"} for ${prUrl}.`);
  }
  const comment = page.locator(`#${commentId}.timeline-comment, #${commentId} .timeline-comment`);
  await comment.getByRole("heading", { name: "Merge M8 review", exact: true }).waitFor();
  const summary = comment.locator("summary").filter({ hasText: "Changed-file walkthrough" });
  await summary.click();

  // Keep GitHub's floating navigation from covering the comment in the capture.
  await comment.evaluate((card) => {
    for (const element of document.querySelectorAll("body *")) {
      if (element.contains(card) || card.contains(element)) continue;
      if (["fixed", "sticky"].includes(getComputedStyle(element).position)) {
        element.style.visibility = "hidden";
      }
    }
    document.activeElement?.blur();
  });
  return comment.screenshot({ animations: "disabled" });
}

async function main() {
  const { values } = parseArgs({
    options: { comment: { type: "string" }, help: { type: "boolean" } },
  });
  if (values.help) {
    console.log(
      "Usage: bun run screenshots [--comment https://github.com/OWNER/REPO/pull/NUMBER#issuecomment-ID]",
    );
    return;
  }
  const live = values.comment ? livePreview(values.comment) : null;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 920, height: 900 },
      deviceScaleFactor: 2,
    });
    const html = previewHtml();
    const previews = [];
    for (const [colorScheme, file] of [
      ["light", "assets/image.png"],
      ["dark", "assets/report-dark.png"],
    ]) {
      await page.emulateMedia({ colorScheme });
      await page.setContent(html);
      previews.push([file, await page.locator(".preview").screenshot({ animations: "disabled" })]);
    }
    if (live) previews.push([liveAsset, await captureLive(browser, live)]);

    for (const [file, png] of previews) {
      writeFileSync(join(root, file), png);
      console.log(`Updated ${file}`);
    }
    if (live) {
      writeFileSync(join(root, "README.md"), live.readme);
      console.log("Updated the live screenshot link in README.md");
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
