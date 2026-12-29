const sensitiveDetailLimit = 25;

function inlineCode(value) {
  const text = String(value).replace(/\r?\n/g, "\\n");
  const longestRun = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longestRun + 1);
  return `${fence} ${text} ${fence}`;
}

function buildReport({
  pullRequest,
  commitCount,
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
  codeChanged,
  version,
}) {
  const risk = adjustedScore >= 80 ? "🟢 Low" : adjustedScore >= 50 ? "🟠 Medium" : "🔴 High";
  const reviewers = [
    ...(pullRequest.requested_reviewers ?? []).map(({ login }) => inlineCode(`@${login}`)),
    ...(pullRequest.requested_teams ?? []).map(({ slug }) => inlineCode(slug)),
  ];
  const domains = br.affectsWithCounts.map(({ name, count }) => `${name} (${count})`);
  const priorities = [];
  if (pullRequest.draft)
    priorities.push("**Draft:** Move to ready for review when the PR is ready.");
  if (sensitive.length) {
    priorities.push(
      `**Sensitive artifacts (${sensitive.length}):** Confirm the flagged files are safe to commit or remove them before merging.`,
    );
  }
  if (overlaps.length) {
    const relatedPRs = overlaps.map(({ number }) => `#${number}`).join(", ");
    priorities.push(
      `**Overlapping changes:** Coordinate merge order with ${relatedPRs} and check the shared files.`,
    );
  }
  if (safety.publicTouched) {
    priorities.push("**Public interface changed:** Ask a reviewer to check compatibility.");
  }
  if (codeChanged && !safety.testsTouched) {
    priorities.push(
      "**No test files changed:** Confirm existing coverage or add tests for the changed behavior.",
    );
  }
  if (br.risky) {
    priorities.push(
      `**High-impact paths (${br.risky}):** Ask a maintainer familiar with the affected area to review.`,
    );
  }
  if (!priorities.length) priorities.push("No specific review priorities flagged.");

  const shownArtifacts = sensitive.slice(0, sensitiveDetailLimit);
  const omittedArtifacts = sensitive.length - shownArtifacts.length;
  const fatigue = state.fatigue
    ? `⚠️ ${state.lateWeek} late-night commits in the last 7 days`
    : `${state.lateWeek} late-night commits in the last 7 days`;

  return [
    `## Merge M8 · PR #${pullRequest.number}`,
    "",
    `**${risk} change risk** · Safety score **${adjustedScore}/100** · ${pullRequest.draft ? "Draft" : "Open for review"}`,
    "",
    "### Review priorities",
    "",
    ...priorities.map((priority) => `- ${priority}`),
    "",
    "### At a glance",
    "",
    `- **Change size:** ${br.filesChanged} files · ${commitCount} commits · +${additions} / −${deletions} lines`,
    `- **Affected areas:** ${domains.join(", ") || "None"}`,
    `- **Requested reviewers:** ${reviewers.join(", ") || "None currently requested"}`,
    `- **Test files changed:** ${safety.testsTouched ? "Yes" : "No"}`,
    "",
    "<details>",
    "<summary>Review evidence and ownership</summary>",
    "",
    "#### Overlapping pull requests",
    "",
    ...(overlaps.length
      ? overlaps.map(
          ({ number, title, overlap }) =>
            `- #${number} ${inlineCode(title)} · ${overlap} shared ${overlap === 1 ? "file" : "files"}`,
        )
      : ["- No overlaps found among the open PRs scanned."]),
    "",
    "#### Sensitive artifacts",
    "",
    ...(shownArtifacts.length
      ? shownArtifacts.map(
          ({ status, file, reason }) => `- ${status} ${inlineCode(file)} · ${inlineCode(reason)}`,
        )
      : ["- No filenames matched the configured patterns."]),
    ...(omittedArtifacts ? [`- ${omittedArtifacts} more flagged files.`] : []),
    "",
    `- **Recent contributors:** ${mentions.map(inlineCode).join(", ") || "No recent file history found"}`,
    `- **Estimated bus factor:** ${mentions.length ? own.busFactor : "Unavailable"}`,
    `- **Recent activity:** ${fatigue}`,
    "",
    "</details>",
    "",
    `*Heuristic signals for review planning.* · [Merge M8](https://github.com/Voyrox/Merge-M8) ${version}`,
  ].join("\n");
}

module.exports = { buildReport };
