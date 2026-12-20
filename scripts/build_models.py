import math
import os
import bpy
import bmesh
from mathutils import Vector

OUT_DIR = "/workspace/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, base_color, metallic=0.0, roughness=0.4, clearcoat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = 0.06
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_bevel(obj, width=0.04, segments=3):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def smart_uv(obj):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def smooth_shade(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_box(name, size, location, mat, bevel=0.04):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=3)
    smooth_shade(obj)
    smart_uv(obj)
    obj.data.materials.append(mat)
    return obj


def add_wheel(name, x, y, z, radius, width, tire_mat, rim_mat):
    # Tire
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius, depth=width, location=(x, y, z), rotation=(math.radians(90), 0, 0))
    tire = bpy.context.active_object
    tire.name = f"{name}_tire"
    add_bevel(tire, width=0.025, segments=2)
    smooth_shade(tire)
    smart_uv(tire)
    tire.data.materials.append(tire_mat)

    # Alloy rim
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=radius * 0.62, depth=width + 0.015, location=(x, y, z), rotation=(math.radians(90), 0, 0))
    rim = bpy.context.active_object
    rim.name = f"{name}_rim"
    smooth_shade(rim)
    smart_uv(rim)
    rim.data.materials.append(rim_mat)
    return [tire, rim]


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_lights=False,
        export_cameras=False,
        export_apply=True,
    )
    print(f"Exported {path}")


def build_sport_car():
    """2-cell sleek glossy toy sports car, oriented along +X (length ~1.76, width ~0.78)."""
    clear_scene()
    paint = make_material("CarPaint", (0.9, 0.14, 0.18), metallic=0.25, roughness=0.14, clearcoat=1.0)
    glass = make_material("CarGlass", (0.08, 0.12, 0.18), metallic=0.1, roughness=0.06, clearcoat=1.0)
    trim = make_material("CarTrim", (0.12, 0.13, 0.16), metallic=0.2, roughness=0.45)
    tire = make_material("CarTire", (0.07, 0.07, 0.08), metallic=0.0, roughness=0.82)
    rim = make_material("CarRim", (0.85, 0.88, 0.92), metallic=0.92, roughness=0.18)
    headlight = make_material("Headlight", (1.0, 0.96, 0.84), roughness=0.1, emission=(1.0, 0.95, 0.8), emission_strength=3.5)
    taillight = make_material("Taillight", (1.0, 0.12, 0.12), roughness=0.1, emission=(1.0, 0.15, 0.12), emission_strength=3.2)

    # Lower chassis skirt
    add_box("Chassis", (1.68, 0.76, 0.14), (0, 0, 0.17), trim, bevel=0.03)
    # Main sculpted body
    body = add_box("Body", (1.76, 0.78, 0.28), (0, 0, 0.34), paint, bevel=0.07)
    # Hood aerodynamic accent
    add_box("HoodScoop", (0.52, 0.56, 0.08), (0.36, 0, 0.48), paint, bevel=0.03)
    # Cabin (tapered roof)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.10, 0, 0.58))
    cabin = bpy.context.active_object
    cabin.name = "Cabin"
    cabin.scale = (0.86, 0.64, 0.28)
    bpy.ops.object.transform_apply(scale=True)
    bm = bmesh.new()
    bm.from_mesh(cabin.data)
    for v in bm.verts:
        if v.co.z > 0.58:
            v.co.y *= 0.80
            if v.co.x > -0.10:
                v.co.x -= 0.16
            else:
                v.co.x += 0.10
    bm.to_mesh(cabin.data)
    bm.free()
    add_bevel(cabin, width=0.05, segments=3)
    smooth_shade(cabin)
    smart_uv(cabin)
    cabin.data.materials.append(glass)

    # Roof cap in car paint
    add_box("RoofCap", (0.56, 0.50, 0.05), (-0.13, 0, 0.715), paint, bevel=0.02)

    # Rear sporty spoiler
    add_box("SpoilerWing", (0.14, 0.74, 0.035), (-0.78, 0, 0.56), paint, bevel=0.01)
    add_box("SpoilerL", (0.08, 0.04, 0.10), (-0.76, 0.26, 0.50), trim, bevel=0.008)
    add_box("SpoilerR", (0.08, 0.04, 0.10), (-0.76, -0.26, 0.50), trim, bevel=0.008)

    # Side mirrors
    add_box("MirrorL", (0.08, 0.08, 0.05), (0.14, 0.41, 0.51), paint, bevel=0.015)
    add_box("MirrorR", (0.08, 0.08, 0.05), (0.14, -0.41, 0.51), paint, bevel=0.015)

    # Headlights & Taillights (+X is front)
    add_box("HeadlightL", (0.05, 0.17, 0.07), (0.87, 0.24, 0.36), headlight, bevel=0.012)
    add_box("HeadlightR", (0.05, 0.17, 0.07), (0.87, -0.24, 0.36), headlight, bevel=0.012)
    add_box("TaillightBar", (0.04, 0.64, 0.06), (-0.87, 0, 0.38), taillight, bevel=0.012)

    # Front grille
    add_box("Grille", (0.04, 0.38, 0.10), (0.875, 0, 0.26), trim, bevel=0.01)

    # 4 Wheels
    for wx in (0.50, -0.50):
        for wy in (0.37, -0.37):
            add_wheel(f"Wheel_{wx}_{wy}", wx, wy, 0.15, 0.15, 0.11, tire, rim)

    export_glb("car_sport.glb")


