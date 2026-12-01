extends Node3D
## Four resident chunks for Gate A. This is deliberately not called streaming.
const Geometry = preload("res://scripts/terrain_geometry.gd")
var previous: Dictionary = {}
var previous_cover: Dictionary = {}
var chunks: Dictionary = {}
var rebuild_count: int = 0
var last_rebuild_ms: float = 0.0

func update_world(world: Dictionary) -> void:
	var terrain: Dictionary = world.get("terrain", {})
	var cover: Dictionary = world.get("cover", {})
	var dirty: Array[Vector2i] = []
	if chunks.is_empty():
		for cy in range(2):
			for cx in range(2):
				dirty.append(Vector2i(cx, cy))
	else:
		var all_corners: Dictionary = previous.duplicate()
		all_corners.merge(terrain)
		for k in all_corners:
			if previous.get(k, 0) != terrain.get(k, 0):
				var pair: PackedStringArray = str(k).split(",")
				for chunk in Geometry.affected_chunks(int(pair[0]), int(pair[1])):
					if not dirty.has(chunk):
						dirty.append(chunk)
		var all_cover: Dictionary = previous_cover.duplicate()
		all_cover.merge(cover)
		for k in all_cover:
			if previous_cover.get(k, "grass") != cover.get(k, "grass"):
				var pair: PackedStringArray = str(k).split(",")
				var chunk := Vector2i(int(int(pair[0]) / Geometry.CHUNK), int(int(pair[1]) / Geometry.CHUNK))
				if not dirty.has(chunk):
					dirty.append(chunk)
	var started: int = Time.get_ticks_usec()
	for chunk in dirty:
		_rebuild(terrain, cover, chunk)
	if not dirty.is_empty():
		last_rebuild_ms = (Time.get_ticks_usec() - started) / 1000.0
	previous = terrain.duplicate()
	previous_cover = cover.duplicate()

func _rebuild(terrain: Dictionary, cover: Dictionary, chunk: Vector2i) -> void:
	if chunks.has(chunk):
		remove_child(chunks[chunk])
		chunks[chunk].queue_free()
	var vertices := Geometry.chunk_faces(terrain, chunk)
	var colors := PackedColorArray()
	for ty in range(chunk.y * Geometry.CHUNK, (chunk.y + 1) * Geometry.CHUNK):
		for tx in range(chunk.x * Geometry.CHUNK, (chunk.x + 1) * Geometry.CHUNK):
			var dirt: bool = cover.get(Geometry.corner_key(tx, ty), "grass") == "dirt"
			var base: Color = Color("92714e") if dirt else Color("587a50")
			var variation: float = float((tx * 17 + ty * 31) % 7 - 3) * 0.009
			for face in range(4):
				var color: Color = base.lightened(variation + float(face % 2) * 0.012)
				colors.append_array(PackedColorArray([color, color, color]))
	var body := StaticBody3D.new()
	body.name = "Chunk_%d_%d" % [chunk.x, chunk.y]
	body.collision_layer = 1
	var instance := MeshInstance3D.new()
	instance.mesh = Geometry.mesh_from_faces(vertices, colors)
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.roughness = 1.0
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	instance.material_override = material
	body.add_child(instance)
	var collider := CollisionShape3D.new()
	collider.shape = Geometry.collider_from_faces(vertices)
	body.add_child(collider)
	add_child(body)
	chunks[chunk] = body
	rebuild_count += 1
