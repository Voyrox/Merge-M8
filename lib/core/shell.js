function git(...args) {
  const result = Bun.spawnSync(["git", ...args], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  if (!result.success) {
    throw new Error(
      result.stderr.toString("utf8").trim() || `Git exited with status ${result.exitCode}`,
    );
  }
  return result.stdout.toString("utf8");
}

module.exports = { git };
