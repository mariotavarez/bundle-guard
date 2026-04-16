import type { BundleEntry, BaselineData, CompareResult, Config } from "./types.js";

export function compareToBaseline(
  entries: BundleEntry[],
  baseline: BaselineData | null,
  config: Config
): { results: CompareResult[]; hasFailed: boolean } {
  const baselineMap = baseline ? baseline.entries : {};

  const results: CompareResult[] = entries.map((entry): CompareResult => {
    const baselineBytes = baselineMap[entry.file] ?? null;

    if (baselineBytes === null) {
      // New file — only check absolute size
      const failAbsolute = entry.sizeKB > config.maxSizeKB;
      return {
        file: entry.file,
        sizeBytes: entry.sizeBytes,
        sizeKB: entry.sizeKB,
        baselineBytes: null,
        baselineKB: null,
        changeBytes: null,
        changePercent: null,
        status: failAbsolute ? "fail" : "new",
        failReason: failAbsolute
          ? `Exceeds maxSizeKB (${entry.sizeKB} KB > ${config.maxSizeKB} KB)`
          : undefined,
      };
    }

    const baselineKB = Math.round((baselineBytes / 1024) * 10) / 10;
    const changeBytes = entry.sizeBytes - baselineBytes;
    const changePercent =
      baselineBytes > 0
        ? Math.round((changeBytes / baselineBytes) * 1000) / 10
        : 0;

    const failAbsolute = entry.sizeKB > config.maxSizeKB;
    const failGrowth = changePercent > config.maxGrowthPercent;

    let failReason: string | undefined;
    if (failAbsolute) {
      failReason = `Exceeds maxSizeKB (${entry.sizeKB} KB > ${config.maxSizeKB} KB)`;
    } else if (failGrowth) {
      failReason = `Growth exceeds maxGrowthPercent (+${changePercent}% > ${config.maxGrowthPercent}%)`;
    }

    return {
      file: entry.file,
      sizeBytes: entry.sizeBytes,
      sizeKB: entry.sizeKB,
      baselineBytes,
      baselineKB,
      changeBytes,
      changePercent,
      status: failAbsolute || failGrowth ? "fail" : "pass",
      failReason,
    };
  });

  const hasFailed = results.some((r) => r.status === "fail");
  return { results, hasFailed };
}

export function buildBaseline(entries: BundleEntry[]): BaselineData {
  const entriesMap: Record<string, number> = {};
  for (const e of entries) {
    entriesMap[e.file] = e.sizeBytes;
  }
  return {
    generatedAt: new Date().toISOString(),
    entries: entriesMap,
  };
}
