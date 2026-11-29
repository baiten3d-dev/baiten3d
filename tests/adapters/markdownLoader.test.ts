import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadArticlesDirectory,
  loadBaitenConfig,
} from "../../src/adapters/fs/loadArticlesDirectory";
import {
  MarkdownParseError,
  parseMarkdownArticle,
} from "../../src/adapters/markdown/renderMarkdown";

const EXAMPLE_DIR = resolve(import.meta.dirname, "../../examples/newsstand");

describe("Markdown 解析と横組み図表ボックス抽出", () => {
  it("コードブロック・表・Mermaid図・見出しIDを正しく構造化HTMLへ変換する", async () => {
    const raw = `---
title: テスト記事
publishedAt: "2026-11-28"
---

# テスト記事

最初の導入段落です。

## コードと表

\`\`\`ts
export const answer = 42;
\`\`\`

| 項目 | 値 |
| --- | --- |
| LCP | 0.8s |

\`\`\`mermaid
flowchart LR
  A --> B
\`\`\`
`;
    const article = await parseMarkdownArticle(
      raw,
      "01-test.md",
      "/tmp/01-test.md"
    );

    expect(article.slug).toBe("test");
    expect(article.title).toBe("テスト記事");
    expect(article.summary).toBe("最初の導入段落です。");
    expect(article.headings).toEqual([
      { id: "sec-1", level: 2, text: "コードと表" },
    ]);
    expect(article.figures?.map((f) => f.kind)).toEqual([
      "code",
      "table",
      "mermaid",
    ]);
    expect(article.bodyHtml).toContain("baiten-figure--code");
    expect(article.bodyHtml).toContain("baiten-figure--table");
    expect(article.bodyHtml).toContain("baiten-figure--mermaid");
  });

  it("壊れた YAML front matter で明快な MarkdownParseError を送出する", async () => {
    const broken = `---
title: [unclosed
---
本文`;
    await expect(
      parseMarkdownArticle(broken, "broken.md", "/tmp/broken.md")
    ).rejects.toThrow(MarkdownParseError);
  });
});

describe("新聞社ディレクトリ読込と号編成", () => {
  it("サンプル4新聞社・通常号自動押し出し・号外・特集号・参照アセットを読み込める", async () => {
    const config = await loadBaitenConfig(EXAMPLE_DIR);
    expect(config.title).toBe("本日の新聞");

    const { site, assets } = await loadArticlesDirectory(
      join(EXAMPLE_DIR, "articles"),
      {
        title: config.title,
        description: config.description,
        entryViewOverride: config.entryView,
      }
    );

    expect(site.entryView).toBe("stand");
    expect(site.publications).toHaveLength(7);

    const monthly = site.publications.find(
      (p) => p.config.id === "monthly-pixel"
    );
    expect(monthly?.config.format).toBe("magazine");
    expect(monthly?.writingMode).toBe("horizontal-tb");
    expect(monthly?.readingDirection).toBe("ltr");

    const weekly = site.publications.find(
      (p) => p.config.id === "weekly-digital"
    );
    expect(weekly?.config.format).toBe("magazine");
    expect(weekly?.writingMode).toBe("vertical-rl");
    expect(weekly?.readingDirection).toBe("rtl");

    const comic = site.publications.find((p) => p.config.id === "comic-baiten");
    expect(comic?.config.format).toBe("magazine");
    expect(comic?.readingDirection).toBe("rtl");
    expect(comic?.sheets).toHaveLength(4);
    expect(comic?.sheets.every((s) => s.template === "full-bleed-image")).toBe(
      true
    );

    const itPaper = site.publications.find((p) => p.config.id === "it-news");
    expect(itPaper).toBeDefined();
    expect(itPaper?.config.theme).toBe("classic");
    expect(itPaper?.config.accentColor).toBe("#2c4663");
    expect(itPaper?.config.masthead?.variant).toBe("classic-frame");
    expect(itPaper?.config.masthead?.pattern).toBe("diagonal");

    // 通常号(第142号・押し出し第141号) + 号外 + 特集号 = 4号
    const kinds = itPaper?.editions.map((e) => e.kind) ?? [];
    expect(kinds).toContain("regular");
    expect(kinds).toContain("extra");
    expect(kinds).toContain("special");
    expect(itPaper?.editions.filter((e) => e.kind === "regular")).toHaveLength(
      2
    );

    // 記事URLは号から独立した永久不変URL
    const webgpuRoute = site.routes.find(
      (r) => r.publicationId === "it-news" && r.articleSlug === "webgpu-era"
    );
    expect(webgpuRoute?.canonicalPath).toBe("/it-news/webgpu-era/");

    // 4新聞社のローカルWebP画像が解決されている
    expect(assets.length).toBeGreaterThanOrEqual(4);
  });

  it("存在しない画像パスを参照するとエラーになる", async () => {
    const workDir = await mkdtemp(join(tmpdir(), "baiten-missing-img-"));
    try {
      await mkdir(join(workDir, "it-news"), { recursive: true });
      await writeFile(
        join(workDir, "it-news/01-broken.md"),
        `---
title: 画像欠損テスト
heroImage: images/not-found.webp
---
本文`
      );
      await expect(loadArticlesDirectory(workDir)).rejects.toThrow(
        /参照されている画像が見つかりません/
      );
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });
});
