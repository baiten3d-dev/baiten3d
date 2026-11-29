import { describe, expect, it } from "vitest";
import {
  applyRelativeLoupeDrag,
  computeInitialLoupeLogical,
  computeLoupeGeometry,
  screenPointToLoupeLogical,
} from "../../src/domain/loupe";

describe("loupe domain geometry", () => {
  it("モバイル画面(390x844)では画面幅に収まるレンズ径と読みやすい拡大倍率を算出し、画面端でクランプする", () => {
    const init = computeInitialLoupeLogical({
      logicalWidth: 760,
      logicalHeight: 1060,
      isMobile: true,
    });
    expect(init.lx).toBeGreaterThan(0);
    expect(init.lx).toBeLessThan(760);
    expect(init.ly).toBeGreaterThan(0);
    expect(init.ly).toBeLessThan(1060);

    const geo = computeLoupeGeometry({
      kind: "newspaper",
      stageWidth: 390,
      stageHeight: 844,
      logicalWidth: 760,
      logicalHeight: 1060,
      fitScale: 0.5,
      isMobile: true,
      logicalX: 760,
      logicalY: 1060,
    });
    expect(geo.diameter).toBeGreaterThanOrEqual(210);
    expect(geo.diameter).toBeLessThanOrEqual(300);
    expect(geo.diameter).toBeLessThan(390);
    expect(geo.magnifiedScale).toBeCloseTo(14.5 / 8.4, 2);
    expect(geo.screenX + geo.diameter / 2).toBeLessThanOrEqual(390 - 8);
    expect(geo.screenY + geo.diameter / 2).toBeLessThanOrEqual(844 - 8);
  });

  it("PC画面(1440x860)では大型ルーペ径と従来の拡大倍率を維持する", () => {
    const geo = computeLoupeGeometry({
      kind: "newspaper",
      stageWidth: 1440,
      stageHeight: 860,
      logicalWidth: 1660,
      logicalHeight: 1040,
      fitScale: 0.8,
      isMobile: false,
      logicalX: 1120,
      logicalY: 420,
    });
    expect(geo.diameter).toBeGreaterThanOrEqual(440);
    expect(geo.diameter).toBeLessThanOrEqual(680);
    expect(geo.magnifiedScale).toBeGreaterThan(1.5);
  });

  it("モバイル雑誌では表示倍率に応じた相対拡大倍率(1.25〜1.65x)と直径を返す", () => {
    const geo = computeLoupeGeometry({
      kind: "magazine",
      stageWidth: 390,
      stageHeight: 844,
      logicalWidth: 460,
      logicalHeight: 780,
      fitScale: 0.82,
      isMobile: true,
      logicalX: 230,
      logicalY: 320,
    });
    expect(geo.diameter).toBeLessThanOrEqual(300);
    expect(geo.magnifiedScale).toBeCloseTo(1.27, 2);
  });

  it("モバイルタッチの上方リフトは中央で指を避けつつ、紙面下端付近では自動で減衰して最下部まで届く", () => {
    const middle = screenPointToLoupeLogical({
      screenX: 195,
      screenY: 400,
      stageWidth: 390,
      stageHeight: 844,
      logicalWidth: 760,
      logicalHeight: 1060,
      fitScale: 0.5,
      touchLiftPx: 36,
    });
    const noLiftMiddle = screenPointToLoupeLogical({
      screenX: 195,
      screenY: 400,
      stageWidth: 390,
      stageHeight: 844,
      logicalWidth: 760,
      logicalHeight: 1060,
      fitScale: 0.5,
      touchLiftPx: 0,
    });
    expect(middle.ly).toBeLessThan(noLiftMiddle.ly);

    // 紙面下端 (overviewY + 1060 * 0.5 = 157 + 530 = 687) をタッチしたら最下端 1060 に到達する
    const bottom = screenPointToLoupeLogical({
      screenX: 195,
      screenY: 687,
      stageWidth: 390,
      stageHeight: 844,
      logicalWidth: 760,
      logicalHeight: 1060,
      fitScale: 0.5,
      touchLiftPx: 36,
    });
    expect(bottom.ly).toBe(1060);
  });

  it("レンズ内相対ドラッグで論理座標が滑らかに追従し範囲内へクランプされる", () => {
    const moved = applyRelativeLoupeDrag({
      startLogicalX: 380,
      startLogicalY: 500,
      deltaScreenX: -50,
      deltaScreenY: 40,
      fitScale: 0.5,
      logicalWidth: 760,
      logicalHeight: 1060,
    });
    expect(moved).toEqual({ lx: 280, ly: 580 });

    const clamped = applyRelativeLoupeDrag({
      startLogicalX: 700,
      startLogicalY: 1000,
      deltaScreenX: 300,
      deltaScreenY: 300,
      fitScale: 0.5,
      logicalWidth: 760,
      logicalHeight: 1060,
    });
    expect(clamped).toEqual({ lx: 760, ly: 1060 });
  });
});
