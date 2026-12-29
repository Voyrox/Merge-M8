# Merge M8

Merge M8 turns a pull request into a review brief: what changed, which issues need attention, and who is already on the review. It updates one PR comment as the work changes and puts the same brief in the Actions run summary.

## What reviewers see

> **🟠 Medium change risk** · Safety score **68/100** · Open for review
>
> - **Overlapping changes:** Coordinate merge order with #41 and check the shared files.
> - **Public interface changed:** Ask a reviewer to check compatibility.
> - **No test files changed:** Confirm existing coverage or add tests for the changed behavior.

Below the priorities, reviewers get the diff size, affected areas, and requested reviewers. An expandable section shows the overlapping PRs, sensitive files, recent contributors, and ownership estimates. Overlap means the PRs edited the same files; it does not prove a merge conflict. Risk and ownership are estimates for planning a review.

## Install

Add `.github/workflows/merge-m8.yml` to your repository:

```yaml
name: Merge M8

on:
  pull_request:
    types:
      [
        opened,
        synchronize,
        reopened,
        ready_for_review,
        converted_to_draft,
        review_requested,
        review_request_removed,
      ]

permissions:
  contents: read
  pull-requests: write

jobs:
  report:
    if: >-
      github.event.pull_request.head.repo.full_name == github.repository &&
      github.actor != 'dependabot[bot]'
    runs-on: ubuntu-latest
    concurrency:
      group: merge-m8-${{ github.event.pull_request.number }}
      cancel-in-progress: true
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - uses: Voyrox/Merge-M8@main
```

This example tracks `main`; pin the action to a release tag or commit SHA for repeatable runs. Full checkout history is needed for churn and ownership calculations. The job skips fork and Dependabot PRs because their default workflow token cannot post comments.

## Configure

| Input               | Default                                   | Purpose                                                     |
| ------------------- | ----------------------------------------- | ----------------------------------------------------------- |
| `github_token`      | `${{ github.token }}`                     | Read pull requests and create or update the report comment. |
| `timeZone`          | `Australia/Sydney`                        | IANA time zone used to calculate late-night activity.       |
| `dangerousPatterns` | [Bundled rules](./dangerous-patterns.yml) | Optional YAML that customizes sensitive-file rules.         |

To customize rules, add a `dangerous-patterns.yml` file to the root of the repository running the action, or set `dangerousPatterns` under `with:` to take precedence:

```yaml
- uses: Voyrox/Merge-M8@main
  with:
    timeZone: America/New_York
    dangerousPatterns: |
      banned:
        - pattern: ^config/local\.json$
          reason: Local configuration
      allowed:
        - \.example$
```

Patterns are case-insensitive regular expressions matched against file paths. A section with at least one valid pattern replaces the corresponding bundled section. Matching allow rules take precedence over banned rules.

## Develop

Use Node.js 24 or later and Bun:

```sh
bun install --frozen-lockfile
bun run lint
bun run format
bun run test
```
