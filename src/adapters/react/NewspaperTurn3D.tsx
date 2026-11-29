import { type JSX, useEffect, useRef } from "react";
import type { ComposedSheet } from "../../domain/types";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";

export interface NewspaperTurn3DProps {
  /** めくり方向：next=左面を右へめくる（右開き次頁）, prev=右面を左へ戻す */
  readonly direction: "next" | "prev";
  /** 単面モード（モバイル）か見開き2面モード（PC）か */
  readonly singlePage?: boolean;
  /** 見開き基準サイズ（.baiten-spread の論理ピクセル寸法と完全一致させる） */
  readonly spreadWidth: number;
  readonly spreadHeight: number;
  /** 実DOMキャプチャ済みの表・裏キャンバス（取得失敗時のみフォールバック描画） */
  readonly frontCanvas: HTMLCanvasElement | null;
  readonly backCanvas: HTMLCanvasElement | null;
  /** フォールバック用のメタ情報 */
  readonly frontSheet: ComposedSheet | null;
  readonly backSheet: ComposedSheet | null;
  readonly publicationTitle: string;
  readonly paperTint: string;
  /** 紙質プロファイル（新聞＝古紙・暖色照明 / 雑誌＝白紙・ニュートラル照明） */
  readonly surface?: "newsprint" | "magazine";
  /** 静的プレビュー固定進行度（0..1、通常アニメーション時は未指定） */
  readonly staticProgress?: number;
  /** アニメーション完了コールバック */
  readonly onComplete: () => void;
}

const EDGE_SAMPLE_COUNT = 9;
const SEG_X = 56;
const SEG_Y = 36;
const FOV_DEG = 24;
const TURN_DURATION_MS = 640;

/**
 * Grimoire3D 相当の「ピクセル完全一致・弧長保存」3D 紙面めくりオーバーレイ（Three.js 遅延読込）。
 *
 * - カメラ距離を `canvasH / (2 * tan(fov / 2))` で厳密解くことで、静止面 `z = 0` 上の
 *   1 ワールド単位を `.baiten-spread` の 1 論理ピクセルへ完全一致させ、サイズズレを 0px に抑える。
 * - 紙の背（ノド）から外端まで弧長を保存しながら接線角を積分する物理 C/S カーブ変形と、
 *   下端コーナー先行の対角しなり（ラグ）により、新聞紙特有の軽くしなやかなめくり感を再現。
 * - 実紙面 DOM のライブキャプチャ（frontCanvas / backCanvas）を表裏へ貼り、
 *   Grimoire3D と同様にめくれる外端エッジ 9 点から下紙面への柔らかな曲面落とし影・折り目遮蔽を描く。
 */
