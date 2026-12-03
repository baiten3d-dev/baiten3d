import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildStaticSite } from "../../src/adapters/static/buildStaticSite";
import { serveStaticSite } from "../../src/adapters/static/serveStaticSite";

const PROJECT_DIR = resolve(import.meta.dirname, "../..");

describe("静的SEOサイト生成とプレビュー配信", () => {
  it("永久不変記事URL・canonical・JSON-LD・抜粋非重複・アーカイブ・sitemapを正しく出力する", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "baiten3d-static-test-"));
    try {
      const result = await buildStaticSite({
        projectDir: PROJECT_DIR,
        outDir,
      });

      expect(result.htmlFileCount).toBeGreaterThanOrEqual(20);
      expect(result.assetCount).toBeGreaterThanOrEqual(4);
      expect(result.searchEntryCount).toBeGreaterThanOrEqual(16);

      // 1. 個別記事（永久不変URL）に全文・自己参照canonical・NewsArticle JSON-LD・パンくずが入る
      const articleHtml = await readFile(
        join(outDir, "it-news/webgpu-era/index.html"),
        "utf8"
      );
      expect(articleHtml).toContain(
        '<link rel="canonical" href="https://baiten3d-dev.github.io/baiten3d/it-news/webgpu-era/">'
      );
      expect(articleHtml).toContain('"@type":"NewsArticle"');
      expect(articleHtml).toContain('"@type":"BreadcrumbList"');
      expect(articleHtml).toContain("baiten-figure--code");
      expect(articleHtml).toContain("baiten-figure--table");
      expect(articleHtml).toContain("baiten-figure--mermaid");

      // 2. 最新号ページは自己参照canonicalを持ち、記事全文の重複は含まない（見出し・抜粋＋リンクのみ）
      const latestHtml = await readFile(
        join(outDir, "it-news/index.html"),
        "utf8"
      );
      expect(latestHtml).toContain(
        '<link rel="canonical" href="https://baiten3d-dev.github.io/baiten3d/it-news/">'
      );
      expect(latestHtml).toContain('href="../it-news/webgpu-era/"');
      expect(latestHtml).not.toContain("baiten-figure--mermaid");

      // 3. 全記事アーカイブは最新号から押し出された過去記事も含む全リンクを持つ
      const archiveHtml = await readFile(
        join(outDir, "it-news/archive/index.html"),
        "utf8"
      );
      expect(archiveHtml).toContain(
        '<link rel="canonical" href="https://baiten3d-dev.github.io/baiten3d/it-news/archive/">'
      );
      expect(archiveHtml).toContain("paper-lighting-design");
      expect(archiveHtml).toContain("extra-v1-launch");

      // 4. sitemap.xml と search-index.json と favicon.svg
      const sitemap = await readFile(join(outDir, "sitemap.xml"), "utf8");
      expect(sitemap).toContain(
        "<loc>https://baiten3d-dev.github.io/baiten3d/it-news/webgpu-era/</loc>"
      );
      expect(sitemap).toContain(
        "<loc>https://baiten3d-dev.github.io/baiten3d/it-news/archive/</loc>"
      );
      // 過去号・号外は sitemap に入り、最新号と重複する editions/{latestId}/ は重複収録しない
      expect(sitemap).toContain(
        "<loc>https://baiten3d-dev.github.io/baiten3d/it-news/editions/extra-v1-launch/</loc>"
      );
      expect(sitemap).not.toContain(
        "<loc>https://baiten3d-dev.github.io/baiten3d/writing-syntax/editions/issue-101/</loc>"
      );
      // 最新号の editions HTML 自体は生成され、canonical は媒体トップへ統一される
      const latestEditionHtml = await readFile(
        join(outDir, "writing-syntax/editions/issue-101/index.html"),
        "utf8"
      );
      expect(latestEditionHtml).toContain(
        '<link rel="canonical" href="https://baiten3d-dev.github.io/baiten3d/writing-syntax/">'
      );

      const searchJson = JSON.parse(
        await readFile(join(outDir, "search-index.json"), "utf8")
      );
      expect(
        searchJson.some(
          (entry: { slug: string; editionKind: string }) =>
            entry.slug === "extra-v1-launch" && entry.editionKind === "extra"
        )
      ).toBe(true);
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });

  it("プレビューサーバーが gzip 配信と個別記事・トップページ応答を行える", async () => {
    const server = await serveStaticSite({
      projectDir: PROJECT_DIR,
      port: 0,
      watchFiles: false,
    });
    try {
      const rootRes = await fetch(server.url);
      expect(rootRes.status).toBe(200);
      expect(rootRes.headers.get("content-type")).toContain("text/html");
      const rootHtml = await rootRes.text();
      expect(rootHtml).toContain("バイテン開発新報");
      expect(rootHtml).toContain("バイテン速報");
      expect(rootHtml).toContain("日刊バイテン経済");
      expect(rootHtml).toContain("夕刊バイテン");

      const articleRes = await fetch(`${server.url}it-news/webgpu-era/`);
      expect(articleRes.status).toBe(200);
      const articleHtml = await articleRes.text();
      expect(articleHtml).toContain("Baiten3D 立体出版が本格始動");
    } finally {
      await server.close();
    }
  });

  it("サブパス付き siteUrl（/baiten/）でも canonical・sitemap・相対 baiten-root が破綻せず生成される", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "baiten3d-subpath-test-"));
    try {
      await buildStaticSite({
        projectDir: PROJECT_DIR,
        outDir,
        siteUrl: "https://example.com/baiten",
      });

      const rootHtml = await readFile(join(outDir, "index.html"), "utf8");
      expect(rootHtml).toContain(
        '<link rel="canonical" href="https://example.com/baiten/">'
      );
      expect(rootHtml).toContain('<meta name="baiten-root" content="./">');

      const articleHtml = await readFile(
        join(outDir, "it-news/webgpu-era/index.html"),
        "utf8"
      );
      expect(articleHtml).toContain(
        '<link rel="canonical" href="https://example.com/baiten/it-news/webgpu-era/">'
      );
      expect(articleHtml).toContain(
        '<meta name="baiten-root" content="../../">'
      );

      const sitemap = await readFile(join(outDir, "sitemap.xml"), "utf8");
      expect(sitemap).toContain(
        "<loc>https://example.com/baiten/it-news/webgpu-era/</loc>"
      );
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });

  it("静的本文へ誤った dir=rtl を付けず、非JSフォールバック配色とJS起動時の初期描画FOUC防止を出力する", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "baiten3d-fouc-test-"));
    const runtimeDir = await mkdtemp(join(tmpdir(), "baiten3d-runtime-test-"));
    try {
      const { mkdir, writeFile } = await import("node:fs/promises");
      await mkdir(join(runtimeDir, "assets"), { recursive: true });
      await writeFile(join(runtimeDir, "assets/index-test.css"), "body{}");
      await writeFile(join(runtimeDir, "assets/index-test.js"), "export {};");
      await writeFile(
        join(runtimeDir, "index.html"),
        '<!doctype html><html><head><link rel="stylesheet" href="./assets/index-test.css"></head><body><script type="module" src="./assets/index-test.js"></script></body></html>'
      );

      await buildStaticSite({
        projectDir: PROJECT_DIR,
        outDir,
        runtimeDistDir: runtimeDir,
      });

      const editionHtml = await readFile(
        join(outDir, "it-news/index.html"),
        "utf8"
      );
      const articleHtml = await readFile(
        join(outDir, "it-news/webgpu-era/index.html"),
        "utf8"
      );

      for (const html of [editionHtml, articleHtml]) {
        expect(html).not.toContain('dir="rtl"');
        expect(html).toContain(
          '#baiten-root>main[class^="baiten-ssr-"]{max-width:56rem;'
        );
        expect(html).toContain(
          'html.baiten-js-booting #baiten-root>main[class^="baiten-ssr-"]{opacity:0;pointer-events:none;}'
        );
        expect(html).toContain(
          'document.documentElement.classList.add("baiten-js-booting")'
        );
        expect(html).toContain("window.__baitenBootTimer=setTimeout");
      }
    } finally {
      await rm(outDir, { recursive: true, force: true });
      await rm(runtimeDir, { recursive: true, force: true });
    }
  });
});
