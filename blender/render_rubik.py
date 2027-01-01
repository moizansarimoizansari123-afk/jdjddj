import json
import math
import os
import sys
import time
import bpy
import bmesh
from mathutils import Vector

def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    out = {}
    i = 0
    while i < len(argv):
        if argv[i].startswith("--"):
            k = argv[i][2:]
            if i + 1 < len(argv) and not argv[i + 1].startswith("--"):
                out[k] = argv[i + 1]
                i += 2
            else:
                out[k] = "true"
                i += 1
        else:
            i += 1
    return out

def hex_to_linear_rgba(hx):
    hx = hx.lstrip("#")
    r = int(hx[0:2], 16) / 255.0
    g = int(hx[2:4], 16) / 255.0
    b = int(hx[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)

def set_bsdf_input(bsdf, names, value):
    for n in names:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def load_image_safe(path):
    if not path:
        return None
    candidates = [path]
    if not os.path.isabs(path):
        candidates.append(os.path.join(os.getcwd(), path))
    for p in candidates:
        if os.path.exists(p):
            try:
                return bpy.data.images.load(p, check_existing=True)
            except Exception:
                return None
    return None

def make_abs_black_material():
    mat = bpy.data.materials.new("ABS_Black_Plastic")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], (0.018, 0.020, 0.024, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.24)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.65)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.45)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.14)
    return mat

def make_sticker_material(hex_color, cache):
    if hex_color in cache:
        return cache[hex_color]
    mat = bpy.data.materials.new(f"Sticker_{hex_color.lstrip('#')}")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, ["Base Color"], hex_to_linear_rgba(hex_color))
    set_bsdf_input(bsdf, ["Roughness"], 0.16)
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.72)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 1.0)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.055)
    cache[hex_color] = mat
    return mat

def make_table_material(theme, marble_path, wood_path):
    mat = bpy.data.materials.new("Table_Surface")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_path = wood_path if theme == "warm-oak" else marble_path
    img = load_image_safe(tex_path)
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (1.6, 1.6, 1.0)
        coord = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        set_bsdf_input(bsdf, ["Base Color"], (0.025, 0.027, 0.032, 1.0) if theme != "warm-oak" else (0.18, 0.11, 0.06, 1.0))

    if theme == "warm-oak":
        set_bsdf_input(bsdf, ["Roughness"], 0.34)
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.28)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.22)
    else:
        # Glossy veined black marble with subtle real cube reflections!
        set_bsdf_input(bsdf, ["Roughness"], 0.15)
        set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.8)
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.72)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.08)
    return mat

def make_frame_material(theme, marble_path, oak_path):
    mat = bpy.data.materials.new("Frame_Border")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_path = oak_path if theme == "warm-oak" else marble_path
    img = load_image_safe(tex_path)
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.projection = 'BOX'
        tex.projection_blend = 0.25
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (0.35, 0.35, 0.35)
        coord = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        set_bsdf_input(bsdf, ["Base Color"], (0.04, 0.04, 0.05, 1.0))
    set_bsdf_input(bsdf, ["Roughness"], 0.22)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], 0.65)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.10)
    return mat

def make_inner_board_material(kraft_path, theme):
    mat = bpy.data.materials.new("Frame_Backplate")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    img = load_image_safe(kraft_path if theme == "warm-oak" else None)
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.projection = 'BOX'
        tex.projection_blend = 0.2
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (0.18, 0.18, 0.18)
        coord = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        # Subtle dark textured slate inside shadowbox frame
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 35.0
        noise.inputs["Detail"].default_value = 6.0
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (0.015, 0.016, 0.02, 1.0)
        ramp.color_ramp.elements[1].color = (0.036, 0.038, 0.045, 1.0)
        nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    set_bsdf_input(bsdf, ["Roughness"], 0.58)
    return mat

def create_rounded_box_mesh(name, sx, sy, sz, bevel_width, segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=bevel_width,
        segments=segments,
        profile=0.65,
        affect='EDGES',
        clamp_overlap=True,
    )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    return mesh

