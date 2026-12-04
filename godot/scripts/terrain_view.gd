extends Node3D
## Client mesh/collision residency only. The authority retains the complete world.
const Geometry = preload("res://scripts/terrain_geometry.gd")
const MAX_JOBS: int = 2
const CHUNK_METERS: float = Geometry.CHUNK * Geometry.TILE
signal batch_published(coordinates: Array)

class ChunkJob extends RefCounted:
	var terrain: Dictionary
	var cover: Dictionary
	var coordinate: Vector2i
	var revision: int
	var data: Dictionary
	var worker_id: int = -1
	func run() -> void:
		worker_id = WorkerThreadPool.get_caller_task_id()
		data = Geometry.prepare_chunk(terrain, cover, coordinate)

var previous: Dictionary = {}
var previous_cover: Dictionary = {}
var chunks: Dictionary = {}
var revisions: Dictionary = {}
var resident_revisions: Dictionary = {}
var wanted: Dictionary = {}
var jobs: Dictionary = {}
var prepared: Dictionary = {}
var has_world: bool = false
var explicit_interest: bool = false
var rebuild_count: int = 0
var unload_count: int = 0
var rejected_jobs: int = 0
var worker_jobs: int = 0
var peak_jobs: int = 0
var peak_resident: int = 0
var batch_count: int = 0
var last_rebuild_ms: float = 0.0
var max_commit_ms: float = 0.0

static func chunks_for_regions(regions: Array) -> Dictionary:
	var result: Dictionary = {}
	var boundary := Rect2(Vector2.ZERO, Vector2.ONE * Geometry.SIZE * Geometry.TILE)
	for region in regions:
		var clipped: Rect2 = region.intersection(boundary)
		if not clipped.has_area():
			continue
		var first := Vector2i(floori(clipped.position.x / CHUNK_METERS), floori(clipped.position.y / CHUNK_METERS))
		var last := Vector2i(ceili(clipped.end.x / CHUNK_METERS) - 1, ceili(clipped.end.y / CHUNK_METERS) - 1)
		for cy in range(first.y, last.y + 1):
			for cx in range(first.x, last.x + 1):
				result[Vector2i(cx, cy)] = true
	return result

func set_interest(regions: Array) -> void:
	explicit_interest = true
	wanted = chunks_for_regions(regions)
	_prune()

func region_ready(region: Rect2) -> bool:
	if not has_world:
		return false
	for coordinate in chunks_for_regions([region]):
		if not chunks.has(coordinate) or resident_revisions.get(coordinate, -1) != revisions.get(coordinate, 0):
			return false
	return true

func update_world(world: Dictionary) -> void:
	var terrain: Dictionary = world.get("terrain", {})
	var cover: Dictionary = world.get("cover", {})
	var dirty: Dictionary = {}
	if not has_world:
		for cy in range(Geometry.SIZE / Geometry.CHUNK):
			for cx in range(Geometry.SIZE / Geometry.CHUNK):
				dirty[Vector2i(cx, cy)] = true
		if not explicit_interest:
			wanted = dirty.duplicate()
	else:
		var all_corners: Dictionary = previous.duplicate()
		all_corners.merge(terrain)
		for key in all_corners:
			if previous.get(key, 0) != terrain.get(key, 0):
				var pair: PackedStringArray = str(key).split(",")
				for coordinate in Geometry.affected_chunks(int(pair[0]), int(pair[1])):
					dirty[coordinate] = true
		var all_cover: Dictionary = previous_cover.duplicate()
		all_cover.merge(cover)
		for key in all_cover:
			if previous_cover.get(key, "grass") != cover.get(key, "grass"):
				var pair: PackedStringArray = str(key).split(",")
				dirty[Vector2i(int(int(pair[0]) / Geometry.CHUNK), int(int(pair[1]) / Geometry.CHUNK))] = true
	for coordinate in dirty:
		revisions[coordinate] = int(revisions.get(coordinate, 0)) + 1
		prepared.erase(coordinate)
	# Workers' snapshot dictionaries are never mutated after dispatch.
	previous = terrain.duplicate()
	previous_cover = cover.duplicate()
	has_world = true
	_pump()

func _process(_delta: float) -> void:
	_pump()

