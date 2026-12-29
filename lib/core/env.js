const fs = require("fs");
const path = require("path");

function loadEnv() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Missing GITHUB_TOKEN");

  const eventPath = process.env.GITHUB_EVENT_PATH || path.join(process.cwd(), "event.json");
  const event = JSON.parse(fs.readFileSync(eventPath, "utf8"));

  const pullRequest = event.pull_request;
  const owner = event.repository?.owner?.login;
  const repo = event.repository?.name;
  const base = pullRequest?.base;
  const baseRevision = base?.sha || `refs/remotes/origin/${base?.ref || "main"}`;

  return {
    token,
    owner,
    repo,
    pullRequest,
    baseRevision,
  };
}

module.exports = { loadEnv };