def build_compact_car():
    """2-cell cute rounded toy hatchback/sedan, oriented along +X (length ~1.72, width ~0.76)."""
    clear_scene()
    paint = make_material("CarPaint", (0.18, 0.55, 0.92), metallic=0.2, roughness=0.16, clearcoat=0.95)
    glass = make_material("CarGlass", (0.08, 0.13, 0.20), metallic=0.1, roughness=0.08, clearcoat=1.0)
    trim = make_material("CarTrim", (0.15, 0.16, 0.19), metallic=0.15, roughness=0.5)
    tire = make_material("CarTire", (0.07, 0.07, 0.08), metallic=0.0, roughness=0.85)
    rim = make_material("CarRim", (0.84, 0.86, 0.90), metallic=0.9, roughness=0.2)
    headlight = make_material("Headlight", (1.0, 0.97, 0.86), roughness=0.1, emission=(1.0, 0.96, 0.82), emission_strength=3.0)
    taillight = make_material("Taillight", (1.0, 0.15, 0.12), roughness=0.1, emission=(1.0, 0.15, 0.12), emission_strength=2.8)

    add_box("Chassis", (1.62, 0.74, 0.14), (0, 0, 0.17), trim, bevel=0.03)
    add_box("Body", (1.72, 0.76, 0.30), (0, 0, 0.36), paint, bevel=0.08)

    # Rounded cabin
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.08, 0, 0.62))
    cabin = bpy.context.active_object
    cabin.name = "Cabin"
    cabin.scale = (0.98, 0.66, 0.30)
    bpy.ops.object.transform_apply(scale=True)
    bm = bmesh.new()
    bm.from_mesh(cabin.data)
    for v in bm.verts:
        if v.co.z > 0.62:
            v.co.y *= 0.84
            if v.co.x > -0.08:
                v.co.x -= 0.14
            else:
                v.co.x += 0.08
    bm.to_mesh(cabin.data)
    bm.free()
    add_bevel(cabin, width=0.06, segments=3)
    smooth_shade(cabin)
    smart_uv(cabin)
    cabin.data.materials.append(glass)

    add_box("RoofCap", (0.72, 0.54, 0.05), (-0.11, 0, 0.765), paint, bevel=0.025)
    # Roof rails
    add_box("RailL", (0.58, 0.035, 0.035), (-0.11, 0.22, 0.80), trim, bevel=0.01)
    add_box("RailR", (0.58, 0.035, 0.035), (-0.11, -0.22, 0.80), trim, bevel=0.01)

    # Lights
    add_box("HeadlightL", (0.05, 0.15, 0.09), (0.85, 0.23, 0.38), headlight, bevel=0.015)
    add_box("HeadlightR", (0.05, 0.15, 0.09), (0.85, -0.23, 0.38), headlight, bevel=0.015)
    add_box("TaillightL", (0.05, 0.15, 0.10), (-0.85, 0.24, 0.39), taillight, bevel=0.015)
    add_box("TaillightR", (0.05, 0.15, 0.10), (-0.85, -0.24, 0.39), taillight, bevel=0.015)

    for wx in (0.48, -0.48):
        for wy in (0.36, -0.36):
            add_wheel(f"Wheel_{wx}_{wy}", wx, wy, 0.15, 0.15, 0.11, tire, rim)

    export_glb("car_compact.glb")


