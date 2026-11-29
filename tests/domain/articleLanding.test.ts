import { describe, expect, it } from "vitest";
import {
  resolveInitialArticleLanding,
  shouldPreserveLandedArticleSlug,
} from "../../src/domain/articleLanding";

describe("articleLanding domain", () => {
  it("記事スラッグが無い場合は none を返す", () => {
    expect(
      resolveInitialArticleLanding({
        publicationKind: "newspaper",
        isMobile: false,
        articleSlug: undefined,
      })
    ).toBe("none");
    expect(
      resolveInitialArticleLanding({
        publicationKind: "magazine",
        isMobile: true,
        articleSlug: null,
      })
    ).toBe("none");
  });

  it("新聞の個別URLは PC で紙面拡大(focus)、モバイルで切り抜き着地(clipping)を返す", () => {
    expect(
      resolveInitialArticleLanding({
        publicationKind: "newspaper",
        isMobile: false,
        articleSlug: "baiten-launch",
      })
    ).toBe("focus");
    expect(
      resolveInitialArticleLanding({
        publicationKind: "newspaper",
        isMobile: true,
        articleSlug: "baiten-launch",
      })
    ).toBe("clipping");
  });

  it("雑誌の個別URLは PC で通常ページ表示(page)、モバイルで全文リーダー着地(clipping)を返す", () => {
    expect(
      resolveInitialArticleLanding({
        publicationKind: "magazine",
        isMobile: false,
        articleSlug: "quickstart",
        sheetTemplate: "magazine-feature",
      })
    ).toBe("page");
    expect(
      resolveInitialArticleLanding({
        publicationKind: "magazine",
        isMobile: true,
        articleSlug: "quickstart",
        sheetTemplate: "magazine-feature",
      })
    ).toBe("clipping");
  });

  it("全面1画像ページ(漫画・写真集)はモバイルでも画像ページ(page)へ直接着地する", () => {
    expect(
      resolveInitialArticleLanding({
        publicationKind: "magazine",
        isMobile: true,
        articleSlug: "episode-01",
        sheetTemplate: "full-bleed-image",
      })
    ).toBe("page");
  });

  it("着地スラッグのURL維持は対象記事が表示中の間だけ true になる", () => {
    expect(
      shouldPreserveLandedArticleSlug({
        landedSlug: "quickstart",
        isCoverView: false,
        visibleArticleSlugs: ["quickstart", "baiten-config"],
      })
    ).toBe(true);
    expect(
      shouldPreserveLandedArticleSlug({
        landedSlug: "quickstart",
        isCoverView: false,
        visibleArticleSlugs: ["layout-modes"],
      })
    ).toBe(false);
    expect(
      shouldPreserveLandedArticleSlug({
        landedSlug: "quickstart",
        isCoverView: true,
        visibleArticleSlugs: ["quickstart"],
      })
    ).toBe(false);
  });
});
