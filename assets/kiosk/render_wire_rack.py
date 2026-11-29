"""
Baiten3D 駅売店（キオスク）金属ワイヤーポケットの Blender 物理レンダリングスクリプト。

新聞紙の手前に透過オーバーレイとして合成するための、リアルなブラッシュドステンレス製
ワイヤーバー（横棒＋斜めV字押さえバー）を透過 PNG として出力する。

実行例:
  blender --background --python assets/kiosk/render_wire_rack.py -- --out src/site/art/kiosk-wire-slot.png
"""

import math
import sys
import bpy
from mathutils import Vector


def parse_out_path() -> str:
    argv = sys.argv
    if "--" in argv:
        extra = argv[argv.index("--") + 1 :]
        if "--out" in extra:
            idx = extra.index("--out")
            if idx + 1 < len(extra):
                return extra[idx + 1]
    return "kiosk-wire-slot.png"


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_chrome_material() -> bpy.types.Material:
    mat = bpy.data.materials.new(name="BrushedSteelWire")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.76, 0.78, 0.80, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.96
    bsdf.inputs["Roughness"].default_value = 0.22
    return mat


def add_cylinder_between(
    name: str,
    p1: tuple[float, float, float],
    p2: tuple[float, float, float],
    radius: float,
    material: bpy.types.Material,
) -> None:
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    length = diff.length
    mid = (v1 + v2) / 2.0

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32, radius=radius, depth=length, location=mid
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = diff.to_track_quat("Z", "Y")
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(material)


def build_wire_pocket(material: bpy.types.Material) -> None:
    # 1スロット幅 [-1.0, 1.0], 高さ [-0.6, 0.6] の正対オーソカメラ空間
    r_main = 0.022
    r_sub = 0.017

    # 上部の水平フロント保持バー
    add_cylinder_between("TopFrontBar", (-1.04, 0.0, 0.06), (1.04, 0.0, 0.06), r_main, material)
    # 下部の水平ベースバー
    add_cylinder_between("BottomBar", (-1.04, 0.0, -0.44), (1.04, 0.0, -0.44), r_sub, material)

    # 左側の斜めV字押さえワイヤー
    add_cylinder_between("LeftDiagOuter", (-0.96, 0.02, 0.26), (-0.72, 0.0, -0.44), r_sub, material)
    add_cylinder_between("LeftDiagInner", (-0.72, 0.0, -0.44), (-0.42, 0.02, 0.22), r_sub, material)

    # 右側の斜めV字押さえワイヤー
    add_cylinder_between("RightDiagInner", (0.42, 0.02, 0.22), (0.72, 0.0, -0.44), r_sub, material)
    add_cylinder_between("RightDiagOuter", (0.72, 0.0, -0.44), (0.96, 0.02, 0.26), r_sub, material)


def setup_camera_and_lighting() -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x = 640
    scene.render.resolution_y = 384
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # ワールド環境光（朝の駅ホームの柔らかな反射を作る）
    world = bpy.data.worlds.new("MorningKioskWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.85, 0.80, 0.72, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    # キーライト（左上からの朝の自然光）
    key_data = bpy.data.lights.new("KeyLight", type="AREA")
    key_data.energy = 120.0
    key_data.size = 2.4
    key_data.color = (1.0, 0.95, 0.88)
    key_obj = bpy.data.objects.new("KeyLight", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-1.6, -2.5, 2.0)
    key_obj.rotation_euler = (math.radians(52), 0.0, math.radians(-30))

    # リムライト（右からのクールな駅ホーム反射）
    rim_data = bpy.data.lights.new("RimLight", type="AREA")
    rim_data.energy = 60.0
    rim_data.size = 2.0
    rim_data.color = (0.88, 0.93, 1.0)
    rim_obj = bpy.data.objects.new("RimLight", rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = (1.8, -2.0, 1.2)
    rim_obj.rotation_euler = (math.radians(65), 0.0, math.radians(38))

    # 正対カメラ
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.06
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -3.0, -0.08)
    cam_obj.rotation_euler = (math.radians(90), 0.0, 0.0)
    scene.camera = cam_obj


def main() -> None:
    out_path = parse_out_path()
    clear_scene()
    mat = create_chrome_material()
    build_wire_pocket(mat)
    setup_camera_and_lighting()
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
