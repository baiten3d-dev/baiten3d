#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const cliDir = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8")
);

function parseArgs(argv) {
  const command = argv[0];
  const flags = {};
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--articles-dir" && argv[i + 1]) {
      flags.articlesDir = argv[++i];
    } else if (token === "--out-dir" && argv[i + 1]) {
      flags.outDir = argv[++i];
    } else if (token === "--site-url" && argv[i + 1]) {
      flags.siteUrl = argv[++i];
    } else if (token === "--port" && argv[i + 1]) {
      flags.port = Number(argv[++i]);
    } else if (token === "--project-dir" && argv[i + 1]) {
      flags.projectDir = argv[++i];
    }
  }
  return { command, flags };
}

function printHelp() {
  console.log(`baiten3d v${pkg.version}

使い方:
  baiten3d serve [--articles-dir articles] [--port 4173]   ローカルプレビューを起動
  baiten3d build [--articles-dir articles] [--out-dir dist] [--site-url https://...]   SEO静的サイトを生成
  baiten3d --version                                       バージョンを表示`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));

  if (!command || command === "--help" || command === "-h") {
    printHelp();
    process.exit(0);
  }

  if (command === "--version" || command === "-v") {
    console.log(pkg.version);
    process.exit(0);
  }

  const staticMod = await import(
    new URL("../dist/adapters/static/index.js", import.meta.url)
  );
  const runtimeDistDir = resolve(cliDir, "../dist/site");
  const projectDir = resolve(flags.projectDir ?? process.cwd());

  if (command === "build") {
    const result = await staticMod.buildStaticSite({
      projectDir,
      articlesDir: flags.articlesDir,
      outDir: flags.outDir,
      siteUrl: flags.siteUrl,
      runtimeDistDir,
    });
    console.log(
      `✓ 静的サイトを生成しました: ${result.outDir}（HTML ${result.htmlFileCount} 件 / 画像 ${result.assetCount} 件 / 検索インデックス ${result.searchEntryCount} 件）`
    );
    process.exit(0);
  }

  if (command === "serve") {
    const server = await staticMod.serveStaticSite({
      projectDir,
      articlesDir: flags.articlesDir,
      outDir: flags.outDir,
      port: flags.port ?? 4173,
      runtimeDistDir,
    });
    console.log(`Baiten3D プレビュー起動中: ${server.url}`);
    process.on("SIGINT", async () => {
      await server.close();
      process.exit(0);
    });
    return;
  }

  console.error(`不明なコマンドです: ${command}`);
  printHelp();
  process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
