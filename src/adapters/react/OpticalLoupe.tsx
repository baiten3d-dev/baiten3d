import type { JSX, ReactNode } from "react";
import magnifierFrameUrl from "../../site/art/magnifier-frame.avif";

export interface OpticalLoupeProps {
  /** ステージ画面座標でのレンズ中心 X (px) */
  readonly screenX: number;
  /** ステージ画面座標でのレンズ中心 Y (px) */
  readonly screenY: number;
  /** 論理紙面座標でのレンズ中心 X (px) */
  readonly logicalX: number;
  /** 論理紙面座標でのレンズ中心 Y (px) */
  readonly logicalY: number;
  /** 論理紙面全体の幅 (px) */
  readonly logicalWidth: number;
  /** 論理紙面全体の高さ (px) */
  readonly logicalHeight: number;
  /** 論理紙面に対する拡大倍率（本文が 12.5〜16px になるよう調整） */
  readonly magnifiedScale: number;
  /** レンズ直径 (px) */
  readonly diameter: number;
  /** レンズ内で拡大表示する紙面コンテンツ（論理紙面DOMクローン） */
  readonly children: ReactNode;
  /** レンズ内クリック時のコールバック（同レイアウト記事拡大へ遷移） */
  readonly onActivate?: (clientX: number, clientY: number) => void;
}

/**
 * 大型光学虫眼鏡（ルーペ）オーバーレイ。
 *
 * Blender Cycles レンダリングのアンティークブロンズ枠＋真鍮口金＋ダークウォールナット柄
 * （magnifier-frame.avif）と、通常の本文として最も読みやすい 12.5〜16px 相当に調整された
 * 広視野ベクターDOM拡大ビューポートを幾何学的に一致させ、
 * 虫眼鏡を紙面上で滑らせるだけで複数段・多行の縦書き記事を自然に読み進められる。
 *
 * Blender 出力ジオメトリ:
 *   cx=33.762% cy=41.735% diamW=49.901% diamH=65.088% aspect=1200/920
 */
export function OpticalLoupe({
  screenX,
  screenY,
  logicalX,
  logicalY,
  logicalWidth,
  logicalHeight,
  magnifiedScale,
  diameter,
  children,
  onActivate,
}: OpticalLoupeProps): JSX.Element {
  const radius = diameter / 2;
  const frameWidth = diameter / 0.49901;
  const frameHeight = frameWidth * (920 / 1200);
  const frameLeft = radius - frameWidth * 0.33762;
  const frameTop = radius - frameHeight * 0.41735;

  // レンズ中心が論理紙面座標 (logicalX, logicalY) と完全一致する変換
  const contentTranslateX = radius - logicalX * magnifiedScale;
  const contentTranslateY = radius - logicalY * magnifiedScale;

  return (
    <div
      className="baiten-loupe"
      style={{
        left: `${screenX - radius}px`,
        top: `${screenY - radius}px`,
        width: `${diameter}px`,
        height: `${diameter}px`,
      }}
    >
      {/* 光学ガラス円形クリップ＋12.5〜16px相当の広視野ベクターDOM拡大表示 */}
      <div className="baiten-loupe__lens">
        <div
          aria-hidden="true"
          className="baiten-loupe__magnified"
          style={{
            width: `${logicalWidth}px`,
            height: `${logicalHeight}px`,
            transform: `translate3d(${contentTranslateX}px, ${contentTranslateY}px, 0) scale(${magnifiedScale})`,
          }}
        >
          {children}
        </div>
        <div aria-hidden="true" className="baiten-loupe__glass-glare" />
      </div>

      {/* ネスト<button>を避けた独立ヒットエリア */}
      <button
        aria-label="虫眼鏡レンズ（ドラッグで移動、タップ・クリックでこの記事を拡大）"
        className="baiten-loupe__hit"
        data-testid="baiten-optical-loupe"
        onClick={(event) => {
          event.stopPropagation();
          onActivate?.(event.clientX, event.clientY);
        }}
        type="button"
      />

      {/* Blender Cycles 物理レンダリングの真鍮・ウォールナット枠 */}
      <img
        alt=""
        aria-hidden="true"
        className="baiten-loupe__frame"
        decoding="async"
        src={magnifierFrameUrl}
        style={{
          left: `${frameLeft}px`,
          top: `${frameTop}px`,
          width: `${frameWidth}px`,
          height: `${frameHeight}px`,
        }}
      />
    </div>
  );
}
