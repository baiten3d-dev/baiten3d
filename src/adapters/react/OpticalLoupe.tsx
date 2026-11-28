import type { JSX, ReactNode } from "react";
import magnifierFrameUrl from "../../site/art/magnifier-frame.webp";

export interface OpticalLoupeProps {
  /** 見開きコンテナ内のレンズ中心 X (px) */
  readonly x: number;
  /** 見開きコンテナ内のレンズ中心 Y (px) */
  readonly y: number;
  /** 見開きコンテナの幅 (px) */
  readonly stageWidth: number;
  /** 見開きコンテナの高さ (px) */
  readonly stageHeight: number;
  /** 拡大倍率（既定 2.15） */
  readonly zoom?: number;
  /** レンズ直径 (px) */
  readonly diameter?: number;
  /** レンズ内で拡大表示する紙面コンテンツ（DOMクローン） */
  readonly children: ReactNode;
  /** レンズ内クリック時のコールバック（記事フォーカスへ遷移） */
  readonly onActivate?: (clientX: number, clientY: number) => void;
}

/**
 * 手前・大きめ虫眼鏡（ルーペ）オーバーレイ。
 *
 * Blender Cycles レンダリングのアンティークブロンズ枠＋真鍮口金＋ダークウォールナット柄
 * （magnifier-frame.webp）と、2.15倍の鮮明なベクターDOM拡大ビューポートを幾何学的に
 * 一致させ、8行分の縦書き本文を流し読みしながらクリックで記事フォーカス拡大へ遷移できる。
 *
 * Blender 出力ジオメトリ:
 *   cx=33.762% cy=41.735% diamW=49.901% diamH=65.088% aspect=1200/920
 */
export function OpticalLoupe({
  x,
  y,
  stageWidth,
  stageHeight,
  zoom = 2.15,
  diameter = 460,
  children,
  onActivate,
}: OpticalLoupeProps): JSX.Element {
  const radius = diameter / 2;
  // Blender フレーム画像全体のサイズと、レンズ中心(cx,cy)を原点に合わせるオフセット
  const frameWidth = diameter / 0.49901;
  const frameHeight = frameWidth * (920 / 1200);
  const frameLeft = radius - frameWidth * 0.33762;
  const frameTop = radius - frameHeight * 0.41735;

  // レンズ中心が(x, y)の紙面座標と一致する変換
  const contentTranslateX = radius - x * zoom;
  const contentTranslateY = radius - y * zoom;

  return (
    <div
      className="baiten-loupe"
      style={{
        left: `${x - radius}px`,
        top: `${y - radius}px`,
        width: `${diameter}px`,
        height: `${diameter}px`,
      }}
    >
      {/* 光学ガラス円形クリップ＋2.15倍の鮮明な実DOM拡大表示 */}
      <div className="baiten-loupe__lens">
        <div
          aria-hidden="true"
          className="baiten-loupe__magnified"
          style={{
            width: `${stageWidth}px`,
            height: `${stageHeight}px`,
            transform: `translate3d(${contentTranslateX}px, ${contentTranslateY}px, 0) scale(${zoom})`,
          }}
        >
          {children}
        </div>
        {/* 凸レンズの繊細なガラス光沢・周辺陰影 */}
        <div aria-hidden="true" className="baiten-loupe__glass-glare" />
      </div>

      {/* ネスト<button>を避けた独立ヒットエリア（クリック／Enterで記事フォーカス拡大へ） */}
      <button
        aria-label="虫眼鏡レンズ（クリックで記事を拡大）"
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
