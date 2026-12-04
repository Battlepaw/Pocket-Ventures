extends RefCounted
## Adapter for shared/geometry.mjs. Server XYZ is Z-up; Godot is Y-up.
## Persist integer-mm corners only. The center is always derived.

const TILE: float = 4.0
const CHUNK: int = 32
const SIZE: int = 64

static func corner_key(x: int, y: int) -> String:
	return "%d,%d" % [x, y]

static func corner_height(terrain: Dictionary, x: int, y: int) -> float:
	return float(terrain.get(corner_key(x, y), 0)) / 1000.0

static func to_godot(x: float, y: float, z: float) -> Vector3:
	return Vector3(x, z, -y)

static func tile_corners(terrain: Dictionary, x: int, y: int) -> Array[Vector3]:
	return [
		to_godot(x * TILE, y * TILE, corner_height(terrain, x, y)),
		to_godot((x + 1) * TILE, y * TILE, corner_height(terrain, x + 1, y)),
		to_godot((x + 1) * TILE, (y + 1) * TILE, corner_height(terrain, x + 1, y + 1)),
		to_godot(x * TILE, (y + 1) * TILE, corner_height(terrain, x, y + 1))
	]

static func faces(terrain: Dictionary, x: int, y: int) -> PackedVector3Array:
	var c: Array[Vector3] = tile_corners(terrain, x, y)
	var center: Vector3 = (c[0] + c[1] + c[2] + c[3]) / 4.0
	return PackedVector3Array([c[0], c[1], center, c[1], c[2], center,
		c[2], c[3], center, c[3], c[0], center])

static func surface(terrain: Dictionary, x: float, y: float) -> float:
	var tx: int = clampi(int(floor(x / TILE)), 0, SIZE - 1)
	var ty: int = clampi(int(floor(y / TILE)), 0, SIZE - 1)
	var u: float = x / TILE - tx
	var v: float = y / TILE - ty
	var a: float = corner_height(terrain, tx, ty)
	var b: float = corner_height(terrain, tx + 1, ty)
	var c: float = corner_height(terrain, tx + 1, ty + 1)
	var d: float = corner_height(terrain, tx, ty + 1)
	var center: float = (a + b + c + d) / 4.0
	if v <= u and v <= 1.0 - u:
		return a * (1.0 - u - v) + b * (u - v) + center * 2.0 * v
	if v <= u and v >= 1.0 - u:
		return b * (u - v) + c * (u + v - 1.0) + center * (2.0 - 2.0 * u)
	if v >= u and v >= 1.0 - u:
		return c * (u + v - 1.0) + d * (v - u) + center * (2.0 - 2.0 * v)
	return d * (v - u) + a * (1.0 - u - v) + center * 2.0 * u

static func affected_chunks(cx: int, cy: int) -> Array[Vector2i]:
	var result: Array[Vector2i] = []
	for tx in [cx - 1, cx]:
		for ty in [cy - 1, cy]:
			if tx >= 0 and ty >= 0 and tx < SIZE and ty < SIZE:
				var chunk := Vector2i(int(tx / CHUNK), int(ty / CHUNK))
				if not result.has(chunk):
					result.append(chunk)
	return result

static func chunk_faces(terrain: Dictionary, chunk: Vector2i) -> PackedVector3Array:
	var vertices := PackedVector3Array()
	for ty in range(chunk.y * CHUNK, (chunk.y + 1) * CHUNK):
		for tx in range(chunk.x * CHUNK, (chunk.x + 1) * CHUNK):
			vertices.append_array(faces(terrain, tx, ty))
	return vertices

static func mesh_from_faces(vertices: PackedVector3Array, colors: PackedColorArray = PackedColorArray()) -> ArrayMesh:
	return mesh_from_prepared({"vertices": vertices, "normals": face_normals(vertices), "colors": colors})

static func face_normals(vertices: PackedVector3Array) -> PackedVector3Array:
	var normals := PackedVector3Array()
	for index in range(0, vertices.size(), 3):
		var normal: Vector3 = (vertices[index + 1] - vertices[index]).cross(vertices[index + 2] - vertices[index]).normalized()
		normals.append_array(PackedVector3Array([normal, normal, normal]))
	return normals

static func prepare_chunk(terrain: Dictionary, cover: Dictionary, chunk: Vector2i) -> Dictionary:
	# Worker-safe: private arrays and immutable snapshot dictionaries, no Nodes/resources.
	var vertices: PackedVector3Array = chunk_faces(terrain, chunk)
	var colors := PackedColorArray()
	for ty in range(chunk.y * CHUNK, (chunk.y + 1) * CHUNK):
		for tx in range(chunk.x * CHUNK, (chunk.x + 1) * CHUNK):
			var dirt: bool = cover.get(corner_key(tx, ty), "grass") == "dirt"
			var base: Color = Color("92714e") if dirt else Color("587a50")
			var variation: float = float((tx * 17 + ty * 31) % 7 - 3) * 0.009
			for face in range(4):
				var color: Color = base.lightened(variation + float(face % 2) * 0.012)
				colors.append_array(PackedColorArray([color, color, color]))
	return {"vertices": vertices, "normals": face_normals(vertices), "colors": colors}

static func mesh_from_prepared(data: Dictionary) -> ArrayMesh:
	# Rendering resources are created only on the main thread.
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = data.vertices
	arrays[Mesh.ARRAY_NORMAL] = data.normals
	if data.colors.size() == data.vertices.size():
		arrays[Mesh.ARRAY_COLOR] = data.colors
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh

static func collider_from_faces(vertices: PackedVector3Array) -> ConcavePolygonShape3D:
	var shape := ConcavePolygonShape3D.new()
	shape.set_faces(vertices)
	shape.backface_collision = true
	return shape