def build_shared_cube_with_stickers(cube_dim, cube_size, cube_height, abs_mat, side_palette):
    """Build ONE high-detail rounded Rubik cube mesh with raised beveled glossy top stickers."""
    # Body housing
    body_mesh = create_rounded_box_mesh("RubikBodyMesh", cube_size, cube_size, cube_height, cube_size * 0.065, segments=3)
    body_mesh.materials.append(abs_mat)

    # Sticker tile prototype mesh (slightly raised rounded cap for crisp specular highlights)
    cell_pitch = (cube_size * 0.90) / cube_dim
    sticker_w = cell_pitch * 0.855
    sticker_h = max(0.018, cube_size * 0.035)
    sticker_mesh = create_rounded_box_mesh(
        "RubikStickerMesh",
        sticker_w,
        sticker_w,
        sticker_h,
        sticker_w * 0.14,
        segments=2,
    )
    sticker_mesh.materials.append(None)

    # Side subtle decorative sticker mesh (so low-angle 3D sweeps show authentic side tiles!)
    side_sticker_mesh = create_rounded_box_mesh(
        "RubikSideStickerMesh",
        sticker_w,
        sticker_h * 0.85,
        min(cube_height * 0.62, sticker_w),
        sticker_w * 0.12,
        segments=1,
    )
    side_sticker_mesh.materials.append(None)
    return body_mesh, sticker_mesh, side_sticker_mesh, cell_pitch, sticker_h

def setup_world_and_lighting(lighting_id):
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        if lighting_id == "soft-daylight":
            bg.inputs[0].default_value = (0.045, 0.052, 0.068, 1.0)
            bg.inputs[1].default_value = 0.65
        else:
            bg.inputs[0].default_value = (0.025, 0.026, 0.034, 1.0)
            bg.inputs[1].default_value = 0.45

    def add_area_light(name, loc, target, energy, size, color):
        ld = bpy.data.lights.new(name=name, type='AREA')
        ld.energy = energy
        ld.shape = 'RECTANGLE'
        ld.size = size[0]
        ld.size_y = size[1]
        ld.color = color
        obj = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(obj)
        obj.location = loc
        direction = Vector(target) - obj.location
        obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        return obj

    if lighting_id == "golden-hour":
        key_c, fill_c, rim_c = (1.0, 0.88, 0.72), (0.68, 0.78, 1.0), (1.0, 0.92, 0.80)
    elif lighting_id == "soft-daylight":
        key_c, fill_c, rim_c = (0.96, 0.98, 1.0), (0.82, 0.89, 1.0), (1.0, 1.0, 1.0)
    else:
        key_c, fill_c, rim_c = (1.0, 0.94, 0.86), (0.72, 0.83, 1.0), (0.95, 0.97, 1.0)

    # Warm softbox key light (catches sticker clearcoat bevels!)
    add_area_light("KeyLight", (-8.5, -6.5, 13.5), (0, 0, 0.3), 1350, (10.0, 10.0), key_c)
    # Cool studio fill light (keeps shadow side rich & dimensional)
    add_area_light("FillLight", (9.5, 4.0, 10.5), (0, 0, 0.3), 680, (12.0, 8.0), fill_c)
    # Crisp overhead rim strip (Pixar glossy edge glow on dark marble & ABS housing!)
    add_area_light("RimLight", (0.0, 9.5, 9.0), (0, 0, 0.2), 920, (14.0, 3.5), rim_c)

