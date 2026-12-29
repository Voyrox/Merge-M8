# Merge M8

Merge M8 turns a pull request into a review brief: what changed, which issues need attention, and who is already on the review. It updates one PR comment as the work changes and puts the same brief in the Actions run summary.

## What reviewers see

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/report-dark.png">
  <img src="./assets/image.png" alt="Merge M8 pull request review showing a risk callout, three review priorities, a change snapshot, and expandable walkthrough and risk evidence">
</picture>

The report leads with review priorities and shows the diff size and requested reviewers in one compact snapshot. Reviewers can expand the changed-file walkthrough or inspect overlapping PRs, sensitive artifacts, and ownership estimates. A file overlap is a coordination signal, not a confirmed merge conflict.

<details>
<summary>See a live pull request screenshot</summary>

<!-- live-report-screenshot:start -->

![Merge M8 report on pull request #22 with the changed-file walkthrough expanded](./assets/live-pr-walkthrough.png)

[Open the original GitHub comment](https://github.com/Voyrox/Merge-M8/pull/22#issuecomment-8188407573).
<!-- live-report-screenshot:end -->

</details>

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
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: Voyrox/Merge-M8@main
```

This example tracks `main`; pin the action to a release tag or commit SHA for repeatable runs. The action sets up Bun automatically. Full checkout history is needed for churn and ownership calculations. The job skips fork and Dependabot PRs because their default workflow token cannot post comments.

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

Use Bun 1.5 or later:

```sh
bun install --frozen-lockfile
bun run lint
bun run format
bun run test
```

### Refresh the README screenshots

```sh
bun run screenshots
```

This installs Playwright Chromium if needed and renders the light and dark previews from the current report code. To also capture a public GitHub report with its walkthrough expanded and update the README's source link, pass the report comment's permalink:

```sh
bun run screenshots --comment 'https://github.com/Voyrox/Merge-M8/pull/22#issuecomment-8188407573'
```

On GitHub, run **Actions → Refresh report screenshots** to download the PNGs and README as an artifact. Enable **Open a pull request** to have the workflow publish a PR when files change. PR creation requires either the repository's **Allow GitHub Actions to create and approve pull requests** setting or a `PREVIEW_PR_TOKEN` secret with Contents and Pull requests write access.

From the GitHub CLI, request the same workflow with:

```sh
gh workflow run refresh-report-screenshots.yml -f open_pr=true
```