export function NewspaperTurn3D({
  direction,
  singlePage = false,
  spreadWidth,
  spreadHeight,
  frontCanvas,
  backCanvas,
  frontSheet,
  backSheet,
  publicationTitle,
  paperTint,
  surface = "newsprint",
  staticProgress,
  onComplete,
}: NewspaperTurn3DProps): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);

  const safeW = Math.max(240, Math.round(spreadWidth));
  const safeH = Math.max(240, Math.round(spreadHeight));
  const padX = Math.round(safeW * 0.14);
  const padY = Math.round(safeH * 0.24);
  const canvasW = safeW + padX * 2;
  const canvasH = safeH + padY * 2;

  useEffect(() => {
    completedRef.current = false;
    const host = hostRef.current;
    if (!host) return;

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

        const renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
        });
        renderer.setClearColor(0x000000, 0);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(canvasW, canvasH, false);
        renderer.domElement.className = "baiten-turn3d__canvas";
        host.innerHTML = "";
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();

        // z = 0 平面上で「1 world unit === 1.0000 logical CSS px」となる精密パースカメラ
        const camera = new THREE.PerspectiveCamera(
          FOV_DEG,
          canvasW / canvasH,
          10,
          12000
        );
        const camZ =
          canvasH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV_DEG / 2));
        camera.position.set(0, 0, camZ);
        camera.lookAt(0, 0, 0);

        // 紙質プロファイルに応じたスタジオライティング（雑誌は色ズレ防止のニュートラル白色光）
        const isMagazine = surface === "magazine";
        const hemi = new THREE.HemisphereLight(
          isMagazine ? 0xffffff : 0xfffdf8,
          isMagazine ? 0xdad9d6 : 0xbdb3a2,
          isMagazine ? 2.15 : 1.55
        );
        scene.add(hemi);
        const keyLight = new THREE.DirectionalLight(
          isMagazine ? 0xffffff : 0xfff7ea,
          isMagazine ? 0.72 : 1.05
        );
        keyLight.position.set(-safeW * 0.45, safeH * 0.55, camZ * 0.72);
        scene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(
          isMagazine ? 0xf8faff : 0xeef3fa,
          isMagazine ? 0.42 : 0.34
        );
        fillLight.position.set(safeW * 0.6, -safeH * 0.25, camZ * 0.55);
        scene.add(fillLight);

        // 表・裏のテクスチャ（実 DOM キャプチャ優先、未取得時のみ紙質別フォールバック）
        const paperImg =
          isMagazine || (frontCanvas && backCanvas)
            ? null
            : await loadPaperTile();
        const frontSource =
          frontCanvas ??
          paintFallbackCanvas(
            paperImg,
            frontSheet,
            publicationTitle,
            paperTint,
            "front"
          );
        const backSource =
          backCanvas ??
          paintFallbackCanvas(
            paperImg,
            backSheet,
            publicationTitle,
            paperTint,
            "back"
          );

        const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        const frontTex = new THREE.CanvasTexture(frontSource);
        frontTex.colorSpace = THREE.SRGBColorSpace;
        frontTex.anisotropy = maxAniso;

        const backTex = new THREE.CanvasTexture(backSource);
        backTex.colorSpace = THREE.SRGBColorSpace;
        backTex.anisotropy = maxAniso;
        // BackSide 描画の水平反転を補正し、着地時の縦書き紙面を正像に保つ
        backTex.wrapS = THREE.RepeatWrapping;
        backTex.repeat.x = -1;
        backTex.offset.x = 1;

        // 紙面の幾何寸法（.baiten-page と完全一致）
        const leafW = singlePage ? safeW : safeW / 2;
        const leafH = safeH;
        const spineX = singlePage ? safeW / 2 : 0;

        // 下紙面へ落ちるリアルタイム曲面落とし影＆ノド遮蔽シェーダー（Grimoire3D paperShadow 方式）
        const edgeSamples = Array.from(
          { length: EDGE_SAMPLE_COUNT },
          () => new THREE.Vector3(spineX - leafW, 0, 0)
        );
        const shadowUniforms = {
          uEdge: { value: edgeSamples },
          uShadowAlpha: { value: 0 },
          uSpreadSize: { value: new THREE.Vector2(safeW, safeH) },
          uSpineX: { value: spineX },
        };
        const shadowGeo = new THREE.PlaneGeometry(safeW, safeH, 1, 1);
        const shadowMat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: shadowUniforms,
          vertexShader: `
            varying vec2 vWorldXY;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldXY = wp.xy;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform vec3 uEdge[${EDGE_SAMPLE_COUNT}];
            uniform float uShadowAlpha;
            uniform vec2 uSpreadSize;
            uniform float uSpineX;
            varying vec2 vWorldXY;

            float castCoverage(float distFromSpine, float extent, float blur) {
              return (1.0 - smoothstep(extent - blur, extent + blur, distFromSpine))
                   * smoothstep(-14.0, 26.0, distFromSpine);
            }

            float foldCoverage(float distFromSpine, float reach, float width) {
              return (1.0 - smoothstep(reach, reach + width, -distFromSpine))
                   * (1.0 - smoothstep(-8.0, 22.0, distFromSpine));
            }

            void main() {
              if (uShadowAlpha <= 0.001) discard;
              float row = clamp(((vWorldXY.y + uSpreadSize.y * 0.5) / uSpreadSize.y) * ${EDGE_SAMPLE_COUNT - 1}.0, 0.0, ${EDGE_SAMPLE_COUNT - 1}.0 - 0.0001);
              int idx = int(floor(row));
              vec3 tip = mix(uEdge[idx], uEdge[idx + 1], fract(row));

              float dx = vWorldXY.x - uSpineX;
              float tipDx = tip.x - uSpineX;
              float rightSide = smoothstep(-36.0, 36.0, tipDx);
              float extent = abs(tipDx) * 0.98;
              float blur = 22.0 + max(tip.z, 0.0) * 0.36;

              float cov = mix(
                castCoverage(-dx, extent, blur),
                castCoverage(dx, extent, blur),
                rightSide
              );

              // 下端ほどわずかに濃い接触影
              float nearBottom = smoothstep(uSpreadSize.y * 0.45, -uSpreadSize.y * 0.45, vWorldXY.y);
              float contact = mix(0.72, 1.0, nearBottom);
              float castShade = clamp(uShadowAlpha * cov * contact * 0.38, 0.0, 0.44);

              // 背（折り目）付近の柔らかな回り込み遮蔽
              float lean = smoothstep(0.0, 56.0, abs(tipDx));
              float creaseWidth = mix(32.0, 120.0, nearBottom) * mix(0.35, 1.0, lean);
              float crease = mix(
                foldCoverage(-dx, 14.0 * lean, creaseWidth),
                foldCoverage(dx, 14.0 * lean, creaseWidth),
                rightSide
              );
              float occlusion = clamp(uShadowAlpha * crease * 0.28 * lean, 0.0, 0.32);

              float alpha = clamp(castShade + occlusion * (1.0 - castShade), 0.0, 0.52);
              gl_FragColor = vec4(0.11, 0.085, 0.055, alpha);
            }
          `,
        });
        const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
        shadowMesh.position.set(0, 0, 0.6);
        shadowMesh.renderOrder = 1;
        scene.add(shadowMesh);

        // 弧長保存メッシュの構築（ix = 0 が背/ノド, ix = SEG_X が外端）
        const leafGeo = buildLeafGeometry(THREE, SEG_X, SEG_Y);
        const frontMat = new THREE.MeshStandardMaterial({
          map: frontTex,
          roughness: isMagazine ? 0.72 : 0.88,
          metalness: 0.0,
          transparent: true,
          opacity: 1,
          side: THREE.FrontSide,
        });
        const backMat = new THREE.MeshStandardMaterial({
          map: backTex,
          color: new THREE.Color(isMagazine ? 0xfcfbf9 : 0xf6efe2),
          roughness: isMagazine ? 0.74 : 0.9,
          metalness: 0.0,
          transparent: true,
          opacity: 1,
          side: THREE.BackSide,
        });

        const frontMesh = new THREE.Mesh(leafGeo, frontMat);
        const backMesh = new THREE.Mesh(leafGeo, backMat);
        frontMesh.renderOrder = 2;
        backMesh.renderOrder = 2;
        scene.add(frontMesh, backMesh);

        const stepW = leafW / SEG_X;
        const cornerLag = 0.16;

        const applyProgress = (rawP: number) => {
          // p = 0: 左側に平置き（next開始 / prev終了）, p = 1: 右側に平置き（next終了 / prev開始）
          const p = direction === "next" ? rawP : 1 - rawP;
          const posAttr = leafGeo.attributes.position;
          if (!posAttr) return;

          const cols = SEG_X + 1;
          // 紙のしなり方向（進んでいる側の逆へ空気抵抗でしなやかに遅れる）
          const dragSign = direction === "next" ? 1 : -1;

          for (let iy = 0; iy <= SEG_Y; iy += 1) {
            const vNorm = iy / SEG_Y; // 0 = 下端, 1 = 上端
            const yBase = (vNorm - 0.5) * leafH;

            // 下端コーナーがわずかに先行してめくれ上がる対角ラグ
            const localRaw = (p - cornerLag * vNorm) / (1 - cornerLag);
            const localP = Math.max(0, Math.min(1, localRaw));
            const s = localP * localP * (3 - 2 * localP);
            const arch = Math.sin(s * Math.PI);

            // 弧長保存積分：各セグメント長 stepW を厳密維持して伸縮ゼロでしならせる
            let x = spineX;
            let z = 1.8;

            const baseTheta = Math.PI * (1 - s);

            for (let ix = 0; ix <= SEG_X; ix += 1) {
              const u = ix / SEG_X;
              if (ix > 0) {
                // 背側は素直に立ち上がり、外端へ行くほどしなやかに C/S カーブを描く
                const spineLift = arch * 0.28 * (1 - u) * (0.5 - s);
                const flexCurve = arch * 0.56 * dragSign * u ** 1.28;
                const wave = arch * 0.05 * Math.sin(u * Math.PI * 1.5);
                const rawTheta = baseTheta + flexCurve + spineLift + wave;
                // テーブル平面 z = 0 以下へ潜り込まないよう安全クランプ
                const minTheta = arch * 0.04;
                const maxTheta = Math.PI - arch * 0.04;
                const theta = Math.max(minTheta, Math.min(maxTheta, rawTheta));

                x += Math.cos(theta) * stepW;
                z += Math.sin(theta) * stepW;
              }

              // めくり中のわずかな紙の自然な縦たわみ（最大でも数px）
              const ySag = -arch * u ** 1.4 * (vNorm - 0.5) * 6.0;
              const idx = iy * cols + ix;
              posAttr.setXYZ(idx, x, yBase + ySag, Math.max(1.2, z));
            }
          }

          posAttr.needsUpdate = true;
          leafGeo.computeVertexNormals();

          // 外端エッジ 9 点をシャドウシェーダーへ転送
          for (let sIdx = 0; sIdx < EDGE_SAMPLE_COUNT; sIdx += 1) {
            const iy = Math.round((sIdx / (EDGE_SAMPLE_COUNT - 1)) * SEG_Y);
            const vIdx = iy * cols + SEG_X;
            edgeSamples[sIdx]?.set(
              posAttr.getX(vIdx),
              posAttr.getY(vIdx),
              posAttr.getZ(vIdx)
            );
          }

          // 単面（モバイル）では右端を越えた終盤で滑らかにフェードアウトして次面へ着地
          if (singlePage) {
            const fade = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
            frontMat.opacity = fade;
            backMat.opacity = fade;
            shadowUniforms.uShadowAlpha.value =
              Math.min(1, 6 * p, 6 * (1 - p)) * fade;
          } else {
            frontMat.opacity = 1;
            backMat.opacity = 1;
            shadowUniforms.uShadowAlpha.value = Math.min(1, 7 * p, 7 * (1 - p));
          }

          renderer.render(scene, camera);
        };

        cleanupThree = () => {
          cancelAnimationFrame(rafId);
          leafGeo.dispose();
          shadowGeo.dispose();
          frontMat.dispose();
          backMat.dispose();
          shadowMat.dispose();
          frontTex.dispose();
          backTex.dispose();
          renderer.dispose();
        };

        if (staticProgress !== undefined) {
          applyProgress(Math.max(0, Math.min(1, staticProgress)));
          return;
        }

        const start = performance.now();
        const tick = (now: number) => {
          if (cancelled) return;
          const t = Math.min(1, (now - start) / TURN_DURATION_MS);
          // 紙の立ち上がりが軽快で着地がしっとり収まるイージング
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
    singlePage,
    safeW,
    safeH,
    canvasW,
    canvasH,
    frontCanvas,
    backCanvas,
    frontSheet,
    backSheet,
    publicationTitle,
    paperTint,
    surface,
    staticProgress,
    onComplete,
  ]);

  return (
    <div
      aria-hidden="true"
      className="baiten-turn3d"
      data-testid="baiten-page-turn-3d"
      ref={hostRef}
      style={{
        left: `-${padX}px`,
        top: `-${padY}px`,
        width: `${canvasW}px`,
        height: `${canvasH}px`,
      }}
    />
  );
}

