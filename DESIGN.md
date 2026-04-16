# bundle-guard — Design Document

> Architectural decisions, constraints, and philosophy behind `bundle-guard`.
> Inspired by the [VoltAgent awesome-design-md](https://github.com/voltagent/awesome-design-md) Node.js design document style.

---

## Problem statement

JavaScript bundle bloat is invisible until it hurts users. Teams ship performance regressions not because they don't care, but because there is no friction at the right moment — the pull request review. `bundle-guard` inserts that friction: a zero-dependency CLI that makes bundle growth a first-class CI signal, not an afterthought.

---

## Goals

- **Zero dependencies at runtime.** No `zlib` npm wrapper, no `glob` package — only Node.js built-ins. Keeps the tool trustworthy and fast to install via `npx`.
- **ESM-native.** Pure `"type": "module"` throughout. No CommonJS interop shims, no dual packaging complexity.
- **Deterministic gzip.** Use Node's built-in `zlib.createGzip` at level 9. The same algorithm and level are used by most CDNs, making the numbers meaningful.
- **CI-first output.** The default format is a GitHub-flavored markdown table that can be pasted into a PR comment as-is. JSON is available for pipeline integrations that need structured data.
- **Fail loudly, pass silently.** Exit 1 on threshold violation, exit 0 otherwise. No noise when everything is fine.

---

## Non-goals

- **No bundler integration.** `bundle-guard` is bundler-agnostic. It reads the output directory, not the bundler's module graph. Works with Vite, Webpack, Rollup, esbuild, Parcel, or any other tool that produces files on disk.
- **No tree-shaking analysis.** Duplicate module detection and unused export analysis are out of scope. Use [`bundle-buddy`](https://github.com/samccone/bundle-buddy) or [`webpack-bundle-analyzer`](https://github.com/webpack-contrib/webpack-bundle-analyzer) for that.
- **No brotli.** Brotli sizes depend on the server's compression quality setting. Gzip at level 9 is reproducible and universally understood.

---

## Architecture

```
src/
├── index.ts      CLI entry — arg parsing, orchestration, process.exit
├── scanner.ts    Filesystem walk + gzip measurement (pure I/O)
├── compare.ts    Threshold logic, baseline diffing (pure functions)
├── reporter.ts   Markdown / JSON formatting (pure functions)
└── types.ts      Shared TypeScript interfaces and default config
```

### Data flow

```
argv
  └─► parseArgs()
        └─► loadConfig()  (.bundleguardrc.json)
              └─► scanDirectory()   ← walks dist/, measures gzip
                    └─► loadBaseline()  (.bundle-baseline.json)
                          └─► compareToBaseline()   ← pure diff logic
                                └─► formatMarkdown() | formatJson()
                                      └─► stdout + process.exit(0|1)
```

The pipeline is intentionally linear. Each stage receives plain data from the previous one; there is no shared mutable state.

---

## Key implementation decisions

### Gzip via stream pipeline

Each file is measured by streaming it through `zlib.createGzip` into a byte-counting `Writable` sink. This avoids loading the entire file into memory — important for large vendor bundles. The `pipeline` utility from `node:stream/promises` ensures back-pressure is respected and errors surface as rejections.

```typescript
await pipeline(createReadStream(filePath), createGzip({ level: 9 }), sink);
```

### Relative paths as keys

Baseline entries are keyed by the path relative to the scanned directory (e.g., `assets/main-abc123.js`), not the absolute path. This makes baselines portable across machines and CI environments.

### Config merging

`.bundleguardrc.json` is shallowly merged with `DEFAULT_CONFIG`. Unknown keys are silently ignored. This allows future config additions without breaking existing configs.

### Exit code semantics

| Exit code | Meaning                                       |
| --------- | --------------------------------------------- |
| `0`       | All chunks within threshold (or baseline saved) |
| `1`       | One or more chunks exceeded threshold         |

`process.exit()` is only called from `main()` and error handlers — never from library functions. This keeps `scanner`, `compare`, and `reporter` testable without process teardown side-effects.

---

## File format: `.bundle-baseline.json`

```json
{
  "generatedAt": "2025-04-16T12:00:00.000Z",
  "entries": {
    "main.js": 145408,
    "vendor.js": 319488,
    "chunk-react.js": 91136,
    "chunk-utils.js": 53248
  }
}
```

Values are raw gzip bytes (not KB). KB values shown in the UI are rounded for readability, but precision is preserved in the baseline to avoid rounding drift across many saves.

---

## Threshold evaluation order

For each file, thresholds are evaluated in this order:

1. **Absolute size** (`maxSizeKB`): Does the gzip size exceed the cap regardless of history?
2. **Growth rate** (`maxGrowthPercent`): Did the file grow more than the allowed percentage vs. baseline?

Both checks are independent. A file can fail one, the other, or both. The `failReason` field in JSON output specifies which threshold was violated.

New files (no baseline entry) are only checked against the absolute size threshold.

---

## Future considerations

- **`--threshold` flag**: Per-file threshold overrides in `.bundleguardrc.json` (e.g., `"thresholds": { "vendor.js": { "maxSizeKB": 400 } }`).
- **Brotli option**: `--compression=brotli` for teams whose CDN supports it.
- **GitHub Annotations**: `--github-annotations` flag to emit `::error` workflow commands for inline diff annotations.
- **Historical trending**: Store multiple baselines with timestamps to chart growth over time.
- **Watch mode**: `--watch` for local development feedback during incremental builds.
