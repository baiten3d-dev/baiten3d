import { type JSX, useEffect, useRef } from "react";
import type { ComposedSheet } from "../../domain/types";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";

export interface NewspaperTurn3DProps {
  /** めくり方向：next=左面を右へめくる（右開き次頁）, prev=右面を左へ戻す */
  readonly direction: "next" | "prev";
  /** めくれる紙面の見出し・面番号情報 */
  readonly frontSheet: ComposedSheet | null;
  readonly backSheet: ComposedSheet | null;
  readonly publicationTitle: string;
  /** 静的プレビュー固定進行度（0..1、通常アニメーション時は未指定） */
  readonly staticProgress?: number;
  /** アニメーション完了コールバック */
  readonly onComplete: () => void;
}

/**
 * 右開き（左→右）3D 紙面めくりオーバーレイ（Three.js 遅延読込）。
 *
 * 静止状態では一切ロードされず、めくり操作時のみ `import("three")` を非同期読込する。
 * Blender 基準数式（assets/newspaper/build_sheet_mesh.py）と同一の C カーブ変形を
 * 48×32 分割の薄い新聞紙メッシュへ毎フレーム適用し、下紙面へ落ちる柔らかな曲面影を描く。
 */
export function NewspaperTurn3D({
  direction,
  frontSheet,
  backSheet,
  publicationTitle,
  staticProgress,
  onComplete,
}: NewspaperTurn3DProps): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    completedRef.current = false;
    const host = hostRef.current;
    if (!host) return;

    // 視覚効果を減らす設定時は即座に切替
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced && staticProgress === undefined) {
      onComplete();
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let cleanupThree: (() => void) | null = null;

    const run = async () => {
      try {
        const THREE = await import("three");
        if (cancelled || !host) return;

        const width = Math.max(320, host.clientWidth || 1200);
        const height = Math.max(240, host.clientHeight || 720);

        const renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = "baiten-turn3d__canvas";
        host.innerHTML = "";
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 20);
        camera.position.set(0, -0.45, 3.35);
        camera.lookAt(0, 0, 0);

        // 朝の食卓・窓光を模したキーライト＆柔らか環境光
        const ambient = new THREE.AmbientLight(0xfffaf0, 0.88);
        scene.add(ambient);
        const keyLight = new THREE.DirectionalLight(0xfff4e0, 0.92);
        keyLight.position.set(-1.8, 1.4, 2.8);
        scene.add(keyLight);
        const rimLight = new THREE.DirectionalLight(0xeef2f8, 0.36);
        rimLight.position.set(2.0, -0.6, 1.8);
        scene.add(rimLight);

        // 実写古紙繊維を背景にした紙面テクスチャ（表・裏）をCanvas2Dで生成
        const paperImg = await loadPaperTile(newsprintTileUrl);
        const frontTex = new THREE.CanvasTexture(
          paintNewsprintCanvas(paperImg, frontSheet, publicationTitle, "front")
        );
        const backTex = new THREE.CanvasTexture(
          paintNewsprintCanvas(paperImg, backSheet, publicationTitle, "back")
        );
        frontTex.colorSpace = THREE.SRGBColorSpace;
        backTex.colorSpace = THREE.SRGBColorSpace;
        // BackSide 描画の UV 左右反転を補正し、裏面の縦書き見出しが正像で読めるようにする
        backTex.wrapS = THREE.RepeatWrapping;
        backTex.repeat.x = -1;
        backTex.offset.x = 1;

        // 下紙面へ落ちる柔らかな曲面ドロップシャドウ平面
        const shadowGeo = new THREE.PlaneGeometry(2.15, 1.38);
        const shadowTex = new THREE.CanvasTexture(createSoftShadowCanvas());
        const shadowMat = new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        });
        const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
        shadowMesh.position.set(0, 0, 0.002);
        scene.add(shadowMesh);

        // 48×32 高分割の薄い新聞紙シート（表・裏の2枚極薄メッシュで両面印刷を再現）
        const segX = 48;
        const segY = 32;
        const sheetGeo = new THREE.PlaneGeometry(1.0, 1.32, segX, segY);
        const basePos = new Float32Array(
          (sheetGeo.attributes.position as { array: Float32Array }).array
        );

        const frontMat = new THREE.MeshStandardMaterial({
          map: frontTex,
          roughness: 0.9,
          metalness: 0.0,
          side: THREE.FrontSide,
        });
        const backMat = new THREE.MeshStandardMaterial({
          map: backTex,
          roughness: 0.92,
          metalness: 0.0,
          side: THREE.BackSide,
        });

        const frontMesh = new THREE.Mesh(sheetGeo, frontMat);
        const backMesh = new THREE.Mesh(sheetGeo, backMat);
        scene.add(frontMesh);
        scene.add(backMesh);

        const applyProgress = (rawP: number) => {
          const p = direction === "next" ? rawP : 1 - rawP;
          const posAttr = sheetGeo.attributes.position;
          if (!posAttr) return;
          const arch = Math.sin(p * Math.PI);
          const theta = Math.PI * (1 - p);

          for (let i = 0; i < posAttr.count; i += 1) {
            // basePos.x in [-0.5, 0.5] -> u in [0, 1] (0=中央折り目, 1=外端)
            const u = (basePos[i * 3] ?? 0) + 0.5;
            const v = (basePos[i * 3 + 1] ?? 0) / 1.32;

            // Blender 基準式と同一の滑らかな C 字しなり
            const bend =
              arch * (0.52 * u ** 1.35 + 0.09 * Math.sin(v * Math.PI));
            const localAngle = theta + bend * (0.68 - 0.32 * p);

            const x = Math.cos(localAngle) * u * 0.98;
            const z = Math.max(
              0.01,
              Math.sin(localAngle) * u * 0.72 +
                0.2 * arch * Math.sin(u * Math.PI)
            );
            const y = v * 1.32 - 0.03 * arch * u ** 1.5 * v;
            posAttr.setXYZ(i, x, y, z);
          }
          posAttr.needsUpdate = true;
          sheetGeo.computeVertexNormals();

          // 曲面影を進行度に合わせて左→右へ滑らかに追従させる
          shadowMesh.position.x = (p - 0.5) * 0.65;
          shadowMesh.scale.x = 0.32 + arch * 0.58;
          shadowMat.opacity = 0.14 + arch * 0.44;

          renderer.render(scene, camera);
        };

        cleanupThree = () => {
          cancelAnimationFrame(rafId);
          sheetGeo.dispose();
          shadowGeo.dispose();
          frontMat.dispose();
          backMat.dispose();
          shadowMat.dispose();
          frontTex.dispose();
          backTex.dispose();
          shadowTex.dispose();
          renderer.dispose();
        };

        if (staticProgress !== undefined) {
          applyProgress(Math.max(0, Math.min(1, staticProgress)));
          return;
        }

        const durationMs = 560;
        const start = performance.now();
        const tick = (now: number) => {
          if (cancelled) return;
          const t = Math.min(1, (now - start) / durationMs);
          // 紙の軽やかなイージング（easeInOutCubic）
          const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
          applyProgress(eased);
          if (t < 1) {
            rafId = requestAnimationFrame(tick);
          } else if (!completedRef.current) {
            completedRef.current = true;
            onComplete();
          }
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        // WebGL 非対応環境（JSDOM 等）では即座に通常切替へフォールバック
        if (
          !cancelled &&
          !completedRef.current &&
          staticProgress === undefined
        ) {
          completedRef.current = true;
          onComplete();
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
      cleanupThree?.();
    };
  }, [
    direction,
    frontSheet,
    backSheet,
    publicationTitle,
    staticProgress,
    onComplete,
  ]);

  return (
    <div
      aria-hidden="true"
      className="baiten-turn3d"
      data-testid="baiten-page-turn-3d"
      ref={hostRef}
    />
  );
}