/**
 * ix = 0（背/ノド側、uTex = 1）から ix = segX（左外端、uTex = 0）へ向かう
 * 表面法線 +Z（カメラ向き）の細分割シート BufferGeometry を生成する。
 */
function buildLeafGeometry(
  THREE: typeof import("three"),
  segX: number,
  segY: number
) {
  const cols = segX + 1;
  const rows = segY + 1;
  const vertCount = cols * rows;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  for (let iy = 0; iy <= segY; iy += 1) {
    const v = iy / segY;
    for (let ix = 0; ix <= segX; ix += 1) {
      const idx = iy * cols + ix;
      uvs[idx * 2] = 1 - ix / segX;
      uvs[idx * 2 + 1] = v;
    }
  }

  const indices: number[] = [];
  for (let iy = 0; iy < segY; iy += 1) {
    for (let ix = 0; ix < segX; ix += 1) {
      const a = iy * cols + ix; // bottom-right
      const b = iy * cols + (ix + 1); // bottom-left
      const c = (iy + 1) * cols + ix; // top-right
      const d = (iy + 1) * cols + (ix + 1); // top-left
      // CCW (+Z 法線)
      indices.push(b, a, c, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function loadPaperTile(): Promise<HTMLImageElement | null> {
  return new Promise((resolveImg) => {
    if (typeof Image === "undefined") {
      resolveImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolveImg(img);
    img.onerror = () => resolveImg(null);
    img.src = newsprintTileUrl;
  });
}

function paintFallbackCanvas(
  paperImg: HTMLImageElement | null,
  sheet: ComposedSheet | null,
  publicationTitle: string,
  paperTint: string,
  side: "front" | "back"
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 840;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  ctx.fillStyle = paperTint || "#ece7dc";
  ctx.fillRect(0, 0, c.width, c.height);
  if (paperImg) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    const pattern = ctx.createPattern(paperImg, "repeat");
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.restore();
  }

  ctx.strokeStyle = "rgba(27,26,24,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, 58);
  ctx.lineTo(608, 58);
  ctx.stroke();

  ctx.fillStyle = "#1b1a18";
  ctx.font = '700 18px "Hiragino Mincho ProN", serif';
  ctx.fillText(publicationTitle, 36, 44);
  const folio = sheet ? `${sheet.page}面` : side === "front" ? "2面" : "3面";
  ctx.fillText(folio, 560, 44);
  return c;
}
