import { describe, expect, it } from "vitest";
import {
  computeMastheadTitleSizePx,
  normalizeOverlayTone,
  publicationStyleToCssVars,
  resolvePublicationStyle,
} from "../../src/domain/publicationStyle";
import type { PublicationConfig } from "../../src/domain/types";

describe("publicationStyle（ジャンル非依存の統一スタイル解決）", () => {
  it("任意ジャンルの新聞でも accentColor・masthead・photoTreatment の宣言だけで完結して解決できる", () => {
    const customGenre: PublicationConfig = {
      id: "ramen-journal",
      title: "月刊麺類研究",
      category: "麺類・食べ歩き",
      format: "newspaper",
      theme: "classic",
      scene: "cafe-table",
      accentColor: "#6d28d9",
      paperTint: "#f4ede0",
      photoTreatment: "color",
      headlineFont: "sans",
      kioskPreview: "impact",
      masthead: {
        variant: "solid-banner",
        pattern: "dots",
        font: "serif",
        showPageLabel: true,
      },
    };

    const resolved = resolvePublicationStyle(customGenre);
    expect(resolved.accentColor).toBe("#6d28d9");
    expect(resolved.paperTint).toBe("#f4ede0");
    expect(resolved.photoTreatment).toBe("color");
    expect(resolved.headlineFont).toBe("sans");
    expect(resolved.kioskPreview).toBe("impact");
    expect(resolved.masthead.variant).toBe("solid-banner");
    expect(resolved.masthead.pattern).toBe("dots");
    expect(resolved.masthead.font).toBe("serif");
    expect(resolved.masthead.showPageLabel).toBe(true);
    expect(resolved.masthead.backgroundColor).toContain("#6d28d9");

    const vars = publicationStyleToCssVars(resolved);
    expect(vars["--baiten-accent"]).toBe("#6d28d9");
    expect(vars["--baiten-paper-tint"]).toBe("#f4ede0");
    expect(vars["--baiten-masthead-title-size"]).toBe("23.5px");
  });

  it("旧ジャンル名プリセットも互換エイリアスとして統一トークンへ解決される", () => {
    const legacy = resolvePublicationStyle({
      id: "legacy",
      title: "テスト新聞",
      category: "テスト",
      format: "newspaper",
      theme: "sports",
      scene: "morning-table",
    });
    const unified = resolvePublicationStyle({
      id: "unified",
      title: "テスト新聞",
      category: "テスト",
      format: "newspaper",
      theme: "bold",
      scene: "morning-table",
    });
    expect(legacy).toEqual(unified);
  });

  it("題字サイズ計算は文字数に応じて単調減少して1列×4段に収まる", () => {
    const s4 = computeMastheadTitleSizePx("電脳日報", true);
    const s5 = computeMastheadTitleSizePx("IT情報新聞", true);
    const s7 = computeMastheadTitleSizePx("夕刊くらし新報", true);
    const s8 = computeMastheadTitleSizePx("グリモアスポーツ", false);
    expect(s4).toBeGreaterThan(s5);
    expect(s5).toBeGreaterThan(s7);
    expect(s8).toBeGreaterThanOrEqual(19);
  });

  it("旧 overlayTone エイリアスをセマンティック名へ正規化する", () => {
    expect(normalizeOverlayTone("sports-impact")).toBe("accent");
    expect(normalizeOverlayTone("sports-yellow")).toBe("highlight");
    expect(normalizeOverlayTone("accent")).toBe("accent");
    expect(normalizeOverlayTone("highlight")).toBe("highlight");
    expect(normalizeOverlayTone("ink")).toBe("ink");
    expect(normalizeOverlayTone("paper")).toBe("paper");
  });
});
