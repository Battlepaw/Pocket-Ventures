extends SceneTree
const Geometry = preload("res://scripts/terrain_geometry.gd")
var checks: int = 0
var failures: Array = []

func _initialize() -> void:
	call_deferred("_run")

func check(condition: bool, description: String) -> void:
	checks += 1
	if not condition:
		failures.append(description)

func mesh_points(node: Node) -> Array[Vector3]:
	var result: Array[Vector3] = []
	if node is MeshInstance3D and node.mesh != null:
		var bounds: AABB = node.get_aabb()
		for i in range(8):
			result.append(node.global_transform * bounds.get_endpoint(i))
	for child in node.get_children():
		result.append_array(mesh_points(child))
	return result

func _run() -> void:
	var manifest: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/trial/manifest.json"))
	for asset in manifest.assets:
		var packed: PackedScene = load("res://assets/trial/" + str(asset.path))
		check(packed != null, "GLB imports: " + str(asset.id))
		if packed == null:
			continue
		var instance: Node3D = packed.instantiate()
		root.add_child(instance)
		var anchor: Node3D = instance.find_child(asset.ground_anchor_node, true, false)
		check(anchor != null and anchor.global_position.length() < .0001, "Ground anchor survives GLB import at origin")
		var points: Array[Vector3] = mesh_points(instance)
		check(not points.is_empty(), "Imported asset contains actual mesh geometry")
		var minimum := Vector3(INF, INF, INF)
		var maximum := Vector3(-INF, -INF, -INF)
		for point in points:
			minimum = minimum.min(point)
			maximum = maximum.max(point)
		var low: Array = asset.blender_bounds_z_up_m.min
		var high: Array = asset.blender_bounds_z_up_m.max
		check(minimum.distance_to(Vector3(low[0],low[2],-high[1])) < .0001, "Exported minimum bounds and axis conversion preserved")
		check(maximum.distance_to(Vector3(high[0],high[2],-low[1])) < .0001, "Exported maximum bounds and dimensions preserved")
		var location := Geometry.to_godot(116,124,.3)
		instance.position = location
		for turn in range(4):
			instance.rotation.y = turn * PI / 2.0
			check(anchor != null and anchor.global_position.distance_to(location) < .0001, "Ground origin stays fixed across quarter-turn placement")
		if str(asset.id).ends_with("building"):
			check(instance.find_child("module_foundation",true,false) != null, "Building retains separate foundation module")
			check(instance.find_child("module_roof",true,false) != null, "Building retains separate roof module")
			var walls: Array[Node] = instance.find_children("module_wall_*", "MeshInstance3D", true, false)
			check(walls.size() == 3, "Building retains named modular walls")
		instance.queue_free()
	print("PV_RESULT " + JSON.stringify({"suite":"blender-import","checks":checks,"failures":failures,
		"status":"PASS" if failures.is_empty() else "FAIL","engine":Engine.get_version_info().string}))
	quit(0 if failures.is_empty() else 1)