func _prune() -> void:
	for coordinate in chunks.keys():
		if not wanted.has(coordinate):
			remove_child(chunks[coordinate])
			chunks[coordinate].free()
			chunks.erase(coordinate)
			resident_revisions.erase(coordinate)
			unload_count += 1
	for coordinate in prepared.keys():
		if not wanted.has(coordinate):
			prepared.erase(coordinate)

func _pump() -> void:
	if not has_world:
		return
	for coordinate in jobs.keys():
		var task: Dictionary = jobs[coordinate]
		if not WorkerThreadPool.is_task_completed(task.id):
			continue
		# Reap every task, including obsolete work, before accessing its result.
		WorkerThreadPool.wait_for_task_completion(task.id)
		var job: ChunkJob = task.job
		jobs.erase(coordinate)
		worker_jobs += int(job.worker_id >= 0)
		if wanted.has(coordinate) and job.revision == int(revisions.get(coordinate, 0)):
			prepared[coordinate] = {"revision": job.revision, "data": job.data}
		else:
			rejected_jobs += 1
	var dirty: Array[Vector2i] = []
	var all_prepared: bool = true
	for coordinate in wanted:
		if chunks.has(coordinate) and resident_revisions.get(coordinate, -1) == revisions.get(coordinate, 0):
			continue
		dirty.append(coordinate)
		if prepared.has(coordinate):
			continue
		all_prepared = false
		if jobs.has(coordinate) or jobs.size() >= MAX_JOBS:
			continue
		var job := ChunkJob.new()
		job.coordinate = coordinate
		job.revision = int(revisions.get(coordinate, 0))
		job.terrain = previous
		job.cover = previous_cover
		var id: int = WorkerThreadPool.add_task(job.run, false, "Pocket Ventures terrain")
		jobs[coordinate] = {"id": id, "job": job}
		peak_jobs = maxi(peak_jobs, jobs.size())
	if not dirty.is_empty() and all_prepared:
		_publish(dirty)

func _publish(dirty: Array[Vector2i]) -> void:
	var started: int = Time.get_ticks_usec()
	var replacements: Dictionary = {}
	for coordinate in dirty:
		replacements[coordinate] = _make_body(coordinate, prepared[coordinate].data)
	# No awaits: adjoining resident meshes and colliders change in one main-thread batch.
	for coordinate in dirty:
		if chunks.has(coordinate):
			remove_child(chunks[coordinate])
			chunks[coordinate].free()
		var body: StaticBody3D = replacements[coordinate]
		add_child(body)
		chunks[coordinate] = body
		resident_revisions[coordinate] = prepared[coordinate].revision
		prepared.erase(coordinate)
		rebuild_count += 1
	batch_count += 1
	peak_resident = maxi(peak_resident, chunks.size())
	last_rebuild_ms = (Time.get_ticks_usec() - started) / 1000.0
	max_commit_ms = maxf(max_commit_ms, last_rebuild_ms)
	batch_published.emit(dirty)

func _make_body(coordinate: Vector2i, data: Dictionary) -> StaticBody3D:
	var body := StaticBody3D.new()
	body.name = "Chunk_%d_%d" % [coordinate.x, coordinate.y]
	body.collision_layer = 1
	var instance := MeshInstance3D.new()
	instance.mesh = Geometry.mesh_from_prepared(data)
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.roughness = 1.0
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	instance.material_override = material
	body.add_child(instance)
	var collider := CollisionShape3D.new()
	collider.shape = Geometry.collider_from_faces(data.vertices)
	body.add_child(collider)
	return body

func wait_until_idle(timeout_seconds: float = 10.0) -> bool:
	var deadline: int = Time.get_ticks_msec() + int(timeout_seconds * 1000)
	while Time.get_ticks_msec() < deadline:
		_pump()
		var missing: bool = false
		for coordinate in wanted:
			if not chunks.has(coordinate) or resident_revisions.get(coordinate, -1) != revisions.get(coordinate, 0):
				missing = true
		if not missing and jobs.is_empty() and prepared.is_empty():
			return true
		await get_tree().process_frame
	return false

func _exit_tree() -> void:
	for task in jobs.values():
		WorkerThreadPool.wait_for_task_completion(task.id)
	jobs.clear()
