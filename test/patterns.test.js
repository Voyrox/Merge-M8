const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, onTestFinished } = require("bun:test");
const { ownershipFingerprint } = require("../lib/core/analytics");
const { dangerousPatterns, findSensitiveFiles } = require("../lib/core/patterns");
const { git } = require("../lib/core/shell");

test("keeps Git status and ownership for paths containing spaces and brackets", () => {
  const cwd = process.cwd();
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "merge-m8-"));
  const previousPatterns = process.env.DANGEROUS_PATTERNS;
  const previousFile = process.env.DANGEROUS_PATTERNS_FILE;
  onTestFinished(() => {
    process.chdir(cwd);
    fs.rmSync(repo, { recursive: true, force: true });
    if (previousPatterns === undefined) delete process.env.DANGEROUS_PATTERNS;
    else process.env.DANGEROUS_PATTERNS = previousPatterns;
    if (previousFile === undefined) delete process.env.DANGEROUS_PATTERNS_FILE;
    else process.env.DANGEROUS_PATTERNS_FILE = previousFile;
  });
  process.chdir(repo);
  delete process.env.DANGEROUS_PATTERNS;
  delete process.env.DANGEROUS_PATTERNS_FILE;

  git("init", "--quiet");
  git("config", "user.name", "Merge M8");
  git("config", "user.email", "merge-m8@example.invalid");
  git("config", "diff.renames", "true");
  fs.writeFileSync("local config.txt", "original config\n");
  git("add", ".");
  git("commit", "--quiet", "--no-gpg-sign", "-m", "Base");

  const renamed = "local credentials [config].txt";
  const added = "new private key.pem";
  git("mv", "local config.txt", renamed);
  fs.writeFileSync(added, "test fixture\n");
  git("add", ".");
  git("commit", "--quiet", "--no-gpg-sign", "-m", "Change");

  const comparison = "HEAD~1...HEAD";
  assert.deepEqual(
    findSensitiveFiles(comparison, [renamed, added]).map(({ file, status }) => [file, status]),
    [
      [renamed, "R100"],
      [added, "A"],
    ],
  );
  assert.deepEqual(ownershipFingerprint([renamed]).contributors, ["Merge M8"]);

  process.env.DANGEROUS_PATTERNS = "allowed:\n  - pattern: credentials\n";
  assert.equal(dangerousPatterns().allowed[0].source, "credentials");
  assert.deepEqual(
    findSensitiveFiles(comparison, [renamed, added]).map(({ file }) => file),
    [added],
  );
});
