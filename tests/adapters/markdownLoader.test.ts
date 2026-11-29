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

const PROJECT_DIR = resolve(import.meta.dirname, "../..");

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
  it("公式ドキュメント兼デモの4新聞＋4雑誌・通常号自動押し出し・号外・特集号・参照アセットを読み込める", async () => {
    const config = await loadBaitenConfig(PROJECT_DIR);
    expect(config.title).toBe("本日の新聞");
    expect(config.articlesDir).toBe("docs");
    expect(config.navigation?.headerLinks?.length).toBeGreaterThan(0);

    const { site, assets } = await loadArticlesDirectory(
      join(PROJECT_DIR, config.articlesDir ?? "docs"),
      {
        title: config.title,
        description: config.description,
        entryViewOverride: config.entryView,
        navigation: config.navigation,
      }
    );

    expect(site.entryView).toBe("stand");
    expect(site.publications).toHaveLength(8);

    const gettingStarted = site.publications.find(
      (p) => p.config.id === "getting-started"
    );
    expect(gettingStarted?.config.format).toBe("magazine");
    expect(gettingStarted?.writingMode).toBe("horizontal-tb");
    expect(gettingStarted?.readingDirection).toBe("ltr");

    const writingSyntax = site.publications.find(
      (p) => p.config.id === "writing-syntax"
    );
    expect(writingSyntax?.config.format).toBe("magazine");
    expect(writingSyntax?.writingMode).toBe("horizontal-tb");
    expect(writingSyntax?.readingDirection).toBe("ltr");

    const publishingGuide = site.publications.find(
      (p) => p.config.id === "publishing-guide"
    );
    expect(publishingGuide?.config.format).toBe("magazine");
    expect(publishingGuide?.writingMode).toBe("horizontal-tb");
    expect(publishingGuide?.readingDirection).toBe("ltr");
    expect(publishingGuide?.config.binding).toBe("saddle");

    const comicGuide = site.publications.find(
      (p) => p.config.id === "comic-guide"
    );
    expect(comicGuide?.config.format).toBe("magazine");
    expect(comicGuide?.readingDirection).toBe("rtl");
    expect(comicGuide?.config.binding).toBe("saddle");
    expect(comicGuide?.editions[0]?.sheets).toHaveLength(8);
    expect(
      comicGuide?.editions[0]?.sheets.every(
        (sheet) => sheet.template === "full-bleed-image"
      )
    ).toBe(true);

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
