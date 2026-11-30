"""
Baiten3D 駅売店 雑誌・週刊誌ラック（4区画・物理ブラッシュドアルミ本体＋クローム前面ガード）の
Blender Cycles 物理レンダリングスクリプト。

同一カメラ・同一スタジオ環境反射・同一解像度（1920x500）から
以下の2レイヤーを透過PNGとしてレンダリングする：
  1. magazine-rack-body.png  : 雑誌の背後に敷く、4区画のブラッシュドアルミ金属ラック本体＋下部フェイシア
  2. magazine-rack-guard.png : 雑誌の手前に重ねる、4区画対応の2段クローム前面保持バー＋留め具ポスト

実行例:
  /snap/bin/blender --background --python assets/kiosk/render_magazine_rack.py -- --out-dir /tmp/mag-rack
"""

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
    return "."


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_station_world() -> None:
    """駅コンコース照明＋朝のホーム反射を作るプロシージャル環境シェーダ"""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("MagazineRackEnv")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    sep_xyz = nt.nodes.new("ShaderNodeSeparateXYZ")

    wave_z = nt.nodes.new("ShaderNodeTexWave")
    wave_z.wave_type = "BANDS"
    wave_z.bands_direction = "Z"
    wave_z.inputs["Scale"].default_value = 2.4
    wave_z.inputs["Distortion"].default_value = 0.12

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.45
    ramp.color_ramp.elements[0].color = (0.04, 0.042, 0.046, 1.0)
    e_mid = ramp.color_ramp.elements.new(0.72)
    e_mid.color = (0.20, 0.195, 0.19, 1.0)
    ramp.color_ramp.elements[1].position = 0.88
    ramp.color_ramp.elements[1].color = (4.8, 4.6, 4.35, 1.0)

    ramp_x = nt.nodes.new("ShaderNodeValToRGB")
    ramp_x.color_ramp.elements[0].position = 0.0
    ramp_x.color_ramp.elements[0].color = (0.95, 0.88, 0.78, 1.0)
    ramp_x.color_ramp.elements[1].position = 0.36
    ramp_x.color_ramp.elements[1].color = (0.05, 0.055, 0.065, 1.0)

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.blend_type = "ADD"
    mix_col.inputs["Factor"].default_value = 0.35

    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.95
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


