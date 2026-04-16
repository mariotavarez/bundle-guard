# bundle-guard

> Bundle size guard for CI — fail builds when JS chunks grow too large.

<p align="center">
  <img src=".github/demo.svg" alt="bundle-guard demo" />
</p>

Track gzip sizes of your JavaScript and CSS build artifacts across every pull request. `bundle-guard` scans a build directory, compares against a stored baseline, and **exits with code 1** the moment any chunk exceeds your configured thresholds — preventing silent bundle bloat from ever reaching production.

---

## Quick start

```bash
# Run against your dist/ folder
npx bundle-guard

# Save current sizes as the baseline
npx bundle-guard --save-baseline

# Scan a custom build dir
npx bundle-guard --dir=build

# Machine-readable JSON
npx bundle-guard --format=json
```

---

## Installation

You can run `bundle-guard` ad-hoc with `npx`, or install it as a dev dependency:

```bash
npm install --save-dev bundle-guard
```

---

## How it works

1. **Scan** — walks `dist/` (or `--dir`) and gzip-compresses every `.js`, `.mjs`, `.cjs`, and `.css` file to measure its real-world transfer size.
2. **Compare** — loads `.bundle-baseline.json` from your repo root and measures the delta for each file.
3. **Report** — prints a markdown table (or JSON) with per-file sizes, changes, and pass/fail status.
4. **Exit** — exits `0` when all chunks pass, `1` when any chunk fails.

---

## Output

```
| File              | Size    | Baseline  | Change  | Status        |
| ----------------- | ------- | --------- | ------- | ------------- |
| main.js           | 142 KB  | 138 KB    | +2.9%   | ✅            |
| vendor.js         | 312 KB  | 298 KB    | +4.7%   | ✅            |
| chunk-react.js    | 89 KB   | 81 KB     | +9.9%   | ✅            |
| chunk-utils.js    | 67 KB   | 52 KB     | +28.8%  | ❌ OVER LIMIT |

> ❌ **1 chunk exceeded threshold.** See above.
```

Pipe the output directly into a GitHub PR comment using [`marocchino/sticky-pull-request-comment`](https://github.com/marocchino/sticky-pull-request-comment).

---

## Configuration

Create a `.bundleguardrc.json` in your project root:

```json
{
  "maxSizeKB": 250,
  "maxGrowthPercent": 10
}
```

| Option              | Type     | Default | Description                                              |
| ------------------- | -------- | ------- | -------------------------------------------------------- |
| `maxSizeKB`         | `number` | `250`   | Fail if any chunk's gzip size exceeds this threshold (KB) |
| `maxGrowthPercent`  | `number` | `10`    | Fail if any chunk grew more than this % vs. baseline     |

---

## Baseline management

The baseline is stored in `.bundle-baseline.json` at your project root. Commit it to version control so every branch has a reference point.

```bash
# After a clean main-branch build, save the baseline:
npx bundle-guard --save-baseline

# Commit it:
git add .bundle-baseline.json
git commit -m "chore: update bundle baseline"
```

---

## GitHub Actions integration

### Minimal CI check

```yaml
# .github/workflows/bundle-check.yml
name: Bundle Check

on:
  pull_request:
    branches: [main]

jobs:
  bundle-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: npm

      - run: npm ci

      - name: Build
        run: npm run build

      - name: Check bundle sizes
        run: npx bundle-guard --dir=dist
```

### With PR comment

Post the results as a sticky comment on every PR so reviewers see size regressions at a glance:

```yaml
name: Bundle Check

on:
  pull_request:
    branches: [main]

jobs:
  bundle-check:
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: npm

      - run: npm ci

      - name: Build
        run: npm run build

      - name: Check bundle sizes
        id: bundle
        run: |
          OUTPUT=$(npx bundle-guard --dir=dist 2>/dev/null || true)
          EXIT_CODE=$?
          echo "output<<EOF" >> $GITHUB_OUTPUT
          echo "$OUTPUT" >> $GITHUB_OUTPUT
          echo "EOF" >> $GITHUB_OUTPUT
          exit $EXIT_CODE

      - name: Comment on PR
        if: always()
        uses: marocchino/sticky-pull-request-comment@v2
        with:
          header: bundle-guard
          message: |
            ## Bundle Size Report

            ${{ steps.bundle.outputs.output }}
```

### Update baseline on merge

```yaml
name: Update Bundle Baseline

on:
  push:
    branches: [main]

jobs:
  update-baseline:
    runs-on: ubuntu-latest
    permissions:
      contents: write

    steps:
      - uses: actions/checkout@v4
        with:
          token: ${{ secrets.GITHUB_TOKEN }}

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: npm

      - run: npm ci && npm run build

      - name: Save baseline
        run: npx bundle-guard --save-baseline

      - name: Commit baseline
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add .bundle-baseline.json
          git diff --staged --quiet || git commit -m "chore: update bundle baseline [skip ci]"
          git push
```

---

## CLI flags

| Flag                | Description                                         |
| ------------------- | --------------------------------------------------- |
| `--dir=<path>`      | Build directory to scan (default: `dist`)           |
| `--format=json`     | Output machine-readable JSON instead of markdown    |
| `--save-baseline`   | Save current sizes as the new baseline and exit     |
| `--help`, `-h`      | Show help                                           |
| `--version`, `-v`   | Show version                                        |

---

## JSON output

When `--format=json` is passed, `bundle-guard` prints structured data to stdout:

```json
{
  "passed": false,
  "summary": {
    "total": 4,
    "passed": 3,
    "failed": 1,
    "newFiles": 0
  },
  "results": [
    {
      "file": "chunk-utils.js",
      "sizeKB": 67,
      "baselineKB": 52,
      "changePercent": 28.8,
      "status": "fail",
      "failReason": "Growth exceeds maxGrowthPercent (+28.8% > 10%)"
    }
  ]
}
```

---

## Requirements

- Node.js 20+
- Zero runtime dependencies

---

## License

MIT