def build_truck():
    """3-cell stylized urban delivery van/truck, oriented along +X (length ~2.74, width ~0.80)."""
    clear_scene()
    paint = make_material("CarPaint", (0.94, 0.72, 0.14), metallic=0.18, roughness=0.22, clearcoat=0.8)
    cargo = make_material("CargoPaint", (0.92, 0.93, 0.95), metallic=0.08, roughness=0.28, clearcoat=0.5)
    glass = make_material("CarGlass", (0.08, 0.12, 0.18), metallic=0.1, roughness=0.08, clearcoat=1.0)
    trim = make_material("CarTrim", (0.14, 0.15, 0.18), metallic=0.2, roughness=0.5)
    tire = make_material("CarTire", (0.07, 0.07, 0.08), metallic=0.0, roughness=0.85)
    rim = make_material("CarRim", (0.82, 0.85, 0.88), metallic=0.9, roughness=0.22)
    headlight = make_material("Headlight", (1.0, 0.96, 0.84), roughness=0.1, emission=(1.0, 0.95, 0.8), emission_strength=3.0)
    taillight = make_material("Taillight", (1.0, 0.14, 0.12), roughness=0.1, emission=(1.0, 0.15, 0.12), emission_strength=2.8)

    # Long chassis
    add_box("Chassis", (2.64, 0.76, 0.16), (0, 0, 0.19), trim, bevel=0.03)
    # Cab at front (+X)
    add_box("CabBody", (0.76, 0.78, 0.66), (0.96, 0, 0.56), paint, bevel=0.07)
    add_box("Windshield", (0.10, 0.66, 0.28), (1.32, 0, 0.68), glass, bevel=0.02)
    add_box("SideWinL", (0.44, 0.06, 0.26), (0.98, 0.37, 0.68), glass, bevel=0.015)
    add_box("SideWinR", (0.44, 0.06, 0.26), (0.98, -0.37, 0.68), glass, bevel=0.015)

    # Cargo box at rear (-X)
    add_box("CargoBox", (1.84, 0.82, 0.78), (-0.42, 0, 0.66), cargo, bevel=0.06)
    # Accent stripe along cargo box
    add_box("CargoStripeL", (1.76, 0.03, 0.14), (-0.42, 0.405, 0.52), paint, bevel=0.01)
    add_box("CargoStripeR", (1.76, 0.03, 0.14), (-0.42, -0.405, 0.52), paint, bevel=0.01)

    # Lights
    add_box("HeadlightL", (0.05, 0.16, 0.09), (1.34, 0.24, 0.36), headlight, bevel=0.012)
    add_box("HeadlightR", (0.05, 0.16, 0.09), (1.34, -0.24, 0.36), headlight, bevel=0.012)
    add_box("TaillightL", (0.05, 0.16, 0.10), (-1.34, 0.26, 0.36), taillight, bevel=0.012)
    add_box("TaillightR", (0.05, 0.16, 0.10), (-1.34, -0.26, 0.36), taillight, bevel=0.012)

    # 6 wheels (front axle + dual rear axles)
    for wx in (0.92, -0.48, -0.94):
        for wy in (0.37, -0.37):
            add_wheel(f"Wheel_{wx}_{wy}", wx, wy, 0.16, 0.16, 0.12, tire, rim)

    export_glb("car_truck.glb")


