export interface BundleEntry {
  file: string;
  sizeBytes: number;
  sizeKB: number;
}

export interface BaselineData {
  generatedAt: string;
  entries: Record<string, number>; // file -> sizeBytes
}

export interface CompareResult {
  file: string;
  sizeBytes: number;
  sizeKB: number;
  baselineBytes: number | null;
  baselineKB: number | null;
  changeBytes: number | null;
  changePercent: number | null;
  status: "pass" | "fail" | "new";
  failReason?: string | undefined;
}

export interface Config {
  maxSizeKB: number;
  maxGrowthPercent: number;
}

export interface CliOptions {
  dir: string;
  format: "markdown" | "json";
  saveBaseline: boolean;
  config: Config;
}

export const DEFAULT_CONFIG: Config = {
  maxSizeKB: 250,
  maxGrowthPercent: 10,
};
