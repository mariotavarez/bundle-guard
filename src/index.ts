#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { scanDirectory } from "./scanner.js";
import { compareToBaseline, buildBaseline } from "./compare.js";
import { formatMarkdown, formatJson } from "./reporter.js";
import type { CliOptions, Config, BaselineData } from "./types.js";
import { DEFAULT_CONFIG } from "./types.js";

function parseArgs(argv: string[]): CliOptions {
  const args = argv.slice(2);
  let dir = "dist";
  let format: "markdown" | "json" = "markdown";
  let saveBaseline = false;

  for (const arg of args) {
    if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--format=json" || arg === "--json") {
      format = "json";
    } else if (arg === "--format=markdown") {
      format = "markdown";
    } else if (arg === "--save-baseline") {
      saveBaseline = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg === "--version" || arg === "-v") {
      printVersion();
      process.exit(0);
    }
  }

  return { dir, format, saveBaseline, config: DEFAULT_CONFIG };
}

function printHelp(): void {
  console.log(`
bundle-guard — Track JS bundle sizes in CI

USAGE
  npx bundle-guard [options]

OPTIONS
  --dir=<path>       Build directory to scan (default: dist)
  --format=json      Output machine-readable JSON instead of markdown
  --save-baseline    Save current sizes as the new baseline
  --help, -h         Show this help message
  --version, -v      Show version

CONFIG (.bundleguardrc.json)
  {
    "maxSizeKB": 250,        // Fail if any chunk exceeds this (gzip KB)
    "maxGrowthPercent": 10   // Fail if any chunk grew more than this % vs baseline
  }

EXIT CODES
  0  All chunks within threshold
  1  One or more chunks exceeded threshold
`.trim());
}

function printVersion(): void {
  // Resolved at runtime so the compiled output stays accurate
  try {
    const pkgPath = new URL("../package.json", import.meta.url);
    readFile(pkgPath, "utf8").then((raw) => {
      const pkg = JSON.parse(raw) as { version: string };
      console.log(pkg.version);
    });
  } catch {
    console.log("unknown");
  }
}

async function loadConfig(cwd: string): Promise<Config> {
  const rcPath = resolve(cwd, ".bundleguardrc.json");
  try {
    const raw = await readFile(rcPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<Config>;
    return {
      maxSizeKB: parsed.maxSizeKB ?? DEFAULT_CONFIG.maxSizeKB,
      maxGrowthPercent: parsed.maxGrowthPercent ?? DEFAULT_CONFIG.maxGrowthPercent,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

async function loadBaseline(cwd: string): Promise<BaselineData | null> {
  const baselinePath = resolve(cwd, ".bundle-baseline.json");
  try {
    const raw = await readFile(baselinePath, "utf8");
    return JSON.parse(raw) as BaselineData;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const cwd = process.cwd();
  const opts = parseArgs(process.argv);
  opts.config = await loadConfig(cwd);

  const absDir = resolve(cwd, opts.dir);

  if (opts.format === "markdown") {
    process.stderr.write(`\nScanning ${opts.dir}/ ...\n\n`);
  }

  let entries;
  try {
    entries = await scanDirectory(absDir);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error: ${msg}\n`);
    process.exit(1);
  }

  if (entries.length === 0) {
    process.stderr.write(`No .js/.css files found in ${opts.dir}/\n`);
    process.exit(0);
  }

  if (opts.saveBaseline) {
    const baseline = buildBaseline(entries);
    const baselinePath = resolve(cwd, ".bundle-baseline.json");
    await writeFile(baselinePath, JSON.stringify(baseline, null, 2) + "\n", "utf8");
    if (opts.format === "markdown") {
      process.stderr.write(`Baseline saved to .bundle-baseline.json (${entries.length} files)\n\n`);
    }
    process.exit(0);
  }

  const baseline = await loadBaseline(cwd);
  const { results, hasFailed } = compareToBaseline(entries, baseline, opts.config);

  if (opts.format === "json") {
    process.stdout.write(formatJson(results, hasFailed) + "\n");
  } else {
    process.stdout.write(formatMarkdown(results, hasFailed) + "\n");
  }

  process.exit(hasFailed ? 1 : 0);
}

main().catch((err) => {
  process.stderr.write(`Unexpected error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
