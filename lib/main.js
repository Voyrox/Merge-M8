const { appendFileSync } = require("node:fs");
const { loadEnv } = require("./core/env");
const { createGitHubClient } = require("./core/github");
const { findSensitiveFiles } = require("./core/patterns");
const { affects } = require("./core/classifiers");
const {
  developerState,
  ownershipFingerprint,
  contributorMentions,
  calculateScore,
  blastRadius,
  diffStats,
} = require("./core/analytics");
const { buildReport } = require("./core/report");
const { version } = require("../package.json");

async function main() {
  const env = loadEnv();
  const { pullRequest, baseRevision } = env;
  const state = developerState();

  if (!pullRequest) {
    console.log(`Developer State: fatigue=${state.fatigue} lateWeek=${state.lateWeek}`);
    return;
  }

  const prNumber = pullRequest.number;
  const github = createGitHubClient(env);
  const [{ files, overlaps }, commits] = await Promise.all([
    github.prFilesAndConflicts(prNumber),
    github.getCommits(prNumber),
  ]);
  const comparison = `${baseRevision}...HEAD`;
  const { additions, deletions } = diffStats(comparison);
  const sensitive = findSensitiveFiles(comparison, files);

  const br = blastRadius(files);
  const own = ownershipFingerprint(files);
  const mentions = contributorMentions(own.contributors, commits);
  const safety = calculateScore(files, additions, deletions);
  const adjustedScore = Math.max(0, safety.score - (sensitive.length ? 10 : 0));

  const report = buildReport({
    pullRequest,
    commitCount: pullRequest.commits ?? commits.length,
    adjustedScore,
    state,
    br,
    safety,
    additions,
    deletions,
    overlaps,
    sensitive,
    mentions,
    own,
    codeChanged: files.some((file) => affects(file) === "Primary Codebase"),
    version: `v${version}`,
  });

  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`, "utf8");
  }
  await github.upsertComment(prNumber, report);
  console.log("Posted or updated the Merge M8 report");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
