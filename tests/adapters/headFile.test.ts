import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readHeadFile } from "../../src/adapters/fs/readHeadFile";
import { buildStaticSite } from "../../src/adapters/static/buildStaticSite";
import { serveStaticSite } from "../../src/adapters/static/serveStaticSite";

describe("headFile（Grimoire3D 互換 <head> 追記）", () => {
  it("有効な GTM script・meta・link・style・コメントを読み込み、BOMを除去する", async () => {
    const dir = await mkdtemp(join(tmpdir(), "baiten3d-head-ok-"));
    try {
      const content = [
        "<!-- GTM -->",
        '<script>(function(w,d,s,l,i){w[l]=w[l]||[];})(window,document,"script","dataLayer","GTM-XXXX");</script>',
        '<meta name="google-site-verification" content="abc123">',
        '<link rel="preconnect" href="https://www.googletagmanager.com">',
        "<style>:root { --custom-flag: 1; }</style>",
      ].join("\n");
      await writeFile(join(dir, "head.html"), `\uFEFF${content}`, "utf8");

      const result = await readHeadFile(dir, "head.html");
      expect(result).toBe(content);
      expect(await readHeadFile(dir, undefined)).toBe("");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("絶対パス・親ディレクトリ走査・プロジェクト外シンボリックリンクを拒否する", async () => {
    const parent = await mkdtemp(join(tmpdir(), "baiten3d-head-sec-"));
    const project = join(parent, "project");
    const outsideFile = join(parent, "outside.html");
    await mkdir(project, { recursive: true });
    await writeFile(outsideFile, '<meta name="x" content="1">', "utf8");
    await symlink(outsideFile, join(project, "escape.html"));

    try {
      await expect(readHeadFile(project, "/etc/hosts")).rejects.toThrow(
        /relative path/
      );
      await expect(readHeadFile(project, "../outside.html")).rejects.toThrow(
        /within the project/
      );
      await expect(readHeadFile(project, "escape.html")).rejects.toThrow(
        /within the project/
      );
      await expect(readHeadFile(project, "missing.html")).rejects.toThrow(
        /Cannot read/
      );
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("Baiten3D管理対象タグ・head外要素・不正HTMLを拒否する", async () => {
    const dir = await mkdtemp(join(tmpdir(), "baiten3d-head-invalid-"));
    try {
      const badCases: [string, RegExp][] = [
        ["<title>Override</title>", /<title> is managed/],
        ['<link rel="canonical" href="https://example.com/">', /canonical/],
        ['<link rel="icon" href="/x.ico">', /icon/],
        ['<meta charset="utf-8">', /<meta charset>/],
        ['<meta name="description" content="dup">', /description/],
        ['<meta property="og:title" content="dup">', /og:title/],
        ['<meta name="baiten-root" content="/">', /baiten-root/],
        ["<div>body element</div>", /HTML head fragment/],
      ];

      for (const [idx, [html, pattern]] of badCases.entries()) {
        const name = `bad-${idx}.html`;
        await writeFile(join(dir, name), html, "utf8");
        await expect(readHeadFile(dir, name)).rejects.toThrow(pattern);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("buildStaticSite は全出力ページへ headFile を差し込み、serveStaticSite は自動スキップする", async () => {
    const dir = await mkdtemp(join(tmpdir(), "baiten3d-head-e2e-"));
    const outDir = join(dir, "dist-site");
    try {
      await mkdir(join(dir, "articles/news"), { recursive: true });
      await writeFile(
        join(dir, "baiten.yml"),
        [
          "title: テスト売店",
          "articlesDir: articles",
          "siteUrl: https://example.com/",
          "headFile: head.html",
        ].join("\n"),
        "utf8"
      );
      await writeFile(
        join(dir, "head.html"),
        '<meta name="google-site-verification" content="gtm-test-token">\n<script>window.__GTM_TEST__=true;</script>',
        "utf8"
      );
      await writeFile(
        join(dir, "articles/news/index.md"),
        "---\ntitle: テスト新聞\ncategory: 総合\nformat: newspaper\ntheme: classic\nscene: morning-table\n---\n",
        "utf8"
      );
      await writeFile(
        join(dir, "articles/news/01-hello.md"),
        "---\ntitle: 初回記事\npublishedAt: 2026-11-30\nsummary: テスト要約\n---\n本文テストです。\n",
        "utf8"
      );

      // 1) build では全HTMLページへ <meta charset="UTF-8"> 直後に差し込まれる
      await buildStaticSite({ projectDir: dir, outDir });
      for (const rel of [
        "index.html",
        "news/index.html",
        "news/hello/index.html",
        "news/archive/index.html",
      ]) {
        const html = await readFile(join(outDir, rel), "utf8");
        expect(html).toContain('content="gtm-test-token"');
        expect(html).toContain("window.__GTM_TEST__=true;");
        expect(html.indexOf('<meta charset="UTF-8">')).toBeLessThan(
          html.indexOf("gtm-test-token")
        );
      }

      // 2) serve（ライブプレビュー）では解析タグ発火を避けるため自動スキップ
      const server = await serveStaticSite({
        projectDir: dir,
        port: 0,
        watchFiles: false,
      });
      try {
        const res = await fetch(server.url);
        const previewHtml = await res.text();
        expect(previewHtml).not.toContain("gtm-test-token");
        expect(previewHtml).not.toContain("__GTM_TEST__");
      } finally {
        await server.close();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
