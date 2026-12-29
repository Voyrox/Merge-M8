const assert = require("node:assert/strict");
const { test, spyOn, afterEach, mock } = require("bun:test");
const { createGitHubClient } = require("../lib/core/github");

afterEach(() => mock.restore());

test("reads later pages for files, commits, and the existing report comment", async () => {
  const repo = "https://api.github.com/repos/example/project";
  const firstPage = "per_page=100";
  const responses = new Map([
    [`/pulls/1/files?${firstPage}`, [[{ filename: "first.js" }], "/pulls/1/files?page=2"]],
    ["/pulls/1/files?page=2", [[{ filename: "shared.js" }]]],
    [`/pulls?state=open&${firstPage}`, [[{ number: 1 }, { number: 2, title: "Other PR" }]]],
    [`/pulls/2/files?${firstPage}`, [[{ filename: "other.js" }], "/pulls/2/files?page=2"]],
    ["/pulls/2/files?page=2", [[{ filename: "shared.js" }]]],
    [`/pulls/1/commits?${firstPage}`, [[{ sha: "first" }], "/pulls/1/commits?page=2"]],
    ["/pulls/1/commits?page=2", [[{ sha: "second" }]]],
    [`/issues/1/comments?${firstPage}`, [[{ body: "Unrelated" }], "/issues/1/comments?page=2"]],
    ["/issues/1/comments?page=2", [[{ id: 42, body: "<!-- Merge M8 Report -->\nOld" }]]],
    ["/issues/comments/42", [{}]],
    [`/issues/2/comments?${firstPage}`, [[]]],
    ["/issues/2/comments", [{}]],
  ]);

  const fetchMock = spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    assert.ok(url.startsWith(repo));
    const endpoint = url.slice(repo.length);
    assert.ok(responses.has(endpoint), `Unexpected request: ${endpoint}`);
    const [body, next] = responses.get(endpoint);
    return Response.json(body, { headers: next ? { Link: `<${repo}${next}>; rel="next"` } : {} });
  });

  const github = createGitHubClient({ token: "test-token", owner: "example", repo: "project" });
  assert.deepEqual(await github.prFilesAndConflicts(1), {
    files: ["first.js", "shared.js"],
    overlaps: [{ number: 2, title: "Other PR", overlap: 1 }],
  });
  assert.deepEqual(await github.getCommits(1), [{ sha: "first" }, { sha: "second" }]);

  await github.upsertComment(1, "Updated report");
  await github.upsertComment(2, "New report");
  const writes = fetchMock.mock.calls.filter(([, options]) => options.method);
  assert.equal(writes.length, 2);
  assert.deepEqual(
    writes.map(([url, { method, body }]) => [url, method, JSON.parse(body).body]),
    [
      [`${repo}/issues/comments/42`, "PATCH", "<!-- Merge M8 Report -->\nUpdated report"],
      [`${repo}/issues/2/comments`, "POST", "<!-- Merge M8 Report -->\nNew report"],
    ],
  );
});
