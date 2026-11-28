"""
Baiten3D 駅売店用の物理マテリアルパーツを Blender Cycles でレンダリングするスクリプト：
  1. kiosk-plaque.png          : 面取りされたブラッシュドアルミ銘板＋両端の機械加工ステンレスリベットネジ
  2. folded-newsprint-blank.png: 実写古紙テクスチャをUVマッピングした二つ折り新聞の束（上端の柔らかな折り目＋複数枚のズレ＋自然な紙のふくらみ）

実行例:
  /opt/homebrew/bin/blender --background --python assets/kiosk/render_plaque_and_folded.py -- \
    --paper-tex /tmp/baiten-paper-tile.png --out-dir /tmp/baiten-blender-out
"""

import math
import os
import sys
import bpy


def parse_args() -> tuple[str, str]:
    argv = sys.argv
    paper_tex = ""
    out_dir = "."
    if "--" in argv:
        extra = argv[argv.index("--") + 1 :]
        if "--paper-tex" in extra:
            idx = extra.index("--paper-tex")
            if idx + 1 < len(extra):
                paper_tex = extra[idx + 1]
        if "--out-dir" in extra:
            idx = extra.index("--out-dir")
            if idx + 1 < len(extra):
                out_dir = extra[idx + 1]
    return paper_tex, out_dir


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_studio_world() -> None:
    scene = bpy.context.scene
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 2.6

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.2
    ramp.color_ramp.elements[0].color = (0.12, 0.12, 0.13, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (1.65, 1.58, 1.48, 1.0)

    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.0
    out = nt.nodes.new("ShaderNodeOutputWorld")

    nt.links.new(tc.outputs["Generated"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def render_plaque(out_path: str) -> None:
    clear_scene()
    setup_studio_world()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x = 560
    scene.render.resolution_y = 148
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # ブラッシュドアルミマテリアル
    alu = bpy.data.materials.new("BrushedAluminum")
    alu.use_nodes = True
    nt = alu.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.5, 1.5, 220.0)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 18.0
    noise.inputs["Detail"].default_value = 10.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.58, 0.60, 0.63, 1.0)
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = (0.80, 0.82, 0.85, 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.035
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Metallic"].default_value = 0.92
    bsdf.inputs["Roughness"].default_value = 0.26

    # リベット／ステンレスネジマテリアル
    screw_mat = bpy.data.materials.new("SteelRivet")
    screw_mat.use_nodes = True
    s_bsdf = screw_mat.node_tree.nodes.get("Principled BSDF")
    s_bsdf.inputs["Base Color"].default_value = (0.42, 0.44, 0.47, 1.0)
    s_bsdf.inputs["Metallic"].default_value = 0.98
    s_bsdf.inputs["Roughness"].default_value = 0.18

    # プレート本体（面取りベベル付き）
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.0))
    plate = bpy.context.active_object
    plate.scale = (3.40, 0.12, 0.82)
    bpy.ops.object.transform_apply(scale=True)
    bev = plate.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.055
    bev.segments = 6
    bpy.ops.object.shade_smooth()
    plate.data.materials.append(alu)

    # 両端の丸頭リベット＋溝
    for sx in (-1.42, 1.42):
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=32, ring_count=16, radius=0.072, location=(sx, -0.052, 0.0)
        )
        rivet = bpy.context.active_object
        rivet.scale = (1.0, 0.42, 1.0)
        bpy.ops.object.shade_smooth()
        rivet.data.materials.append(screw_mat)

        # リベット周囲の微細な座ぐりリング
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.085,
            minor_radius=0.012,
            location=(sx, -0.056, 0.0),
            rotation=(math.radians(90), 0.0, 0.0),
        )
        ring = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        ring.data.materials.append(screw_mat)

    # キーライト（左上からの朝の光で金属ベベルを際立たせる）
    k_data = bpy.data.lights.new("Key", type="AREA")
    k_data.energy = 180.0
    k_data.size = 2.5
    k_data.color = (1.0, 0.96, 0.90)
    k_obj = bpy.data.objects.new("Key", k_data)
    scene.collection.objects.link(k_obj)
    k_obj.location = (-2.2, -3.0, 2.4)
    k_obj.rotation_euler = (math.radians(48), 0.0, math.radians(-32))

    # クールな右リムライト
    r_data = bpy.data.lights.new("Rim", type="AREA")
    r_data.energy = 80.0
    r_data.size = 2.0
    r_data.color = (0.86, 0.92, 1.0)
    r_obj = bpy.data.objects.new("Rim", r_data)
    scene.collection.objects.link(r_obj)
    r_obj.location = (2.6, -2.5, -1.6)
    r_obj.rotation_euler = (math.radians(122), 0.0, math.radians(36))

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 3.58
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0.0, -3.0, 0.0)
    cam.rotation_euler = (math.radians(90), 0.0, 0.0)
    scene.camera = cam

    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


