#!/usr/bin/env node
import { readFileSync } from "node:fs";

const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8")
);

const command = process.argv[2];

if (!command || command === "--help" || command === "-h") {
  console.log(`baiten3d v${pkg.version}

使い方:
  baiten3d serve [--articles-dir articles]   ローカルプレビューを起動（実装予定）
  baiten3d build [--out-dir dist]            SEO静的サイトを生成（実装予定）
  baiten3d --version                         バージョンを表示`);
  process.exit(0);
}

if (command === "--version" || command === "-v") {
  console.log(pkg.version);
  process.exit(0);
}

console.error(`未実装または不明なコマンドです: ${command}`);
process.exit(1);
