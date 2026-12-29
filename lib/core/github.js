const commentMarker = "<!-- Merge M8 Report -->";

function createGitHubClient({ token, owner, repo }) {
  const api = process.env.GITHUB_API_URL || "https://api.github.com";
  const repoUrl = `${api}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  async function request(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (!response.ok) {
      throw new Error(
        `GitHub API ${response.status} ${response.statusText}: ${await response.text()}`,
      );
    }
    return response;
  }

  async function* pages(endpoint) {
    const separator = endpoint.includes("?") ? "&" : "?";
    let url = `${repoUrl}${endpoint}${separator}per_page=100`;
    while (url) {
      const response = await request(url);
      yield await response.json();

      const next = response.headers.get("link")?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
      if (!next) return;
      const nextUrl = new URL(next, url);
      if (nextUrl.origin !== new URL(repoUrl).origin) {
        throw new Error("GitHub API returned a pagination link on a different origin");
      }
      url = nextUrl.href;
    }
  }

  async function list(endpoint, limit = Infinity) {
    const items = [];
    for await (const page of pages(endpoint)) {
      items.push(...page);
      if (items.length >= limit) return items.slice(0, limit);
    }
    return items;
  }

  async function getFiles(prNumber) {
    const files = await list(`/pulls/${prNumber}/files`);
    return files.map((file) => file.filename);
  }

  async function prFilesAndConflicts(prNumber) {
    const [files, openPRs] = await Promise.all([
      getFiles(prNumber),
      // Scan at most 30 other PRs to bound API usage.
      list("/pulls?state=open", 31),
    ]);
    const others = openPRs.filter((pr) => pr.number !== prNumber).slice(0, 30);
    const fileSet = new Set(files);
    const overlaps = [];

    for (const pr of others) {
      const otherFiles = await getFiles(pr.number);
      const overlap = otherFiles.filter((file) => fileSet.has(file)).length;
      if (overlap) overlaps.push({ number: pr.number, title: pr.title, overlap });
    }

    overlaps.sort((a, b) => b.overlap - a.overlap);
    return { files, overlaps: overlaps.slice(0, 5) };
  }

  async function upsertComment(prNumber, report) {
    const endpoint = `/issues/${prNumber}/comments`;
    const body = JSON.stringify({ body: `${commentMarker}\n${report}` });
    for await (const page of pages(endpoint)) {
      const existing = page.find((comment) => comment.body?.includes(commentMarker));
      if (existing) {
        await request(`${repoUrl}/issues/comments/${existing.id}`, { method: "PATCH", body });
        return;
      }
    }
    await request(`${repoUrl}${endpoint}`, { method: "POST", body });
  }

  return {
    prFilesAndConflicts,
    getCommits: (prNumber) => list(`/pulls/${prNumber}/commits`),
    upsertComment,
  };
}

module.exports = { createGitHubClient };
