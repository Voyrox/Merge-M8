const assert = require("node:assert/strict");
const { test } = require("node:test");
const { buildReport } = require("../lib/core/report");

function report(overrides) {
  return buildReport({
    pullRequest: { number: 7 },
    commitCount: 2,
    adjustedScore: 82,
    state: { fatigue: false, lateWeek: 0 },
    br: { risky: 0, filesChanged: 1, affectsWithCounts: [{ name: "Documentation", count: 1 }] },
    safety: { testsTouched: false, publicTouched: false },
    additions: 12,
    deletions: 3,
    overlaps: [],
    sensitive: [],
    mentions: [],
    own: { busFactor: 3 },
    codeChanged: false,
    version: "v1.0.7",
    ...overrides,
  });
}

test("puts review priorities before the evidence and shows current reviewer requests", () => {
  const output = report({
    pullRequest: { number: 7, draft: true, requested_reviewers: [{ login: "alex" }] },
    safety: { publicTouched: true, testsTouched: false },
    codeChanged: true,
    sensitive: [{ status: "A", file: "credentials with spaces.txt", reason: "Credentials" }],
    overlaps: [{ number: 8, title: "Change `login`", overlap: 1 }],
  });

  assert.match(output, /Draft:\*\* Move to ready for review/);
  assert.match(output, /Sensitive artifacts \(1\)/);
  assert.match(output, /Coordinate merge order with #8/);
  assert.match(output, /No test files changed:\*\* Confirm existing coverage/);
  assert.match(output, /Requested reviewers:\*\* ` @alex `/);
  assert.match(output, /`` Change `login` `` · 1 shared file/);
  assert.ok(output.indexOf("### Review priorities") < output.indexOf("<details>"));
});

test("does not recommend test changes for a documentation-only PR", () => {
  const output = report();
  assert.match(output, /No specific review priorities flagged/);
  assert.match(output, /Affected areas:\*\* Documentation \(1\)/);
  assert.doesNotMatch(output, /Confirm existing coverage/);
});