function loadPaperTile(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolveImg) => {
    const img = new Image();
    img.onload = () => resolveImg(img);
    img.onerror = () => resolveImg(null);
    img.src = src;
  });
}

function paintNewsprintCanvas(
  paperImg: HTMLImageElement | null,
  sheet: ComposedSheet | null,
  publicationTitle: string,
  side: "front" | "back"
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 840;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  // 実写古紙ベースを敷く
  ctx.fillStyle = "#e8e3d7";
  ctx.fillRect(0, 0, c.width, c.height);
  if (paperImg) {
    const pattern = ctx.createPattern(paperImg, "repeat");
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, c.width, c.height);
    }
  }

  // 紙の折り目と自然な印字余白
  ctx.strokeStyle = "rgba(27,26,24,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, 62);
  ctx.lineTo(604, 62);
  ctx.stroke();

  ctx.fillStyle = "#1b1a18";
  ctx.font = '700 18px "Hiragino Mincho ProN", serif';
  ctx.fillText(publicationTitle, 40, 48);
  const folio = sheet ? `${sheet.page}面` : side === "front" ? "2面" : "3面";
  ctx.fillText(folio, 558, 48);

  // 縦書き見出し・段組のリアルな印字ライン
  const lead = sheet?.blocks[0]?.article;
  const title = lead?.title ?? `${publicationTitle} ${folio}`;
  ctx.font = '900 32px "Hiragino Mincho ProN", serif';
  const chars = Array.from(title).slice(0, 14);
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, 535, 114 + idx * 38);
  });

  // 縦罫線と本文列（めくり中の視認性と本物の新聞らしさを両立）
  ctx.strokeStyle = "rgba(27,26,24,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(510, 84);
  ctx.lineTo(510, 790);
  ctx.moveTo(40, 440);
  ctx.lineTo(500, 440);
  ctx.stroke();

  const bodyText = (
    lead?.summary ?? "縦書きの新聞紙面が滑らかな弧を描いて右へとめくれる。"
  )
    .repeat(8)
    .replace(/\s+/g, "");
  ctx.font = '400 14px "Hiragino Mincho ProN", serif';
  ctx.fillStyle = "rgba(28,27,25,0.84)";

  let cursor = 0;
  for (let col = 0; col < 18; col += 1) {
    const x = 482 - col * 24;
    if (x < 48) break;
    for (let row = 0; row < 16; row += 1) {
      const ch = bodyText[cursor % bodyText.length] ?? "あ";
      cursor += 1;
      ctx.fillText(ch, x, 102 + row * 19);
      ctx.fillText(ch, x, 466 + row * 19);
    }
  }

  return c;
}

function createSoftShadowCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, "rgba(18, 14, 10, 0)");
  grad.addColorStop(0.42, "rgba(18, 14, 10, 0.58)");
  grad.addColorStop(0.65, "rgba(18, 14, 10, 0.28)");
  grad.addColorStop(1, "rgba(18, 14, 10, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return c;
}