def build_environment(scene_data, board_w, board_h, frame_thick, frame_h):
    table_mat = make_table_material(
        scene_data["theme"],
        scene_data.get("marbleBgPath"),
        scene_data.get("woodBgPath"),
    )
    frame_mat = make_frame_material(
        scene_data["theme"],
        scene_data.get("marbleBgPath"),
        scene_data.get("oakRailPath"),
    )
    back_mat = make_inner_board_material(scene_data.get("kraftBoardPath"), scene_data["theme"])

    # Large glossy marble/oak studio table
    bpy.ops.mesh.primitive_plane_add(size=60.0, location=(0.0, 0.0, 0.0))
    table = bpy.context.active_object
    table.name = "StudioTable"
    table.data.materials.append(table_mat)

    # Inner recessed backplate inside frame
    bp_mesh = create_rounded_box_mesh("BackplateMesh", board_w + 0.08, board_h + 0.08, 0.05, 0.01, segments=1)
    bp = bpy.data.objects.new("Backplate", bp_mesh)
    bp.location = (0.0, 0.0, 0.025)
    bp.data.materials.append(back_mat)
    bpy.context.collection.objects.link(bp)

    # 4 beveled shadowbox frame rails
    rails = [
        ("RailTop", (0.0, board_h / 2 + frame_thick / 2, frame_h / 2), (board_w + frame_thick * 2, frame_thick, frame_h)),
        ("RailBot", (0.0, -(board_h / 2 + frame_thick / 2), frame_h / 2), (board_w + frame_thick * 2, frame_thick, frame_h)),
        ("RailLeft", (-(board_w / 2 + frame_thick / 2), 0.0, frame_h / 2), (frame_thick, board_h, frame_h)),
        ("RailRight", (board_w / 2 + frame_thick / 2, 0.0, frame_h / 2), (frame_thick, board_h, frame_h)),
    ]
    for rname, loc, dims in rails:
        rm = create_rounded_box_mesh(f"{rname}Mesh", dims[0], dims[1], dims[2], 0.045, segments=2)
        ro = bpy.data.objects.new(rname, rm)
        ro.location = loc
        ro.data.materials.append(frame_mat)
        bpy.context.collection.objects.link(ro)

    # Subtle gold/champagne metallic inner accent trim for ultra-premium studio look
    gold_mat = bpy.data.materials.new("InnerTrim")
    gold_mat.use_nodes = True
    gbsdf = gold_mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(gbsdf, ["Base Color"], (0.78, 0.62, 0.34, 1.0))
    set_bsdf_input(gbsdf, ["Metallic"], 0.92)
    set_bsdf_input(gbsdf, ["Roughness"], 0.22)

    trim_w = 0.045
    trims = [
        ("TrimT", (0.0, board_h / 2 + trim_w / 2, frame_h * 0.88), (board_w + trim_w * 2, trim_w, 0.03)),
        ("TrimB", (0.0, -(board_h / 2 + trim_w / 2), frame_h * 0.88), (board_w + trim_w * 2, trim_w, 0.03)),
        ("TrimL", (-(board_w / 2 + trim_w / 2), 0.0, frame_h * 0.88), (trim_w, board_h, 0.03)),
        ("TrimR", (board_w / 2 + trim_w / 2, 0.0, frame_h * 0.88), (trim_w, board_h, 0.03)),
    ]
    for tname, loc, dims in trims:
        tm = create_rounded_box_mesh(f"{tname}Mesh", dims[0], dims[1], dims[2], 0.008, segments=1)
        to = bpy.data.objects.new(tname, tm)
        to.location = loc
        to.data.materials.append(gold_mat)
        bpy.context.collection.objects.link(to)

