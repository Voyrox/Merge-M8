function affects(f) {
  const rules = [
    [/^\.github\/workflows\//, "Workflows"],
    [/^\.github\//, "Repository Metadata"],
    [/\.(?:md|mdx|rst|adoc)$/i, "Documentation"],
  ];
  for (const [re, name] of rules) if (re.test(f)) return name;
  return "Primary Codebase";
}

function isTestFile(f) {
  return /(?:^|\/)(?:tests?|__tests__|specs?)\/|(?:[._-](?:test|spec)|(?:^|\/)test_[^/]+)\./i.test(
    f,
  );
}

function isPublicSurface(f) {
  return /(^api\/|^proto\/|^schema\/|^public\/|^include\/|routes\/|openapi|swagger)/i.test(f);
}

function isRisky(f) {
  return /(auth|billing|payments?|migrations?|infra|terraform|k8s|docker|lock|schema|proto)/i.test(
    f,
  );
}

module.exports = {
  affects,
  isTestFile,
  isPublicSurface,
  isRisky,
};
