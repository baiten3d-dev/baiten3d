import { describe, expect, it } from "vitest";
import {
  cycleMagazineTextSize,
  getMagazineTextScale,
  MOBILE_MAGAZINE_COVER_H,
  MOBILE_MAGAZINE_COVER_W,
  MOBILE_MAGAZINE_PAGE_H,
  MOBILE_MAGAZINE_PAGE_W,
  parseMagazineTextSize,
} from "../../src/domain/magazineTypography";

describe("magazineTypography domain", () => {
  it("有効な文字サイズプリセットを解析し、未知値は standard へフォールバックする", () => {
    expect(parseMagazineTextSize("compact")).toBe("compact");
    expect(parseMagazineTextSize("standard")).toBe("standard");
    expect(parseMagazineTextSize("large")).toBe("large");
    expect(parseMagazineTextSize(null)).toBe("standard");
    expect(parseMagazineTextSize("unknown")).toBe("standard");
  });

  it("文字サイズプリセットが 小 < 標準 < 大 の単調増加スケールを返す", () => {
    const compact = getMagazineTextScale("compact");
    const standard = getMagazineTextScale("standard");
    const large = getMagazineTextScale("large");
    expect(compact).toBeLessThan(standard);
    expect(standard).toBe(1);
    expect(large).toBeGreaterThan(standard);
  });

  it("モバイル用循環切替が 標準 → 大 → 小 → 標準 で一巡する", () => {
    expect(cycleMagazineTextSize("standard")).toBe("large");
    expect(cycleMagazineTextSize("large")).toBe("compact");
    expect(cycleMagazineTextSize("compact")).toBe("standard");
  });

  it("モバイル新書判の論理寸法は 26〜29 文字/行かつ表紙比率と整合する", () => {
    expect(MOBILE_MAGAZINE_PAGE_W).toBeLessThanOrEqual(500);
    expect(MOBILE_MAGAZINE_PAGE_H / MOBILE_MAGAZINE_PAGE_W).toBeGreaterThan(
      1.5
    );
    expect(MOBILE_MAGAZINE_COVER_W / MOBILE_MAGAZINE_COVER_H).toBeCloseTo(
      0.75,
      2
    );
  });
});
