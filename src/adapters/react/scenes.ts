import type { ReadingScene } from "../../domain/types";
import cafeTableBgUrl from "../../site/art/cafe-table-bg.avif";
import morningTableBgUrl from "../../site/art/morning-table-bg.avif";
import nightDeskBgUrl from "../../site/art/night-desk-bg.avif";

export interface SceneVisualPreset {
  readonly id: ReadingScene;
  readonly label: string;
  readonly backgroundUrl: string;
  readonly fallbackColor: string;
  readonly scrimGradient: string;
  readonly paperShadow: string;
}

export const READING_SCENES: Readonly<Record<ReadingScene, SceneVisualPreset>> =
  {
    "morning-table": {
      id: "morning-table",
      label: "朝の食卓",
      backgroundUrl: morningTableBgUrl,
      fallbackColor: "#7a5b3e",
      scrimGradient:
        "linear-gradient(180deg, rgba(20,16,12,0.16) 0%, rgba(20,16,12,0.03) 22%, rgba(20,16,12,0.04) 80%, rgba(20,16,12,0.22) 100%)",
      paperShadow:
        "0 24px 54px rgba(32, 20, 8, 0.44), 0 6px 16px rgba(32, 20, 8, 0.28)",
    },
    "cafe-table": {
      id: "cafe-table",
      label: "喫茶店",
      backgroundUrl: cafeTableBgUrl,
      fallbackColor: "#2d1a0f",
      scrimGradient:
        "linear-gradient(180deg, rgba(16,10,6,0.28) 0%, rgba(16,10,6,0.08) 25%, rgba(16,10,6,0.10) 80%, rgba(12,8,5,0.34) 100%)",
      paperShadow:
        "0 26px 60px rgba(8, 4, 2, 0.64), 0 6px 18px rgba(8, 4, 2, 0.42)",
    },
    "night-desk": {
      id: "night-desk",
      label: "夜のデスク",
      backgroundUrl: nightDeskBgUrl,
      fallbackColor: "#14161a",
      scrimGradient:
        "linear-gradient(180deg, rgba(10,12,16,0.24) 0%, rgba(10,12,16,0.06) 24%, rgba(10,12,16,0.08) 80%, rgba(8,10,14,0.34) 100%)",
      paperShadow:
        "0 28px 66px rgba(0, 0, 0, 0.72), 0 8px 20px rgba(0, 0, 0, 0.48)",
    },
  };
