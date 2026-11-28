"""
Baiten3D 右開き3D紙面めくり用の高分割新聞シートメッシュ生成スクリプト（Blender）。

左面（偶数面）が中央折り目を軸に左端から右方向へ滑らかな C カーブを描いて
めくれ上がる物理形状（48×32分割）を生成し、WebGL / Three.js 実装の基準となる
メッシュ (.obj) と C カーブ変形プロファイル JSON を出力する。

実行例:
  /opt/homebrew/bin/blender --background --python assets/newspaper/build_sheet_mesh.py -- \
    --out-dir assets/newspaper
"""

import json
import math
import os
import sys
import bpy


def parse_out_dir() -> str:
    argv = sys.argv
    if "--" in argv:
        extra = argv[argv.index("--") + 1 :]
        if "--out-dir" in extra:
            idx = extra.index("--out-dir")
            if idx + 1 < len(extra):
                return extra[idx + 1]
    return "assets/newspaper"


def deform_c_curve(u: float, v: float, progress: float) -> tuple[float, float, float]:
    """
    u in [0, 1]: 中央折り目(0) -> 左外端(1)
    v in [-0.5, 0.5]: 下端(-0.5) -> 上端(0.5)
    progress in [0, 1]: めくり進行度（0=左に平置き, 1=右へめくり完了）
    """
    # 中央折り目から右方向への基本回転角 (pi -> 0)
    theta = math.pi * (1.0 - progress)
    # 薄い新聞紙特有の柔らかいC字しなり（進行中盤で最大）
    arch = math.sin(progress * math.pi)
    bend = arch * (0.48 * (u ** 1.35) + 0.08 * math.sin(v * math.pi))
    local_angle = theta + bend * (0.65 - 0.3 * progress)

    x = math.cos(local_angle) * u
    z = math.sin(local_angle) * u + 0.14 * arch * math.sin(u * math.pi)
    # 紙の上端・下端でわずかに遅れる自然なねじれ
    y = v * 1.32 - 0.025 * arch * (u ** 1.5) * v
    return (x, y, max(0.0, z))


def main() -> None:
    out_dir = parse_out_dir()
    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # 基準平面メッシュ（48x32分割）を中間フレーム(progress=0.45)で生成して検証出力
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=48, y_subdivisions=32, size=1.0)
    sheet = bpy.context.active_object
    sheet.name = "BaitenNewsprintSheet"

    mesh = sheet.data
    for vert in mesh.vertices:
        u = vert.co.x + 0.5
        v = vert.co.y
        x, y, z = deform_c_curve(u, v, 0.45)
        vert.co.x = x
        vert.co.y = y
        vert.co.z = z
    mesh.update()
    bpy.ops.object.shade_smooth()

    # 軽量なCカーブ基準プロファイルJSONを書き出し（Three.jsと数式を完全一致させる）
    samples = []
    for step in (0.0, 0.25, 0.45, 0.65, 1.0):
        curve_pts = [deform_c_curve(i / 16.0, 0.0, step) for i in range(17)]
        samples.append({"progress": step, "points": curve_pts})

    profile_path = os.path.join(out_dir, "sheet-curve-profile.json")
    with open(profile_path, "w", encoding="utf-8") as fh:
        json.dump(
            {
                "subdivisions": [48, 32],
                "aspect": 1.32,
                "direction": "left-to-right-rtl-spread",
                "samples": samples,
            },
            fh,
            ensure_ascii=False,
            indent=2,
        )
    print(f"Exported curved newsprint profile: {profile_path} ({len(mesh.vertices)} verts)")


if __name__ == "__main__":
    main()
