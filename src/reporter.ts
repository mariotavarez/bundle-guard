import type { CompareResult } from "./types.js";

function formatChange(result: CompareResult): string {
  if (result.changePercent === null) return "new";
  const sign = result.changePercent >= 0 ? "+" : "";
  return `${sign}${result.changePercent}%`;
}

function statusIcon(result: CompareResult): string {
  if (result.status === "fail") return "❌ OVER LIMIT";
  if (result.status === "new") return "🆕 new";
  return "✅";
}

function pad(str: string, len: number): string {
  return str.padEnd(len);
}

export function formatMarkdown(results: CompareResult[], hasFailed: boolean): string {
  const lines: string[] = [];

  // Calculate column widths
  const fileWidth = Math.max(4, ...results.map((r) => r.file.length));
  const sizeWidth = Math.max(4, ...results.map((r) => `${r.sizeKB} KB`.length));
  const baseWidth = Math.max(8, ...results.map((r) => (r.baselineKB !== null ? `${r.baselineKB} KB` : "—").length));
  const changeWidth = Math.max(6, ...results.map((r) => formatChange(r).length));

  const header = `| ${pad("File", fileWidth)} | ${pad("Size", sizeWidth)} | ${pad("Baseline", baseWidth)} | ${pad("Change", changeWidth)} | Status |`;
  const divider = `| ${"-".repeat(fileWidth)} | ${"-".repeat(sizeWidth)} | ${"-".repeat(baseWidth)} | ${"-".repeat(changeWidth)} | ------ |`;

  lines.push(header);
  lines.push(divider);

  for (const r of results) {
    const size = `${r.sizeKB} KB`;
    const baseline = r.baselineKB !== null ? `${r.baselineKB} KB` : "—";
    const change = formatChange(r);
    const status = statusIcon(r);
    lines.push(
      `| ${pad(r.file, fileWidth)} | ${pad(size, sizeWidth)} | ${pad(baseline, baseWidth)} | ${pad(change, changeWidth)} | ${status} |`
    );
  }

  lines.push("");

  if (hasFailed) {
    const failCount = results.filter((r) => r.status === "fail").length;
    lines.push(`> ❌ **${failCount} chunk${failCount !== 1 ? "s" : ""} exceeded threshold.** See above.`);
  } else {
    lines.push(`> ✅ **All chunks within threshold.**`);
  }

  return lines.join("\n");
}

export function formatJson(
  results: CompareResult[],
  hasFailed: boolean
): string {
  const output = {
    passed: !hasFailed,
    summary: {
      total: results.length,
      passed: results.filter((r) => r.status === "pass" || r.status === "new").length,
      failed: results.filter((r) => r.status === "fail").length,
      newFiles: results.filter((r) => r.status === "new").length,
    },
    results: results.map((r) => ({
      file: r.file,
      sizeKB: r.sizeKB,
      baselineKB: r.baselineKB,
      changePercent: r.changePercent,
      status: r.status,
      failReason: r.failReason ?? null,
    })),
  };
  return JSON.stringify(output, null, 2);
}