def create_camera_with_target(name, loc, target, lens=42.0):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam_data.sensor_width = 36.0
    cam_obj = bpy.data.objects.new(name, cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = loc

    tgt = bpy.data.objects.new(f"{name}_Target", None)
    bpy.context.collection.objects.link(tgt)
    tgt.location = target

    con = cam_obj.constraints.new(type='TRACK_TO')
    con.target = tgt
    con.track_axis = 'TRACK_NEGATIVE_Z'
    con.up_axis = 'UP_Y'

    bpy.context.scene.camera = cam_obj
    return cam_obj, tgt

def configure_cycles(scene, width, height, fps, samples):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.045
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 0
    scene.cycles.transparent_max_bounces = 2
    scene.cycles.sample_clamp_indirect = 6.0

    # Enable OpenImageDenoise when compiled in Blender build
    try:
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        scene.cycles.use_denoising = False

    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.render.image_settings.color_mode = 'RGB'

    # Crisp cinematic color management
    try:
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
        try:
            scene.view_settings.look = 'Medium High Contrast'
        except Exception:
            pass
    scene.view_settings.exposure = 0.15

def animate_cube(parent_obj, target_pos, start_f, land_f, sx, sy, srot, cube_height, is_still):
    if is_still:
        parent_obj.location = target_pos
        parent_obj.rotation_euler = (0.0, 0.0, 0.0)
        parent_obj.scale = (1.0, 1.0, 1.0)
        return

    tx, ty, tz = target_pos
    # 1) Scattered on glossy marble table during hook
    parent_obj.location = (sx, sy, tz)
    parent_obj.rotation_euler = (0.0, 0.0, srot)
    parent_obj.scale = (1.0, 1.0, 1.0)
    parent_obj.keyframe_insert("location", frame=1)
    parent_obj.keyframe_insert("rotation_euler", frame=1)
    parent_obj.keyframe_insert("scale", frame=1)

    if start_f > 2:
        parent_obj.location = (sx, sy, tz)
        parent_obj.rotation_euler = (0.0, 0.0, srot)
        parent_obj.keyframe_insert("location", frame=max(2, start_f))
        parent_obj.keyframe_insert("rotation_euler", frame=max(2, start_f))
        parent_obj.keyframe_insert("scale", frame=max(2, start_f))

    # 2) Dramatic parabolic hop + slight dynamic tilt into frame!
    mid_f = max(start_f + 1, int((start_f + land_f) * 0.52))
    hop_z = tz + cube_height * 3.1
    parent_obj.location = ((sx + tx) * 0.5, (sy + ty) * 0.5, hop_z)
    parent_obj.rotation_euler = (0.20, -0.14 if sx < tx else 0.14, srot * 0.25)
    parent_obj.scale = (1.03, 1.03, 1.03)
    parent_obj.keyframe_insert("location", frame=mid_f)
    parent_obj.keyframe_insert("rotation_euler", frame=mid_f)
    parent_obj.keyframe_insert("scale", frame=mid_f)

    # 3) Crisp magnetic land + subtle elastic bounce!
    parent_obj.location = (tx, ty, tz)
    parent_obj.rotation_euler = (0.0, 0.0, 0.0)
    parent_obj.scale = (1.05, 1.05, 0.90)
    parent_obj.keyframe_insert("location", frame=land_f)
    parent_obj.keyframe_insert("rotation_euler", frame=land_f)
    parent_obj.keyframe_insert("scale", frame=land_f)

    parent_obj.scale = (0.985, 0.985, 1.03)
    parent_obj.keyframe_insert("scale", frame=land_f + 3)

    parent_obj.scale = (1.0, 1.0, 1.0)
    parent_obj.keyframe_insert("scale", frame=land_f + 6)

def build_scene(scene_data, is_still):
    clear_scene()
    scene = bpy.context.scene
    cols = int(scene_data["cols"])
    rows = int(scene_data["rows"])
    cube_dim = int(scene_data["cubeDim"])
    fps = int(scene_data["fps"])
    width = int(scene_data["width"])
    height = int(scene_data["height"])
    samples = int(scene_data["samples"])

    # Physical layout metrics (in Blender units)
    cube_size = 0.86
    cube_gap = 0.055
    cube_height = 0.44
    pitch = cube_size + cube_gap
    board_w = cols * pitch + cube_gap
    board_h = rows * pitch + cube_gap
    frame_thick = 0.62
    frame_h = 0.56

    configure_cycles(scene, width, height, fps, samples)
    setup_world_and_lighting(scene_data.get("lighting", "warm-studio"))
    build_environment(scene_data, board_w, board_h, frame_thick, frame_h)

    abs_mat = make_abs_black_material()
    sticker_cache = {}
    side_palette_hex = ["#CC1E26", "#0047AB", "#FFD400", "#009E4F", "#F86609", "#F3F2EE"]
    body_mesh, sticker_mesh, side_sticker_mesh, cell_pitch, sticker_h = build_shared_cube_with_stickers(
        cube_dim, cube_size, cube_height, abs_mat, side_palette_hex
    )

    sticker_start_xy = -((cube_dim - 1) * cell_pitch) / 2.0
    z_top_sticker = cube_height / 2.0 + sticker_h * 0.42
    z_cube_rest = cube_height / 2.0 + 0.05

    # Build all cubes with linked meshes (fast build & low RAM!)
    cubes_col = bpy.data.collections.new("RubikCubes")
    scene.collection.children.link(cubes_col)

    for idx, cinfo in enumerate(scene_data["cubes"]):
        r = int(cinfo["r"])
        c = int(cinfo["c"])
        tx = (c - (cols - 1) / 2.0) * pitch
        ty = ((rows - 1) / 2.0 - r) * pitch

        parent = bpy.data.objects.new(f"Cube_{r}_{c}", body_mesh)
        cubes_col.objects.link(parent)

        # Top face stickers (exact quantized portrait color!)
        stickers = cinfo["stickers"]
        for sy in range(cube_dim):
            for sx in range(cube_dim):
                hx = stickers[sy * cube_dim + sx]
                s_mat = make_sticker_material(hx, sticker_cache)
                so = bpy.data.objects.new(f"S_{r}_{c}_{sy}_{sx}", sticker_mesh)
                so.material_slots[0].link = 'OBJECT'
                so.material_slots[0].material = s_mat
                so.parent = parent
                so.location = (
                    sticker_start_xy + sx * cell_pitch,
                    -(sticker_start_xy + sy * cell_pitch),
                    z_top_sticker,
                )
                cubes_col.objects.link(so)

        # Add subtle glossy side edge tiles on bottom face visible during hero sweeps
        side_color_hx = side_palette_hex[idx % len(side_palette_hex)]
        if c % 2 == 0 or is_still:
            sm = make_sticker_material(side_color_hx, sticker_cache)
            front_tile = bpy.data.objects.new(f"SF_{r}_{c}", side_sticker_mesh)
            front_tile.material_slots[0].link = 'OBJECT'
            front_tile.material_slots[0].material = sm
            front_tile.parent = parent
            front_tile.location = (0.0, -(cube_size / 2.0 + 0.008), 0.0)
            cubes_col.objects.link(front_tile)

        start_f = max(1, int(round(float(cinfo["startSec"]) * fps)))
        land_f = max(start_f + 4, int(round(float(cinfo["landSec"]) * fps)))
        animate_cube(
            parent,
            (tx, ty, z_cube_rest),
            start_f,
            land_f,
            float(cinfo["scatterX"]),
            float(cinfo["scatterY"]),
            float(cinfo["scatterRotZ"]),
            cube_height,
            is_still,
        )

    # Cinematic 9:16 Vertical Shorts Camera Rig
    # Compute exact distance so the full mosaic + frame fits comfortably between top CLOSE YOUR and bottom EYES 90%
    max_span = max(board_w + frame_thick * 2, board_h + frame_thick * 2)
    hero_z = max_span * 1.62 + 3.2
    hero_cam_loc = (0.0, -0.8, hero_z)

    if is_still:
        # Dramatic hero 3/4 still so reflections, bevels & 3D depth pop immediately!
        create_camera_with_target("MainCam", (0.0, -hero_z * 0.42, hero_z * 0.96), (0.0, 0.0, 0.25), lens=38.0)
        return scene

    cam, tgt = create_camera_with_target("MainCam", (0.0, -hero_z * 0.65, hero_z * 0.58), (0.0, -2.5, 0.3), lens=36.0)
    intro_f = max(2, int(round(float(scene_data["introEndSec"]) * fps)))
    solve_end_f = max(intro_f + 10, int(round(float(scene_data["solveEndSec"]) * fps)))
    outro_start_f = max(solve_end_f + 8, int(round(float(scene_data["outroStartSec"]) * fps)))
    total_f = int(scene_data["totalFrames"])

    # Hook sweep: glossy low-angle glide over scattered cubes on black marble
    cam.location = (-3.6, -hero_z * 0.62, hero_z * 0.44)
    tgt.location = (0.0, -4.0, 0.3)
    cam.keyframe_insert("location", frame=1)
    tgt.keyframe_insert("location", frame=1)

    # Rise to engaging 3/4 tracking view during solve
    cam.location = (2.8, -hero_z * 0.44, hero_z * 0.78)
    tgt.location = (0.0, -1.0, 0.3)
    cam.keyframe_insert("location", frame=intro_f)
    tgt.keyframe_insert("location", frame=intro_f)

    # Mid-solve gentle sweep to the other side (shows off sticker clearcoat reflections!)
    mid_solve_f = int((intro_f + solve_end_f) * 0.5)
    cam.location = (-2.4, -hero_z * 0.38, hero_z * 0.80)
    tgt.location = (0.0, 0.0, 0.3)
    cam.keyframe_insert("location", frame=mid_solve_f)
    tgt.keyframe_insert("location", frame=mid_solve_f)

    # Near finish: slight close-in anticipation
    cam.location = (1.5, -hero_z * 0.30, hero_z * 0.78)
    tgt.location = (0.0, 0.2, 0.3)
    cam.keyframe_insert("location", frame=solve_end_f)
    tgt.keyframe_insert("location", frame=solve_end_f)

    # Dramatic pullback to clean straight overhead Hero Reveal (perfect for CLOSE YOUR / EYES 90%!)
    cam.location = hero_cam_loc
    tgt.location = (0.0, 0.0, 0.2)
    cam.keyframe_insert("location", frame=outro_start_f)
    tgt.keyframe_insert("location", frame=outro_start_f)

    # Hold steady for full 10-second outro!
    cam.location = hero_cam_loc
    tgt.location = (0.0, 0.0, 0.2)
    cam.keyframe_insert("location", frame=total_f)
    tgt.keyframe_insert("location", frame=total_f)

    # Ensure smooth bezier easing
    for obj in (cam, tgt):
        if obj.animation_data and obj.animation_data.action:
            for fc in obj.animation_data.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = 'BEZIER'

    return scene

def main():
    args = parse_args()
    scene_path = args.get("scene")
    mode = args.get("mode", "still")
    out_path = os.path.abspath(args.get("out", "blender_out/render.png"))

    if not scene_path or not os.path.exists(scene_path):
        raise RuntimeError(f"Missing scene JSON: {scene_path}")

    with open(scene_path, "r", encoding="utf-8") as f:
        scene_data = json.load(f)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    is_still = (mode == "still")
    scene = build_scene(scene_data, is_still)

    if is_still:
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = out_path
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t0
        print(f"[BlenderRender] STILL DONE in {dt:.1f}s -> {out_path}", flush=True)
        return

    total_frames = int(scene_data["totalFrames"])
    start_f = max(1, int(args.get("start", 1)))
    end_f = min(total_frames, int(args.get("end", total_frames)))
    part_idx = int(args.get("part", 0))
    total_parts = int(args.get("total-parts", 1))
    shard_total = max(1, end_f - start_f + 1)

    scene.frame_start = start_f
    scene.frame_end = end_f
    scene.render.image_settings.file_format = 'PNG'

    frames_dir = os.path.join(os.path.dirname(out_path), f"frames_part_{part_idx:02d}")
    os.makedirs(frames_dir, exist_ok=True)

    t0 = time.time()
    print(
        "__CLOUD_PROGRESS__" + json.dumps({
            "part": part_idx,
            "totalParts": total_parts,
            "framesDone": 0,
            "framesTotal": shard_total,
            "fps": 0,
            "etaSec": 0,
        }),
        flush=True,
    )

    last_log = 0.0
    for fnum in range(start_f, end_f + 1):
        scene.frame_set(fnum)
        scene.render.filepath = os.path.join(frames_dir, f"f_{fnum:05d}.png")
        bpy.ops.render.render(write_still=True)

        done = fnum - start_f + 1
        now = time.time()
        if (now - last_log) >= 10.0 or done == shard_total or done == 1:
            last_log = now
            el = max(0.5, now - t0)
            fps_val = done / el
            rem = max(0, shard_total - done)
            eta = int(rem / fps_val) if fps_val > 0.01 else 0
            print(
                "__CLOUD_PROGRESS__" + json.dumps({
                    "part": part_idx,
                    "totalParts": total_parts,
                    "framesDone": done,
                    "framesTotal": shard_total,
                    "fps": round(fps_val, 2),
                    "etaSec": eta,
                }),
                flush=True,
            )
            print(
                f"[BlenderRender] Shard {part_idx+1}/{total_parts} | Frames {done}/{shard_total} ({rem} left) | {fps_val:.2f} fps | ETA {eta}s",
                flush=True,
            )

    print(f"[BlenderRender] SHARD {part_idx+1}/{total_parts} PNGs DONE in {time.time()-t0:.1f}s -> {frames_dir}", flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"[CloudRender] FAILED: {e}", file=sys.stderr, flush=True)
        sys.exit(1)
