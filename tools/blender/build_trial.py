"""Reproducible Blender -> GLB calibration fixtures; no approved art is replaced.

Run with Blender's bundled Python, not the host Python interpreter.
All dimensions beyond the 4 m cell and 1.75 m human are test proposals.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
STATUS = "ENGINEERING FIXTURE; UNAPPROVED ART; NOT GAME CANON"


def material(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = 1
    mat.use_backface_culling = True
    return mat


def collection(name):
    result = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(result)
    return result


def put(obj, group, parent, mat=None):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    group.objects.link(obj)
    if parent:
        obj.parent = parent
    if mat:
        obj.data.materials.append(mat)
    return obj


def empty(name, group, parent=None, location=(0, 0, 0)):
    anchor = name == "ground_origin"
    if anchor:
        name = parent.name + "_ground_origin"
    obj = bpy.data.objects.new(name, None)
    group.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.empty_display_size = 0.18
    if anchor:
        obj["pv_anchor"] = "ground"
    return obj


def box(name, center, dimensions, mat, group, parent):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return put(obj, group, parent, mat)


def make_assets():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0
    stone = material("trial_stone", (0.28, 0.32, 0.30))
    plaster = material("trial_plaster", (0.79, 0.72, 0.55))
    timber = material("trial_timber", (0.20, 0.12, 0.08))
    boards = material("trial_boards", (0.43, 0.28, 0.14))
    roof_mat = material("trial_roof", (0.42, 0.19, 0.12))
    leaf = [material("trial_leaf_%d" % i, c) for i, c in enumerate(
        [(0.17, 0.31, 0.19), (0.22, 0.38, 0.22), (0.29, 0.43, 0.24)])]

    group = collection("PV_BUILDING")
    root = empty("BuildingTrial", group)
    root["pv_asset_id"] = "test.blender.building"
    root["pv_status"] = STATUS
    root["pv_revision"] = "0.1"
    root["pv_footprint_m"] = [4.0, 4.0]
    box("module_foundation", (2, 2, .13), (4, 4, .26), stone, group, root)
    box("module_floor", (2, 2, .30), (3.84, 3.84, .08), boards, group, root)
    for axis in ["north", "east", "west"]:
        center = {"north": (2, 3.92, 1.43), "east": (3.92, 2, 1.43), "west": (.08, 2, 1.43)}[axis]
        dims = (4, .16, 2.18) if axis == "north" else (.16, 3.84, 2.18)
        box("module_wall_" + axis, center, dims, plaster, group, root)
    for x in [.70, 3.30]:
        box("module_front_wall", (x, .08, 1.43), (1.40, .16, 2.18), plaster, group, root)
    box("module_door_header", (2, .08, 2.27), (1.20, .16, .50), plaster, group, root)
    box("module_closed_door", (2, .07, 1.18), (1.20, .19, 1.68), boards, group, root)
    for x in [.08, 1.36, 2.64, 3.92]:
        box("front_post", (x, -.005, 1.43), (.15, .20, 2.20), timber, group, root)
    for x in [.08, 3.92]:
        for y in [1.95, 3.92]:
            box("side_post", (x, y, 1.43), (.20, .15, 2.20), timber, group, root)
    for y in [.03, 3.97]:
        box("lintel", (2, y, 2.48), (4.10, .20, .16), timber, group, root)
    for x in [.03, 3.97]:
        box("side_lintel", (x, 2, 2.48), (.20, 4.10, .16), timber, group, root)

    mesh = bpy.data.meshes.new("roof_mesh")
    # Ridge runs north/south; triangles and planar roof panels are real geometry.
    verts = [(-.24, -.24, 2.56), (4.24, -.24, 2.56), (2, -.24, 3.86),
             (-.24, 4.24, 2.56), (4.24, 4.24, 2.56), (2, 4.24, 3.86)]
    mesh.from_pydata(verts, [], [(0, 2, 1), (3, 4, 5), (0, 3, 5, 2), (2, 5, 4, 1), (0, 1, 4, 3)])
    mesh.update()
    roof = bpy.data.objects.new("module_roof", mesh)
    group.objects.link(roof)
    roof.parent = root
    roof.data.materials.append(roof_mat)
    for name, point in [("ground_origin", (0, 0, 0)), ("edge_south", (2, 0, 0)),
                        ("edge_north", (2, 4, 0)), ("edge_east", (4, 2, 0)),
                        ("edge_west", (0, 2, 0)), ("roof_socket", (2, 2, 3.86))]:
        empty(name, group, root, point)

    group = collection("PV_TREE")
    root = empty("TreeTrial", group)
    root["pv_asset_id"] = "test.blender.tree"
    root["pv_status"] = STATUS
    root["pv_revision"] = "0.1"
    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=.17, depth=2.1, location=(0, 0, 1.05))
    trunk = bpy.context.object
    trunk.name = "trunk"
    put(trunk, group, root, timber)
    for index, (z, radius, depth) in enumerate([(2.05, 1.50, 1.65), (2.90, 1.20, 1.50), (3.66, .85, 1.40)]):
        bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=radius, radius2=.03, depth=depth,
                                        location=(0, 0, z), rotation=(0, 0, index * .32))
        canopy = bpy.context.object
        canopy.name = "canopy_%d" % index
        put(canopy, group, root, leaf[index])
    empty("ground_origin", group, root)
    empty("canopy_socket", group, root, (0, 0, 3.66))

    # Master-scene calibration references stay out of exported asset collections.
    refs = collection("CALIBRATION_ONLY")
    ref = box("4_m_cell_reference", (2, 2, -.05), (4, 4, .10), stone, refs, None)
    ref.hide_render = True
    ref = box("1_75_m_human_reference", (5, 0, .875), (.4, .3, 1.75), plaster, refs, None)
    ref.hide_render = True
    bpy.context.scene["pv_status"] = STATUS
    bpy.context.scene["pv_units"] = "1 Blender unit = 1 meter; glTF Y-up export"
    bpy.context.scene["pv_source_sections"] = "PV-SPR-2026-10-31-02; PV-TERR-2026; Atlas 2,11,12"


def bounds(objects):
    points = [o.matrix_world @ Vector(p) for o in objects if o.type == "MESH" for p in o.bound_box]
    return {"min": [round(min(p[i] for p in points), 6) for i in range(3)],
            "max": [round(max(p[i] for p in points), 6) for i in range(3)]}


def glb_json(path):
    raw = path.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", raw)
    if magic != b"glTF" or version != 2 or length != len(raw):
        raise ValueError("Invalid GLB header")
    chunk_length, chunk_type = struct.unpack_from("<II", raw, 12)
    if chunk_type != 0x4E4F534A:
        raise ValueError("Missing JSON chunk")
    return json.loads(raw[20:20 + chunk_length])


def export_assets(output):
    output.mkdir(parents=True, exist_ok=True)
    bpy.context.view_layer.update()
    entries = []
    for group_name, stem, root_name in [("PV_BUILDING", "building", "BuildingTrial"), ("PV_TREE", "tree", "TreeTrial")]:
        group = bpy.data.collections[group_name]
        bpy.ops.object.select_all(action="DESELECT")
        for obj in group.objects:
            obj.select_set(True)
            if any(abs(float(s) - 1) > 1e-6 for s in obj.scale):
                raise ValueError("Unapplied scale on " + obj.name)
        bpy.context.view_layer.objects.active = bpy.data.objects[root_name]
        target = output / (stem + ".glb")
        bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", use_selection=True,
                                  export_yup=True, export_extras=True, export_cameras=False,
                                  export_lights=False, export_animations=False, export_apply=True,
                                  export_draco_mesh_compression_enable=False)
        data = glb_json(target)
        anchors = [n for n in data.get("nodes", []) if n.get("extras", {}).get("pv_anchor") == "ground"]
        if len(anchors) != 1:
            raise ValueError("Missing ground anchor")
        entries.append({"id": "test.blender." + stem, "revision": "0.1", "status": STATUS,
                        "path": stem + ".glb", "bytes": target.stat().st_size,
                        "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
                        "blender_bounds_z_up_m": bounds(group.objects), "ground_origin_m": [0, 0, 0],
                        "ground_anchor_node": anchors[0]["name"],
                        "source_collection": group_name, "nodes": len(data.get("nodes", [])),
                        "mesh_count": len(data.get("meshes", [])), "units": "meters"})
    manifest = {"schema": 1, "blender_version": bpy.app.version_string, "status": STATUS,
                "axis_mapping": "Blender (x,y,z) -> Godot (x,z,-y)", "assets": entries}
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("PV_ASSET_EXPORT " + json.dumps(manifest))


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=REPO / "godot/assets/trial")
    parser.add_argument("--reexport", action="store_true")
    options = parser.parse_args(args)
    if not options.reexport:
        make_assets()
        source = REPO / "assets_source/blender/pv_trial.blend"
        source.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)
    export_assets(options.output)