def build_portal_ring():
    """Recessed sci-fi metallic floor portal ring (diameter ~0.92)."""
    clear_scene()
    metal = make_material("PortalMetal", (0.16, 0.19, 0.24), metallic=0.85, roughness=0.25)
    glow = make_material("PortalGlow", (0.0, 0.92, 1.0), metallic=0.1, roughness=0.15, emission=(0.0, 0.92, 1.0), emission_strength=4.0)
    core = make_material("PortalCore", (0.02, 0.06, 0.12), metallic=0.3, roughness=0.1, clearcoat=1.0)

    # Outer metallic bevel ring
    bpy.ops.mesh.primitive_torus_add(major_radius=0.43, minor_radius=0.055, major_segments=36, minor_segments=12, location=(0, 0, 0.025))
    outer = bpy.context.active_object
    outer.name = "OuterRing"
    outer.scale = (1.0, 1.0, 0.45)
    bpy.ops.object.transform_apply(scale=True)
    smooth_shade(outer)
    smart_uv(outer)
    outer.data.materials.append(metal)

    # Glowing inner neon ring
    bpy.ops.mesh.primitive_torus_add(major_radius=0.36, minor_radius=0.032, major_segments=36, minor_segments=10, location=(0, 0, 0.032))
    inner = bpy.context.active_object
    inner.name = "GlowRing"
    inner.scale = (1.0, 1.0, 0.55)
    bpy.ops.object.transform_apply(scale=True)
    smooth_shade(inner)
    smart_uv(inner)
    inner.data.materials.append(glow)

    # Inner dark mirror disc
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.34, depth=0.015, location=(0, 0, 0.012))
    disc = bpy.context.active_object
    disc.name = "PortalDisc"
    smooth_shade(disc)
    smart_uv(disc)
    disc.data.materials.append(core)

    # 4 radial metallic clamps around ring
    for i in range(4):
        ang = i * math.pi / 2 + math.pi / 4
        cx, cy = math.cos(ang) * 0.43, math.sin(ang) * 0.43
        clamp = add_box(f"Clamp_{i}", (0.10, 0.08, 0.055), (cx, cy, 0.032), metal, bevel=0.012)
        clamp.rotation_euler = (0, 0, ang)

    export_glb("portal_ring.glb")


def build_exit_gate():
    """Garage exit archway with glowing green EXIT beacon and pivoting barrier arm."""
    clear_scene()
    steel = make_material("GateSteel", (0.20, 0.23, 0.28), metallic=0.8, roughness=0.3)
    yellow = make_material("GateYellow", (0.95, 0.72, 0.12), metallic=0.1, roughness=0.35)
    green_glow = make_material("ExitGlow", (0.15, 1.0, 0.52), roughness=0.15, emission=(0.15, 1.0, 0.52), emission_strength=3.8)
    arm_red = make_material("ArmRed", (0.95, 0.2, 0.2), roughness=0.3)
    arm_white = make_material("ArmWhite", (0.95, 0.96, 0.98), roughness=0.3)

    # Left & Right pillars (straddling 1-cell lane along Y = +-0.58)
    add_box("PillarL", (0.18, 0.18, 1.15), (0, 0.58, 0.575), steel, bevel=0.025)
    add_box("PillarR", (0.18, 0.18, 1.15), (0, -0.58, 0.575), steel, bevel=0.025)
    # Yellow base bumpers
    add_box("BaseL", (0.24, 0.24, 0.24), (0, 0.58, 0.12), yellow, bevel=0.03)
    add_box("BaseR", (0.24, 0.24, 0.24), (0, -0.58, 0.12), yellow, bevel=0.03)
    # Overhead gantry beam
    add_box("Gantry", (0.22, 1.42, 0.22), (0, 0, 1.18), steel, bevel=0.03)
    # Glowing green EXIT strip on both sides of gantry
    add_box("ExitStripFront", (0.04, 0.88, 0.09), (-0.11, 0, 1.18), green_glow, bevel=0.012)
    add_box("ExitStripBack", (0.04, 0.88, 0.09), (0.11, 0, 1.18), green_glow, bevel=0.012)

    # Barrier arm segments (joined into one mesh with pivot at (0, 0.50, 0.42))
    # We keep the arm as a named object "BarrierArm" so Three.js can animate its rotation!
    segs = []
    for i in range(5):
        mat = arm_red if i % 2 == 0 else arm_white
        seg = add_box(f"ArmSeg_{i}", (0.06, 0.20, 0.06), (0, 0.40 - i * 0.20, 0.42), mat, bevel=0.01)
        segs.append(seg)
    bpy.ops.object.select_all(action="DESELECT")
    for s in segs:
        s.select_set(True)
    bpy.context.view_layer.objects.active = segs[0]
    bpy.ops.object.join()
    arm = bpy.context.active_object
    arm.name = "BarrierArm"
    # Move origin to hinge (0, 0.50, 0.42)
    bpy.context.scene.cursor.location = (0, 0.50, 0.42)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")

    export_glb("exit_gate.glb")


if __name__ == "__main__":
    build_sport_car()
    build_compact_car()
    build_truck()
    build_portal_ring()
    build_exit_gate()
    print("All models built successfully.")
