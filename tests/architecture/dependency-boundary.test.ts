import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_DIR = resolve(import.meta.dirname, "../../src");

function collectTsFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(fullPath));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractImportSpecifiers(source: string): string[] {
  const matches = source.matchAll(/from\s+["']([^"']+)["']/g);
  return Array.from(matches, (match) => match[1] ?? "");
}

describe("クリーンアーキテクチャ依存境界", () => {
  it("domain 層は application・adapters・外部UI/3D/Node I/O へ依存しない", () => {
    const domainFiles = collectTsFiles(join(SRC_DIR, "domain"));
    for (const filePath of domainFiles) {
      const imports = extractImportSpecifiers(readFileSync(filePath, "utf8"));
      for (const specifier of imports) {
        expect(specifier).not.toMatch(/application|adapters/);
        expect(specifier).not.toMatch(/^(react|three|node:)/);
      }
    }
  });

  it("application 層は adapters 層へ依存しない", () => {
    const appFiles = collectTsFiles(join(SRC_DIR, "application"));
    for (const filePath of appFiles) {
      const imports = extractImportSpecifiers(readFileSync(filePath, "utf8"));
      for (const specifier of imports) {
        expect(specifier).not.toMatch(/adapters/);
      }
    }
  });
});
