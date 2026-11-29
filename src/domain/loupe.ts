const NEWSPAPER_LOGICAL_BODY_PX = 8.4;

export type LoupePublicationKind = "newspaper" | "magazine";

export interface LoupeLogicalPoint {
  readonly lx: number;
  readonly ly: number;
}

export interface LoupeGeometryInput {
  readonly kind: LoupePublicationKind;
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly fitScale: number;
  readonly isMobile: boolean;
  readonly logicalX: number;
  readonly logicalY: number;
}

export interface LoupeGeometry {
  readonly diameter: number;
  readonly magnifiedScale: number;
  readonly screenX: number;
  readonly screenY: number;
  readonly rawScreenX: number;
  readonly rawScreenY: number;
}

export interface ScreenToLoupeInput {
  readonly screenX: number;
  readonly screenY: number;
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly fitScale: number;
  /** モバイルタッチ時に指で文字が隠れないよう上方へ浮かせる量 (px) */
  readonly touchLiftPx?: number;
}

export interface RelativeLoupeDragInput {
  readonly startLogicalX: number;
  readonly startLogicalY: number;
  readonly deltaScreenX: number;
  readonly deltaScreenY: number;
  readonly fitScale: number;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * 虫眼鏡モード開始時の初期論理座標を算出する。
 * PC 見開きでは右面（1面トップ付近）、モバイル単面では中央やや上の本文領域に配置する。
 */
export function computeInitialLoupeLogical(input: {
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly isMobile: boolean;
}): LoupeLogicalPoint {
  return {
    lx: Math.round(input.logicalWidth * (input.isMobile ? 0.52 : 0.67)),
    ly: Math.round(input.logicalHeight * (input.isMobile ? 0.36 : 0.4)),
  };
}

/**
 * 新聞・雑誌（PC / モバイル共通）の光学虫眼鏡の直径・拡大倍率・クランプ済み画面座標を算出する。
 */
export function computeLoupeGeometry(input: LoupeGeometryInput): LoupeGeometry {
  const {
    kind,
    stageWidth,
    stageHeight,
    logicalWidth,
    logicalHeight,
    fitScale,
    isMobile,
    logicalX,
    logicalY,
  } = input;

  const diameter = isMobile
    ? Math.round(
        Math.max(210, Math.min(stageWidth * 0.68, stageHeight * 0.4, 300))
      )
    : kind === "newspaper"
      ? Math.round(
          Math.max(440, Math.min(stageHeight * 0.8, stageWidth * 0.44, 680))
        )
      : Math.round(
          Math.max(420, Math.min(640, Math.min(stageWidth, stageHeight) * 0.68))
        );

  const magnifiedScale =
    kind === "newspaper"
      ? isMobile
        ? 14.5 / NEWSPAPER_LOGICAL_BODY_PX
        : clamp(11.5 + (stageWidth - 1024) * 0.005, 12.5, 16) /
          NEWSPAPER_LOGICAL_BODY_PX
      : isMobile
        ? Number(clamp(fitScale * 1.55, 1.25, 1.65).toFixed(2))
        : 1.55;

  const overviewX = (stageWidth - logicalWidth * fitScale) / 2;
  const overviewY = (stageHeight - logicalHeight * fitScale) / 2;
  const rawScreenX = overviewX + logicalX * fitScale;
  const rawScreenY = overviewY + logicalY * fitScale;

  const radius = diameter / 2;
  const edgeMargin = isMobile ? 8 : 12;
  const minLensX = Math.min(stageWidth / 2, radius + edgeMargin);
  const maxLensX = Math.max(stageWidth / 2, stageWidth - radius - edgeMargin);
  const minLensY = Math.min(stageHeight / 2, radius + edgeMargin);
  const maxLensY = Math.max(stageHeight / 2, stageHeight - radius - edgeMargin);

  return {
    diameter,
    magnifiedScale,
    screenX: clamp(rawScreenX, minLensX, maxLensX),
    screenY: clamp(rawScreenY, minLensY, maxLensY),
    rawScreenX,
    rawScreenY,
  };
}

/**
 * ステージ画面座標から論理紙面座標へ変換する。
 * モバイルタッチ時は上方オフセットを適用しつつ、紙面下端付近では自動的に減衰させて最下部まで到達させる。
 */
export function screenPointToLoupeLogical(
  input: ScreenToLoupeInput
): LoupeLogicalPoint {
  const {
    screenX,
    screenY,
    stageWidth,
    stageHeight,
    logicalWidth,
    logicalHeight,
    fitScale,
    touchLiftPx = 0,
  } = input;

  const safeScale = Math.max(0.01, fitScale);
  const overviewX = (stageWidth - logicalWidth * safeScale) / 2;
  const overviewY = (stageHeight - logicalHeight * safeScale) / 2;
  const sheetBottom = overviewY + logicalHeight * safeScale;

  let effectiveLift = 0;
  if (touchLiftPx > 0) {
    const distFromBottom = Math.max(0, sheetBottom - screenY);
    const fadeZone = touchLiftPx * 2.5;
    effectiveLift =
      distFromBottom >= fadeZone
        ? touchLiftPx
        : touchLiftPx * (distFromBottom / fadeZone);
  }

  return {
    lx: clamp((screenX - overviewX) / safeScale, 0, logicalWidth),
    ly: clamp(
      (screenY - effectiveLift - overviewY) / safeScale,
      0,
      logicalHeight
    ),
  };
}

/**
 * レンズ内タッチドラッグ時の相対移動量を論理紙面座標へ反映する。
 */
export function applyRelativeLoupeDrag(
  input: RelativeLoupeDragInput
): LoupeLogicalPoint {
  const safeScale = Math.max(0.01, input.fitScale);
  return {
    lx: clamp(
      input.startLogicalX + input.deltaScreenX / safeScale,
      0,
      input.logicalWidth
    ),
    ly: clamp(
      input.startLogicalY + input.deltaScreenY / safeScale,
      0,
      input.logicalHeight
    ),
  };
}