def render_folded_newsprint(paper_tex: str, out_path: str) -> None:
    """実写古紙テクスチャ＋3D曲面＋複数枚の紙の重なりでリアルな二つ折り新聞束をレンダリング"""
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x = 760
    scene.render.resolution_y = 940
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    world = bpy.data.worlds.new("PaperWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.92, 0.90, 0.86, 1.0)
    bg.inputs["Strength"].default_value = 0.55

    # 実写古紙テクスチャを使った新聞紙シェーダ（微細バンプ＋高ラフネス紙質感）
    mat = bpy.data.materials.new("RealNewsprint")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.92
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.08

    if paper_tex and os.path.exists(paper_tex):
        img = bpy.data.images.load(paper_tex)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.09
        bump.inputs["Distance"].default_value = 0.002
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    else:
        bsdf.inputs["Base Color"].default_value = (0.86, 0.84, 0.79, 1.0)

    # 6枚の薄い新聞紙シートを重ねて、上端の柔らかな二つ折りカーブと複数枚の自然なズレ＋影を作る
    sheet_configs = [
        # (dx, dy, dz, rot_y_deg, scale_x, scale_z, bulge)
        (0.000, 0.000, 0.000, 0.0, 0.960, 0.955, 0.022),
        (0.018, 0.024, 0.026, -0.55, 0.968, 0.964, 0.016),
        (-0.014, 0.048, 0.048, 0.65, 0.974, 0.972, 0.012),
        (0.028, 0.072, 0.068, -0.80, 0.980, 0.980, 0.009),
        (-0.016, 0.096, 0.084, 0.45, 0.986, 0.986, 0.007),
        (0.022, 0.120, 0.098, -0.35, 0.992, 0.992, 0.005),
    ]

    for idx, (dx, dy, dz, rot_deg, sx, sz, bulge) in enumerate(sheet_configs):
        bpy.ops.mesh.primitive_grid_add(
            x_subdivisions=28,
            y_subdivisions=36,
            size=1.0,
            location=(0.0, 0.0, 0.0),
        )
        obj = bpy.context.active_object
        obj.name = f"NewsSheet_{idx}"

        # XYグリッドをXZ面（正面立ち上がり）に変換しつつ、上端の折り返し丸み＋自然な紙のうねりを付与
        mesh = obj.data
        w = 1.88 * sx
        h = 2.34 * sz
        for v in mesh.vertices:
            u = v.co.x  # [-0.5, 0.5]
            t = v.co.y  # [-0.5, 0.5] (下→上)
            x = u * w
            z = t * h
            # 上端（t > 0.44）は二つ折りの背のように奥へ緩やかに丸まる
            fold_back = 0.0
            if t > 0.44:
                ft = (t - 0.44) / 0.06
                fold_back = (ft * ft) * 0.055
            # ワイヤー押さえ・重力によるごくわずかな自然な紙のうねり
            ripple = (
                bulge * math.sin((u + 0.5) * math.pi) * math.cos(t * math.pi * 0.7)
                + 0.004 * math.sin(u * 9.0 + idx * 1.4) * math.cos(t * 7.0 + idx)
            )
            y = -ripple + fold_back
            v.co.x = x
            v.co.y = y
            v.co.z = z
        mesh.update()

        obj.location = (dx, dy, dz)
        obj.rotation_euler = (0.0, math.radians(rot_deg), 0.0)
        bpy.ops.object.shade_smooth()
        obj.data.materials.append(mat)

    # 左上からの朝の自然光（紙のふくらみ・重なりエッジの影を美しく出す）
    key_data = bpy.data.lights.new("MorningLight", type="AREA")
    key_data.energy = 340.0
    key_data.size = 3.2
    key_data.color = (1.0, 0.96, 0.90)
    key_obj = bpy.data.objects.new("MorningLight", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-2.6, -4.2, 2.8)
    key_obj.rotation_euler = (math.radians(56), 0.0, math.radians(-30))

    # 柔らかい正面フィル
    fill_data = bpy.data.lights.new("SoftFill", type="AREA")
    fill_data.energy = 145.0
    fill_data.size = 4.5
    fill_data.color = (0.94, 0.96, 1.0)
    fill_obj = bpy.data.objects.new("SoftFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (1.8, -5.0, 0.2)
    fill_obj.rotation_euler = (math.radians(88), 0.0, math.radians(20))

    cam_data = bpy.data.cameras.new("PaperCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.52
    cam = bpy.data.objects.new("PaperCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0.01, -5.0, 0.045)
    cam.rotation_euler = (math.radians(90), 0.0, 0.0)
    scene.camera = cam

    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


def main() -> None:
    paper_tex, out_dir = parse_args()
    os.makedirs(out_dir, exist_ok=True)
    render_plaque(os.path.join(out_dir, "kiosk-plaque.png"))
    render_folded_newsprint(
        paper_tex, os.path.join(out_dir, "folded-newsprint-blank.png")
    )


if __name__ == "__main__":
    main()
