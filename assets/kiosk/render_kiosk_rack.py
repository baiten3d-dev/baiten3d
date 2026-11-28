"""
Baiten3D 駅売店（キオスク）物理3Dラック本体＋クロームワイヤーケージの
Blender Cycles 物理レンダリングスクリプト。

同一カメラ・同一スタジオ環境反射（高コントラストHDRI風ワールドシェーダ）から
以下のレイヤーを透過PNGとしてレンダリングする：
  1. kiosk-rack-body.png   : 新聞紙の背後に敷く、曲面のブラッシュドダークブロンズ金属ラック本体＋下部フェイシア
  2. kiosk-rack-wires.png  : 新聞紙の手前に重ねる、滑らかな曲げ加工クロームステンレス保持ワイヤー＋前面横バー
  3. kiosk-wire-slot.png   : モバイル2x2段・可変カラム用の単一ポケット向けクロームワイヤー

実行例:
  /opt/homebrew/bin/blender --background --python assets/kiosk/render_kiosk_rack.py -- --out-dir src/site/art
"""

import math
import os
import sys
import bpy
from mathutils import Vector


def parse_out_dir() -> str:
    argv = sys.argv
    if "--" in argv:
        extra = argv[argv.index("--") + 1 :]
        if "--out-dir" in extra:
            idx = extra.index("--out-dir")
            if idx + 1 < len(extra):
                return extra[idx + 1]
    return "."


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_high_contrast_station_world() -> None:
    """
    金属・クロームワイヤーが本物のステンレスに見えるよう、
    明暗のメリハリが強い駅ホーム・蛍光灯＋朝の窓光プロシージャル環境シェーダを構築する。
    """
    scene = bpy.context.scene
    world = bpy.data.worlds.new("StationKioskEnv")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    sep_xyz = nt.nodes.new("ShaderNodeSeparateXYZ")

    # 水平の強い明暗バンド（上下に明るい駅照明、正面〜下部は暗いホーム床・暗がり）
    wave_z = nt.nodes.new("ShaderNodeTexWave")
    wave_z.wave_type = "BANDS"
    wave_z.bands_direction = "Z"
    wave_z.inputs["Scale"].default_value = 2.4
    wave_z.inputs["Distortion"].default_value = 0.15

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.52
    ramp.color_ramp.elements[0].color = (0.015, 0.016, 0.018, 1.0)
    e_mid = ramp.color_ramp.elements.new(0.76)
    e_mid.color = (0.09, 0.09, 0.10, 1.0)
    ramp.color_ramp.elements[1].position = 0.88
    ramp.color_ramp.elements[1].color = (5.5, 5.2, 4.9, 1.0)

    # 左側（朝のホーム太陽光）の局所的な暖かい反射のみ
    ramp_x = nt.nodes.new("ShaderNodeValToRGB")
    ramp_x.color_ramp.elements[0].position = 0.0
    ramp_x.color_ramp.elements[0].color = (0.95, 0.82, 0.65, 1.0)
    ramp_x.color_ramp.elements[1].position = 0.32
    ramp_x.color_ramp.elements[1].color = (0.008, 0.009, 0.012, 1.0)

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.blend_type = "ADD"
    mix_col.inputs["Factor"].default_value = 0.35

    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.92
    out = nt.nodes.new("ShaderNodeOutputWorld")

    nt.links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], wave_z.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], sep_xyz.inputs["Vector"])
    nt.links.new(wave_z.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(sep_xyz.outputs["X"], ramp_x.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix_col.inputs[6])
    nt.links.new(ramp_x.outputs["Color"], mix_col.inputs[7])
    nt.links.new(mix_col.outputs[2], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def create_chrome_wire_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("ChromeWire")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    # リアルなステンレス鋼は正面反射が引き締まったガンメタル〜ハイライトが純白
    bsdf.inputs["Base Color"].default_value = (0.52, 0.54, 0.57, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.09
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.45
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    return mat


def create_anodized_bronze_material() -> bpy.types.Material:
    """駅売店ラックのブラッシュドダークブロンズ／アルマイト金属質感"""
    mat = bpy.data.materials.new("AnodizedBronzeMetal")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    # 細かい水平ヘアラインブラッシュド加工
    mapping.inputs["Scale"].default_value = (2.0, 2.0, 140.0)

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 14.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.65

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.075, 0.064, 0.056, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.145, 0.126, 0.112, 1.0)

    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.inputs["From Min"].default_value = 0.0
    rough_map.inputs["From Max"].default_value = 1.0
    rough_map.inputs["To Min"].default_value = 0.28
    rough_map.inputs["To Max"].default_value = 0.44

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.04
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(noise.outputs["Fac"], rough_map.inputs["Value"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    bsdf.inputs["Metallic"].default_value = 0.86
    return mat


def create_dark_recess_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("DarkRackInterior")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.025, 0.022, 0.02, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.5
    bsdf.inputs["Roughness"].default_value = 0.55
    return mat


def add_smooth_wire_curve(
    name: str,
    points: list[tuple[float, float, float]],
    bevel_depth: float,
    material: bpy.types.Material,
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    """連続した滑らかな曲げ加工クロームワイヤー（角にフィレット付き）"""
    curve_data = bpy.data.curves.new(name=f"{name}_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 20
    curve_data.bevel_depth = bevel_depth
    curve_data.bevel_resolution = 10
    curve_data.use_fill_caps = True

    spline = curve_data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, (x, y, z) in enumerate(points):
        spline.points[i].co = (x, y, z, 1.0)

    obj = bpy.data.objects.new(name, curve_data)
    collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def add_beveled_box(
    name: str,
    location: tuple[float, float, float],
    scale: tuple[float, float, float],
    bevel_width: float,
    material: bpy.types.Material,
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = bevel_width
    bev.segments = 5
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(material)

    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def build_curved_side_cheek(
    name: str,
    x_pos: float,
    material: bpy.types.Material,
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    """駅売店ラック両端の曲面金属チーク（左は朝の光を反射、右はクールな金属光沢）"""
    add_beveled_box(
        name=name,
        location=(x_pos, 0.08, -0.14),
        scale=(0.14, 0.72, 1.24),
        bevel_width=0.055,
        material=material,
        collection=collection,
    )
    # 上部の優雅なロールトップキャップ
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=36,
        radius=0.072,
        depth=0.68,
        location=(x_pos, 0.08, 0.48),
        rotation=(math.radians(90), 0.0, 0.0),
    )
    cap = bpy.context.active_object
    cap.name = f"{name}_TopCap"
    bpy.ops.object.shade_smooth()
    cap.data.materials.append(material)
    for col in list(cap.users_collection):
        col.objects.unlink(cap)
    collection.objects.link(cap)
    return cap


def build_kiosk_rack(
    body_col: bpy.types.Collection,
    wire_col: bpy.types.Collection,
    bronze_mat: bpy.types.Material,
    dark_mat: bpy.types.Material,
    chrome_mat: bpy.types.Material,
) -> None:
    # ラック全体幅: X in [-4.55, 4.55] (4スロット幅 各 2.15)
    # 両サイドのブラッシュド金属チーク
    build_curved_side_cheek("SideCheekLeft", -4.52, bronze_mat, body_col)
    build_curved_side_cheek("SideCheekRight", 4.52, bronze_mat, body_col)

    # 深い背面板（新聞の後ろの暗がりポケット）
    add_beveled_box(
        "RackBackWall",
        (0.0, 0.42, -0.02),
        (8.96, 0.08, 1.06),
        0.015,
        dark_mat,
        body_col,
    )
    # 背面上部の金属リップ（光を受けるエッジ）
    add_beveled_box(
        "RackBackTopRail",
        (0.0, 0.36, 0.50),
        (8.98, 0.14, 0.065),
        0.022,
        bronze_mat,
        body_col,
    )

    # 4スロット間の仕切り金属リブ
    for div_x in (-2.22, 0.0, 2.22):
        add_beveled_box(
            f"Divider_{div_x}",
            (div_x, 0.18, -0.02),
            (0.045, 0.56, 0.96),
            0.012,
            bronze_mat,
            body_col,
        )

    # 下部ブラッシュド金属フェイシア（カテゴリ銘板が乗る棚板前面）
    add_beveled_box(
        "LowerFascia",
        (0.0, -0.18, -0.60),
        (9.02, 0.24, 0.34),
        0.022,
        bronze_mat,
        body_col,
    )
    # 下部フェイシア上端のシャープな面取りトリムバー
    add_beveled_box(
        "LowerFasciaLip",
        (0.0, -0.24, -0.44),
        (9.04, 0.14, 0.042),
        0.014,
        bronze_mat,
        body_col,
    )
    # 棚底のダークベース
    add_beveled_box(
        "LowerBaseShadow",
        (0.0, -0.12, -0.82),
        (9.08, 0.40, 0.14),
        0.01,
        dark_mat,
        body_col,
    )

    # ── クロームワイヤーケージ（新聞の手前レイヤー） ──
    # 連続する前面水平ステンレスバー（上部・下部）
    add_smooth_wire_curve(
        "MainFrontBar",
        [(-4.46, -0.27, -0.08), (4.46, -0.27, -0.08)],
        bevel_depth=0.024,
        material=chrome_mat,
        collection=wire_col,
    )
    add_smooth_wire_curve(
        "LowerFrontBar",
        [(-4.46, -0.25, -0.41), (4.46, -0.25, -0.41)],
        bevel_depth=0.019,
        material=chrome_mat,
        collection=wire_col,
    )

    # 4スロットそれぞれに、本物のキオスクラックの丸みのあるU字／V字押さえワイヤー
    slot_centers = (-3.33, -1.11, 1.11, 3.33)
    for idx, cx in enumerate(slot_centers):
        # 左側リテーナー（上から丸く曲がり下バーへ斜めに降りて溶接）
        left_pts = [
            (cx - 1.02, -0.05, 0.17),
            (cx - 0.96, -0.18, 0.18),
            (cx - 0.88, -0.25, 0.14),
            (cx - 0.72, -0.26, -0.12),
            (cx - 0.56, -0.25, -0.41),
        ]
        add_smooth_wire_curve(
            f"SlotWireL_{idx}",
            left_pts,
            bevel_depth=0.018,
            material=chrome_mat,
            collection=wire_col,
        )
        # 右側リテーナー（対称カーブ）
        right_pts = [
            (cx + 1.02, -0.05, 0.17),
            (cx + 0.96, -0.18, 0.18),
            (cx + 0.88, -0.25, 0.14),
            (cx + 0.72, -0.26, -0.12),
            (cx + 0.56, -0.25, -0.41),
        ]
        add_smooth_wire_curve(
            f"SlotWireR_{idx}",
            right_pts,
            bevel_depth=0.018,
            material=chrome_mat,
            collection=wire_col,
        )


def setup_lighting_and_camera() -> tuple[bpy.types.Object, bpy.types.Object]:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # 左上からの朝の柔らかい太陽光キーライト
    key_data = bpy.data.lights.new("MorningSunKey", type="AREA")
    key_data.energy = 1200.0
    key_data.size = 4.5
    key_data.color = (1.0, 0.93, 0.82)
    key_obj = bpy.data.objects.new("MorningSunKey", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-6.5, -5.5, 4.8)
    key_obj.rotation_euler = (math.radians(52), 0.0, math.radians(-42))

    # 上部からの駅コンコース蛍光灯ストリップ（金属の上端に鋭いハイライトを作る）
    strip_data = bpy.data.lights.new("ConcourseStrip", type="AREA")
    strip_data.shape = "RECTANGLE"
    strip_data.size = 9.0
    strip_data.size_y = 0.45
    strip_data.energy = 420.0
    strip_data.color = (0.96, 0.98, 1.0)
    strip_obj = bpy.data.objects.new("ConcourseStrip", strip_data)
    scene.collection.objects.link(strip_obj)
    strip_obj.location = (0.0, -3.2, 3.6)
    strip_obj.rotation_euler = (math.radians(42), 0.0, 0.0)

    # 右からのクールなホーム反射リムライト
    rim_data = bpy.data.lights.new("CoolPlatformRim", type="AREA")
    rim_data.energy = 380.0
    rim_data.size = 3.2
    rim_data.color = (0.82, 0.90, 1.0)
    rim_obj = bpy.data.objects.new("CoolPlatformRim", rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = (6.8, -4.0, 2.2)
    rim_obj.rotation_euler = (math.radians(64), 0.0, math.radians(48))

    # 全体4スロット用正対カメラ
    full_cam_data = bpy.data.cameras.new("FullRackCam")
    full_cam_data.type = "ORTHO"
    full_cam_data.ortho_scale = 9.35
    full_cam = bpy.data.objects.new("FullRackCam", full_cam_data)
    scene.collection.objects.link(full_cam)
    full_cam.location = (0.0, -6.0, -0.14)
    full_cam.rotation_euler = (math.radians(90), 0.0, 0.0)

    # 単一スロット（モバイル2x2／検索フィルタ時用）正対カメラ
    slot_cam_data = bpy.data.cameras.new("SingleSlotCam")
    slot_cam_data.type = "ORTHO"
    slot_cam_data.ortho_scale = 2.22
    slot_cam = bpy.data.objects.new("SingleSlotCam", slot_cam_data)
    scene.collection.objects.link(slot_cam)
    slot_cam.location = (-1.11, -6.0, -0.13)
    slot_cam.rotation_euler = (math.radians(90), 0.0, 0.0)

    return full_cam, slot_cam


def main() -> None:
    out_dir = parse_out_dir()
    os.makedirs(out_dir, exist_ok=True)

    clear_scene()
    setup_high_contrast_station_world()

    scene = bpy.context.scene
    body_col = bpy.data.collections.new("RackBody")
    wire_col = bpy.data.collections.new("RackWires")
    scene.collection.children.link(body_col)
    scene.collection.children.link(wire_col)

    bronze_mat = create_anodized_bronze_material()
    dark_mat = create_dark_recess_material()
    chrome_mat = create_chrome_wire_material()

    build_kiosk_rack(body_col, wire_col, bronze_mat, dark_mat, chrome_mat)
    full_cam, slot_cam = setup_lighting_and_camera()

    # 1. ラック本体レイヤー（背面）
    scene.camera = full_cam
    scene.render.resolution_x = 1800
    scene.render.resolution_y = 360
    wire_col.hide_render = True
    body_col.hide_render = False
    scene.render.filepath = os.path.join(out_dir, "kiosk-rack-body.png")
    bpy.ops.render.render(write_still=True)

    # 2. クロームワイヤー全体レイヤー（前面）
    wire_col.hide_render = False
    body_col.hide_render = True
    scene.render.filepath = os.path.join(out_dir, "kiosk-rack-wires.png")
    bpy.ops.render.render(write_still=True)

    # 3. 単一スロット用クロームワイヤー（モバイル2x2・絞り込み用）
    scene.camera = slot_cam
    scene.render.resolution_x = 640
    scene.render.resolution_y = 260
    wire_col.hide_render = False
    body_col.hide_render = True
    scene.render.filepath = os.path.join(out_dir, "kiosk-wire-slot.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