def create_champagne_aluminum_material() -> bpy.types.Material:
    """雑誌ラック本体用の明るいブラッシュド・シャンパンアルミ質感"""
    mat = bpy.data.materials.new("ChampagneAluminum")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (2.0, 2.0, 120.0)

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 16.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.6

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.39, 0.365, 0.335, 1.0)
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = (0.54, 0.51, 0.47, 1.0)

    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.inputs["From Min"].default_value = 0.0
    rough_map.inputs["From Max"].default_value = 1.0
    rough_map.inputs["To Min"].default_value = 0.24
    rough_map.inputs["To Max"].default_value = 0.38

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.03
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(noise.outputs["Fac"], rough_map.inputs["Value"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    bsdf.inputs["Metallic"].default_value = 0.78
    return mat


def create_satin_backpanel_material() -> bpy.types.Material:
    """ポケット背板用の落ち着いたサテンアルミ質感"""
    mat = bpy.data.materials.new("SatinBackPanel")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.26, 0.242, 0.222, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.62
    bsdf.inputs["Roughness"].default_value = 0.48
    return mat


def create_dark_base_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("DarkRackBase")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.14, 0.13, 0.12, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.55
    bsdf.inputs["Roughness"].default_value = 0.50
    return mat


def create_chrome_guard_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("ChromeGuard")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.72, 0.74, 0.77, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.11
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.40
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    return mat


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


def add_cylinder(
    name: str,
    location: tuple[float, float, float],
    radius: float,
    depth: float,
    rotation: tuple[float, float, float],
    material: bpy.types.Material,
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=36,
        radius=radius,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(material)
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def add_side_pillar(
    name: str,
    x_pos: float,
    material: bpy.types.Material,
    collection: bpy.types.Collection,
) -> None:
    """両端の丸型ステンレス柱＋上部球体キャップ（Z: -1.16 〜 +1.18）"""
    add_cylinder(
        name=f"{name}_Shaft",
        location=(x_pos, -0.02, -0.02),
        radius=0.115,
        depth=2.24,
        rotation=(0.0, 0.0, 0.0),
        material=material,
        collection=collection,
    )
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=32,
        ring_count=16,
        radius=0.118,
        location=(x_pos, -0.02, 1.11),
    )
    cap = bpy.context.active_object
    cap.name = f"{name}_Cap"
    bpy.ops.object.shade_smooth()
    cap.data.materials.append(material)
    for col in list(cap.users_collection):
        col.objects.unlink(cap)
    collection.objects.link(cap)


def build_magazine_rack(
    body_col: bpy.types.Collection,
    guard_col: bpy.types.Collection,
    alu_mat: bpy.types.Material,
    back_mat: bpy.types.Material,
    dark_mat: bpy.types.Material,
    chrome_mat: bpy.types.Material,
) -> None:
    """
    カメラ ortho_scale = 9.60, resolution = 1920 x 500
    -> 表示空間 X: [-4.80, +4.80], Z: [-1.25, +1.25] (center Z = 0.0)
    下から:
      Z = -1.24 〜 -1.14 : ダークベース影
      Z = -1.14 〜 -0.74 : 下部フェイシア（高さ 0.40 = 全体の16%、銘板エリア）
      Z = -0.74 〜 -0.68 : 下部フェイシア上リップ
      Z = -0.68 〜 +1.00 : 4区画の背面板＆仕切りリブ
      Z = +0.98 〜 +1.14 : 上部水平ロールパイプ（丸バー）
      前面ガード（guard_col）:
        Z = -0.46（太バー）および Z = -0.60（細バー）、5本の縦留め具ポスト
    """
    # 1. 両端の丸型支柱
    add_side_pillar("SidePillarL", -4.60, alu_mat, body_col)
    add_side_pillar("SidePillarR", 4.60, alu_mat, body_col)

    # 2. 上部水平ロールパイプ（丸みのあるトップレール）
    add_cylinder(
        "TopRollBar",
        location=(0.0, 0.14, 1.03),
        radius=0.095,
        depth=9.20,
        rotation=(0.0, math.radians(90), 0.0),
        material=alu_mat,
        collection=body_col,
    )

    # 3. 背面パネル（4区画ポケット奥）
    add_beveled_box(
        "RackBackPanel",
        (0.0, 0.34, 0.12),
        (9.08, 0.08, 1.76),
        0.015,
        back_mat,
        body_col,
    )

    # 4. 4スロット間の仕切りリブ（CSS repeat(4, 1fr) + gap 2.2% + padding 3.2% に一致）
    divider_xs = (-2.30, 0.0, 2.30)
    for idx, div_x in enumerate(divider_xs):
        add_beveled_box(
            f"Divider_{idx}",
            (div_x, 0.14, 0.13),
            (0.052, 0.44, 1.72),
            0.014,
            alu_mat,
            body_col,
        )

    # 5. 下部ブラッシュドアルミ・フェイシア（銘板が乗る前面帯）
    add_beveled_box(
        "LowerFascia",
        (0.0, -0.14, -0.94),
        (9.12, 0.24, 0.40),
        0.022,
        alu_mat,
        body_col,
    )
    add_beveled_box(
        "LowerFasciaLip",
        (0.0, -0.21, -0.73),
        (9.14, 0.16, 0.055),
        0.016,
        alu_mat,
        body_col,
    )
    add_beveled_box(
        "LowerBaseShadow",
        (0.0, -0.06, -1.18),
        (9.02, 0.36, 0.10),
        0.01,
        dark_mat,
        body_col,
    )

    # 6. 前面クロームガード（雑誌の下部を押さえる2段水平バー＋5支柱ポスト）
    #    Z = -0.44（上段太バー）/ Z = -0.60（下段細バー）
    add_cylinder(
        "GuardUpperBar",
        location=(0.0, -0.34, -0.44),
        radius=0.036,
        depth=9.24,
        rotation=(0.0, math.radians(90), 0.0),
        material=chrome_mat,
        collection=guard_col,
    )
    add_cylinder(
        "GuardLowerBar",
        location=(0.0, -0.34, -0.60),
        radius=0.022,
        depth=9.24,
        rotation=(0.0, math.radians(90), 0.0),
        material=chrome_mat,
        collection=guard_col,
    )

    for idx, px in enumerate((-4.60, -2.30, 0.0, 2.30, 4.60)):
        add_beveled_box(
            f"GuardPost_{idx}",
            (px, -0.32, -0.52),
            (0.095, 0.08, 0.27),
            0.018,
            chrome_mat,
            guard_col,
        )


def setup_lighting_and_camera() -> bpy.types.Object:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 500
    scene.render.resolution_percentage = 100

    # 左上からの柔らかい朝の光
    key_data = bpy.data.lights.new("MorningSunKey", type="AREA")
    key_data.energy = 1150.0
    key_data.size = 5.0
    key_data.color = (1.0, 0.94, 0.86)
    key_obj = bpy.data.objects.new("MorningSunKey", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-6.2, -5.8, 4.6)
    key_obj.rotation_euler = (math.radians(52), 0.0, math.radians(-40))

    # 上部コンコース蛍光灯（上部ロールバー・下部リップに水平ハイライト）
    strip_data = bpy.data.lights.new("ConcourseStrip", type="AREA")
    strip_data.shape = "RECTANGLE"
    strip_data.size = 9.4
    strip_data.size_y = 0.55
    strip_data.energy = 440.0
    strip_data.color = (0.97, 0.985, 1.0)
    strip_obj = bpy.data.objects.new("ConcourseStrip", strip_data)
    scene.collection.objects.link(strip_obj)
    strip_obj.location = (0.0, -3.4, 3.8)
    strip_obj.rotation_euler = (math.radians(44), 0.0, 0.0)

    # 右からのクールなリムライト
    rim_data = bpy.data.lights.new("CoolPlatformRim", type="AREA")
    rim_data.energy = 360.0
    rim_data.size = 3.5
    rim_data.color = (0.86, 0.92, 1.0)
    rim_obj = bpy.data.objects.new("CoolPlatformRim", rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = (6.6, -4.2, 2.2)
    rim_obj.rotation_euler = (math.radians(64), 0.0, math.radians(46))

    cam_data = bpy.data.cameras.new("MagazineRackCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 9.60
    cam = bpy.data.objects.new("MagazineRackCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0.0, -6.0, 0.0)
    cam.rotation_euler = (math.radians(90), 0.0, 0.0)
    scene.camera = cam
    return cam


def main() -> None:
    out_dir = parse_out_dir()
    os.makedirs(out_dir, exist_ok=True)

    clear_scene()
    setup_station_world()

    scene = bpy.context.scene
    body_col = bpy.data.collections.new("MagazineRackBody")
    guard_col = bpy.data.collections.new("MagazineRackGuard")
    scene.collection.children.link(body_col)
    scene.collection.children.link(guard_col)

    alu_mat = create_champagne_aluminum_material()
    back_mat = create_satin_backpanel_material()
    dark_mat = create_dark_base_material()
    chrome_mat = create_chrome_guard_material()

    build_magazine_rack(body_col, guard_col, alu_mat, back_mat, dark_mat, chrome_mat)
    setup_lighting_and_camera()

    # 1. ラック本体レイヤー（背面）
    guard_col.hide_render = True
    body_col.hide_render = False
    scene.render.filepath = os.path.join(out_dir, "magazine-rack-body.png")
    bpy.ops.render.render(write_still=True)

    # 2. 前面クロームガードレイヤー（手前）
    guard_col.hide_render = False
    body_col.hide_render = True
    scene.render.filepath = os.path.join(out_dir, "magazine-rack-guard.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
