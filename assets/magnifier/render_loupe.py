"""
Baiten3D 手前・大きめ虫眼鏡（ルーペ）の物理3Dフレームを Blender Cycles でレンダリングするスクリプト。

- 外枠リング：マットなアンティークダークブロンズ金属（段差ベベル＋内周の真鍮キャッチライト）
- 口金（フェルール）：ブラッシュド真鍮（旋盤加工リング溝付き）
- 柄（ハンドル）：落ち着いたダークウォールナット天然木（プロシージャル木目＋丸みエンドキャップ）
- レンズ内側：完全透過（DOM 拡大クローンを鮮明に透過表示するため）

実行例:
  /opt/homebrew/bin/blender --background --python assets/magnifier/render_loupe.py -- \
    --out /tmp/baiten-blender-out/magnifier-frame.png
"""

import math
import os
import sys
import bpy


def parse_out() -> str:
    argv = sys.argv
    if "--" in argv:
        extra = argv[argv.index("--") + 1 :]
        if "--out" in extra:
            idx = extra.index("--out")
            if idx + 1 < len(extra):
                return extra[idx + 1]
    return "magnifier-frame.png"


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_world() -> None:
    scene = bpy.context.scene
    world = bpy.data.worlds.new("LoupeStudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 2.2

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.04, 0.038, 0.035, 1.0)
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = (2.6, 2.45, 2.2, 1.0)

    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.95
    out = nt.nodes.new("ShaderNodeOutputWorld")

    nt.links.new(tc.outputs["Generated"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def create_dark_bronze_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("DarkBronzeBezel")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.11, 0.092, 0.074, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.94
    bsdf.inputs["Roughness"].default_value = 0.24
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.25
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    return mat


def create_aged_brass_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("AgedBrassFerrule")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (4.0, 4.0, 90.0)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 10.0
    noise.inputs["Detail"].default_value = 8.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = (0.42, 0.31, 0.14, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.72, 0.56, 0.28, 1.0)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.96
    bsdf.inputs["Roughness"].default_value = 0.22
    return mat


def create_walnut_handle_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("DarkWalnutHandle")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (6.0, 6.0, 1.2)
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "RINGS"
    wave.rings_direction = "Z"
    wave.inputs["Scale"].default_value = 4.2
    wave.inputs["Distortion"].default_value = 6.5
    wave.inputs["Detail"].default_value = 6.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.22
    ramp.color_ramp.elements[0].color = (0.012, 0.008, 0.006, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.042, 0.026, 0.017, 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.05
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.36
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.18
        bsdf.inputs["Coat Roughness"].default_value = 0.22
    return mat


def build_loupe() -> None:
    bronze = create_dark_bronze_material()
    brass = create_aged_brass_material()
    walnut = create_walnut_handle_material()

    # 1. メイン外枠リング（XY平面に水平配置、中心(0,0,0)、内径1.26・外径1.42）
    bpy.ops.mesh.primitive_torus_add(
        major_segments=96,
        minor_segments=32,
        major_radius=1.34,
        minor_radius=0.082,
        location=(0.0, 0.0, 0.0),
    )
    outer_ring = bpy.context.active_object
    outer_ring.name = "OuterBezel"
    outer_ring.scale = (1.0, 1.0, 1.45)
    bpy.ops.object.shade_smooth()
    outer_ring.data.materials.append(bronze)

    # 2. 内周の細い真鍮リテイナーリング（レンズ押さえの繊細な金縁）
    bpy.ops.mesh.primitive_torus_add(
        major_segments=96,
        minor_segments=24,
        major_radius=1.265,
        minor_radius=0.022,
        location=(0.0, 0.0, 0.04),
    )
    inner_lip = bpy.context.active_object
    inner_lip.name = "InnerBrassLip"
    bpy.ops.object.shade_smooth()
    inner_lip.data.materials.append(brass)

    # 3. ハンドル方向：右下 -35°（画面案 magnifier-closeup-large.jpg と一致）
    angle = math.radians(-35.0)
    dx = math.cos(angle)
    dy = math.sin(angle)

    def place_along_handle(
        name: str, dist: float, radius: float, length: float, mat: bpy.types.Material
    ) -> bpy.types.Object:
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=40,
            radius=radius,
            depth=length,
            location=(dx * dist, dy * dist, -0.02),
            rotation=(0.0, math.radians(90), angle),
        )
        obj = bpy.context.active_object
        obj.name = name
        bpy.ops.object.shade_smooth()
        obj.data.materials.append(mat)
        return obj

    # 口金リング（真鍮フェルール＋装飾段差）
    place_along_handle("FerruleBase", 1.47, 0.145, 0.14, brass)
    place_along_handle("FerruleNeck", 1.62, 0.125, 0.24, brass)
    place_along_handle("FerruleCollar", 1.75, 0.142, 0.06, brass)

    # ダークウォールナット木製ハンドル（先端に向けてわずかに太くなる旋盤造形）
    bpy.ops.mesh.primitive_cone_add(
        vertices=48,
        radius1=0.138,
        radius2=0.168,
        depth=1.55,
        location=(dx * 2.54, dy * 2.54, -0.02),
        rotation=(0.0, math.radians(90), angle),
    )
    handle = bpy.context.active_object
    handle.name = "WalnutHandle"
    bpy.ops.object.shade_smooth()
    handle.data.materials.append(walnut)

    # ハンドル末端の丸みエンドキャップ
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=36,
        ring_count=20,
        radius=0.168,
        location=(dx * 3.31, dy * 3.31, -0.02),
    )
    pommel = bpy.context.active_object
    pommel.name = "HandlePommel"
    pommel.scale = (1.0, 1.0, 0.85)
    bpy.ops.object.shade_smooth()
    pommel.data.materials.append(walnut)


def setup_camera_and_render(out_path: str) -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    res_x = 1200
    res_y = 920
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # 左上からの朝の窓光（リング左上に美しい金属ハイライトを作る）
    key_data = bpy.data.lights.new("MorningWindow", type="AREA")
    key_data.energy = 650.0
    key_data.size = 3.5
    key_data.color = (1.0, 0.95, 0.88)
    key_obj = bpy.data.objects.new("MorningWindow", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-3.2, 2.8, 4.2)
    key_obj.rotation_euler = (math.radians(-32), math.radians(-36), 0.0)

    # 右下からの柔らかい紙面反射フィル
    fill_data = bpy.data.lights.new("PaperBounce", type="AREA")
    fill_data.energy = 240.0
    fill_data.size = 4.0
    fill_data.color = (0.96, 0.94, 0.90)
    fill_obj = bpy.data.objects.new("PaperBounce", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (2.6, -2.5, 3.0)
    fill_obj.rotation_euler = (math.radians(28), math.radians(34), 0.0)

    # 真上からの正対オーソカメラ
    ortho_w = 5.05
    ortho_h = ortho_w * (res_y / res_x)
    cam_x = 0.82
    cam_y = -0.32

    cam_data = bpy.data.cameras.new("TopCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_w
    cam = bpy.data.objects.new("TopCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (cam_x, cam_y, 5.0)
    cam.rotation_euler = (0.0, 0.0, 0.0)
    scene.camera = cam

    # CSS位置合わせ用の正確なレンズ中心・内径比率を出力
    cx_pct = (0.0 - (cam_x - ortho_w / 2.0)) / ortho_w * 100.0
    cy_pct = ((cam_y + ortho_h / 2.0) - 0.0) / ortho_h * 100.0
    lens_diam_w_pct = (1.26 * 2.0) / ortho_w * 100.0
    lens_diam_h_pct = (1.26 * 2.0) / ortho_h * 100.0
    print(
        f"LENS_GEOMETRY: cx={cx_pct:.3f}% cy={cy_pct:.3f}% "
        f"diamW={lens_diam_w_pct:.3f}% diamH={lens_diam_h_pct:.3f}% aspect={res_x}/{res_y}"
    )

    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


def main() -> None:
    out_path = parse_out()
    clear_scene()
    setup_world()
    build_loupe()
    setup_camera_and_render(out_path)


if __name__ == "__main__":
    main()
