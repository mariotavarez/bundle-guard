import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { join, extname } from "node:path";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { Writable } from "node:stream";
import type { BundleEntry } from "./types.js";

const SUPPORTED_EXTENSIONS = new Set([".js", ".css", ".mjs", ".cjs"]);

async function gzipSize(filePath: string): Promise<number> {
  let totalBytes = 0;

  const sink = new Writable({
    write(chunk, _encoding, callback) {
      totalBytes += chunk.length;
      callback();
    },
  });

  await pipeline(createReadStream(filePath), createGzip({ level: 9 }), sink);

  return totalBytes;
}

async function walkDir(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await walkDir(fullPath);
      files.push(...nested);
    } else if (entry.isFile() && SUPPORTED_EXTENSIONS.has(extname(entry.name))) {
      files.push(fullPath);
    }
  }

  return files;
}

export async function scanDirectory(dir: string): Promise<BundleEntry[]> {
  let files: string[];
  try {
    await stat(dir);
    files = await walkDir(dir);
  } catch {
    throw new Error(`Directory not found: ${dir}`);
  }

  if (files.length === 0) {
    return [];
  }

  const entries = await Promise.all(
    files.map(async (filePath): Promise<BundleEntry> => {
      const bytes = await gzipSize(filePath);
      const relativePath = filePath.startsWith(dir + "/")
        ? filePath.slice(dir.length + 1)
        : filePath;
      return {
        file: relativePath,
        sizeBytes: bytes,
        sizeKB: Math.round((bytes / 1024) * 10) / 10,
      };
    })
  );

  return entries.sort((a, b) => a.file.localeCompare(b.file));
}
