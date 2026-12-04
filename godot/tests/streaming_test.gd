extends SceneTree
## Real chunk bodies, worker jobs and physics rays; no renderer timing claims.
const Geometry = preload("res://scripts/terrain_geometry.gd")
const TerrainView = preload("res://scripts/terrain_view.gd")
var checks: int = 0
var failures: Array = []
var view
var batches: Array = []
var previous_stage_count: int = 0
var observed_builds_per_frame: int = 0

func _process(_delta: float) -> bool:
	if is_instance_valid(view):
		observed_builds_per_frame = maxi(observed_builds_per_frame,view.stage_count-previous_stage_count)
		previous_stage_count = view.stage_count
	return false

func _initialize() -> void:
	call_deferred("_run")

func check(condition: bool, description: String) -> void:
	checks += 1
	if not condition:
		failures.append(description)

func interest(center: Vector2, radius: float = 16.0) -> Rect2:
	return Rect2(center - Vector2.ONE * radius, Vector2.ONE * radius * 2)

func settle() -> void:
	check(await view.wait_until_idle(), "Streaming jobs settle before deadline")
	for frame in range(3):
		await physics_frame

func ray(point: Vector2) -> Dictionary:
	var query := PhysicsRayQueryParameters3D.create(
		Geometry.to_godot(point.x, point.y, 30), Geometry.to_godot(point.x, point.y, -30), 1)
	query.hit_back_faces = true
	return view.get_world_3d().direct_space_state.intersect_ray(query)

func check_height(point: Vector2, terrain: Dictionary) -> void:
	var hit: Dictionary = ray(point)
	check(not hit.is_empty(), "Streamed collision exists at " + str(point))
	if not hit.is_empty():
		check(absf(hit.position.y - Geometry.surface(terrain, point.x, point.y)) < .0001,
			"Streamed physics height matches independent authority vectors at " + str(point))

func _run() -> void:
	var path: String = ""
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--vectors="):
			path = arg.trim_prefix("--vectors=")
	if not FileAccess.file_exists(path):
		quit(2)
		return
	var vectors: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(path))
	var terrain: Dictionary = vectors.terrain.duplicate()
	var cover: Dictionary = {}
	view = TerrainView.new()
	root.add_child(view)
	view.batch_published.connect(func(coordinates: Array): batches.append(coordinates.duplicate()))
	view.set_interest([interest(Vector2(64, 64))])
	view.update_world({"terrain": terrain, "cover": cover})
	await settle()
	check(view.chunks.size() == 1 and view.chunks.has(Vector2i(0,0)), "Initial interior view loads one chunk")
	check_height(Vector2(64.5,64.5), terrain)
	check(ray(Vector2(192.5,64.5)).is_empty(), "Unrequested chunk has no collision body")
	var first_id: int = view.chunks[Vector2i(0,0)].get_instance_id()
	view.set_interest([interest(Vector2(192,64))])
	await settle()
	check(view.chunks.size() == 1 and view.chunks.has(Vector2i(1,0)), "New region replaces client residency")
	check(not is_instance_id_valid(first_id), "Unloaded chunk body is freed")
	check(ray(Vector2(64.5,64.5)).is_empty(), "Unloading also removes old collision")
	check_height(Vector2(192.5,64.5), terrain)

	# An authoritative update arrives while its chunk has no client mesh or collider.
	terrain["16,16"] = int(terrain.get("16,16",0)) + 100
	cover["16,16"] = "dirt"
	var before: int = view.rebuild_count
	view.update_world({"terrain": terrain, "cover": cover})
	await settle()
	check(view.rebuild_count == before, "An offscreen edit does not rebuild unrelated resident geometry")
	view.set_interest([interest(Vector2(64,64))])
	await settle()
	check_height(Vector2(64.5,64.5), terrain)
	check(view.previous_cover.get("16,16") == "dirt", "Offscreen material state survives client unloading")
	check(view.chunks[Vector2i(0,0)].get_instance_id() != first_id, "Revisit constructs a new body from retained authority state")
	var colors: PackedColorArray = view.chunks[Vector2i(0,0)].get_child(0).mesh.surface_get_arrays(0)[Mesh.ARRAY_COLOR]
	var dirt_color: Color = colors[(16 * 32 + 16) * 12]
	check(dirt_color.r > dirt_color.g, "Revisited mesh actually contains the updated dirt material")

	# Walk the interest window across a chunk border; physics must remain continuous.
	for x in [110.0, 120.0, 127.5, 128.5, 136.0, 148.0]:
		view.set_interest([interest(Vector2(x,64))])
		await settle()
		check_height(Vector2(x,64.5), terrain)
		check(view.get_child_count() == view.chunks.size(), "No detached or duplicate bodies after border traversal")
		check(view.chunks.size() <= 2, "A two-dimensional border view keeps at most two chunks resident")

	# All adjoining resident chunks change in one publication, retaining old geometry until ready.
	view.set_interest([Rect2(0,0,256,256)])
	await settle()
	batches.clear()
	var old_bodies: Dictionary = view.chunks.duplicate()
	terrain["32,32"] = int(terrain.get("32,32",0)) + 100
	view.update_world({"terrain": terrain, "cover": cover})
	for coordinate in old_bodies:
		check(view.chunks[coordinate] == old_bodies[coordinate], "Existing geometry remains while replacement data is prepared")
	await settle()
	check(batches.size() == 1 and batches[0].size() == 4, "Shared-corner edit publishes all four chunk pairs atomically")
	for point in [Vector2(127.5,127.5), Vector2(128.5,127.5), Vector2(128.5,128.5), Vector2(127.5,128.5)]:
		check_height(point, terrain)

	# A newer authoritative edit overtakes jobs already dispatched for an older revision.
	batches.clear()
	var rejected_before: int = view.rejected_jobs
	terrain["32,32"] += 100
	view.update_world({"terrain": terrain, "cover": cover})
	check(not view.jobs.is_empty(), "Older work is dispatched before a newer revision arrives")
	terrain["32,32"] += 100
	view.update_world({"terrain": terrain, "cover": cover})
	await settle()
	check(view.rejected_jobs > rejected_before, "Stale worker results are discarded")
	check(batches.size() == 1 and batches[0].size() == 4, "Only the latest complete adjoining batch becomes visible")
	check_height(Vector2(128.5,128.5), terrain)

	# A revision can overtake resources already cooked but not yet published.
	batches.clear()
	terrain["32,32"] += 100
	view.update_world({"terrain":terrain,"cover":cover})
	var deadline: int = Time.get_ticks_msec()+5000
	while view.staged.is_empty() and Time.get_ticks_msec()<deadline:
		await process_frame
	check(not view.staged.is_empty(), "An inactive replacement exists before atomic publication")
	var staged_ids: Array = []
	for entry in view.staged.values():
		staged_ids.append(entry.body.get_instance_id())
		check(not entry.body.is_inside_tree(), "Prepared replacement has no active world or collision")
	var discarded_before: int = view.discarded_staged
	terrain["32,32"] += 100
	view.update_world({"terrain":terrain,"cover":cover})
	check(view.discarded_staged>discarded_before, "New authoritative revision discards obsolete cooked resources")
	for id in staged_ids:
		check(not is_instance_id_valid(id), "Superseded inactive body is freed")
	await settle()
	check(batches.size()==1 and batches[0].size()==4, "Cooked-resource cancellation still publishes only the latest complete edit")
	check_height(Vector2(128.5,128.5),terrain)

	# Repeated visits and rapid reversals have bounded residency and drain worker resources.
	for index in range(16):
		var centers: Array[Vector2] = [Vector2(64,64),Vector2(192,64),Vector2(192,192),Vector2(64,192)]
		view.set_interest([interest(centers[index % 4])])
		await settle()
		check(view.chunks.size() == 1 and view.get_child_count() == 1, "Repeated distant visits retain one body")
		check(view.jobs.is_empty() and view.prepared.is_empty() and view.staged.is_empty(), "Completed visits leave no pending payloads")
	# Unloading while replacements are staged also frees off-tree nodes.
	view.set_interest([Rect2(0,0,256,256)])
	view.update_world({"terrain":terrain,"cover":cover})
	deadline = Time.get_ticks_msec()+5000
	while view.staged.is_empty() and Time.get_ticks_msec()<deadline:
		await process_frame
	staged_ids.clear()
	for entry in view.staged.values():
		staged_ids.append(entry.body.get_instance_id())
	check(not staged_ids.is_empty(), "Distant loading has staged resources to cancel")
	view.set_interest([])
	await settle()
	for id in staged_ids:
		check(not is_instance_id_valid(id), "Interest change frees unpublished bodies")
	check(view.staged.is_empty() and view.get_child_count()==0, "Cancelled loading leaves no active or inactive body backlog")
	view.set_interest([Rect2(-20,-20,24,24)])
	await settle()
	check(view.chunks.size() == 1 and view.chunks.has(Vector2i(0,0)), "Finite boundary clips to existing chunk coordinates")
	view.set_interest([Rect2(300,300,10,10)])
	await settle()
	check(view.chunks.is_empty() and view.get_child_count() == 0, "Outside-world interest unloads all terrain bodies")
	check(view.worker_jobs > 0, "Chunk preparation actually ran in WorkerThreadPool")
	check(view.peak_jobs <= 2, "Preparation is bounded to two concurrent chunk jobs")
	check(view.peak_resident <= 4, "Residency never exceeds this four-chunk finite fixture")
	check(observed_builds_per_frame==1, "Independent frame sampling observes at most one resource build per frame")
	print("PV_RESULT " + JSON.stringify({"suite":"terrain-streaming","checks":checks,"failures":failures,
		"status":"PASS" if failures.is_empty() else "FAIL","engine":Engine.get_version_info().string,
		"worker_jobs":view.worker_jobs,"rejected_stale_jobs":view.rejected_jobs,"unloads":view.unload_count,
		"peak_resident":view.peak_resident,"peak_jobs":view.peak_jobs,"max_main_thread_commit_ms":view.max_commit_ms,
		"max_resource_stage_ms":view.max_stage_ms,"max_pipeline_ms":view.max_pipeline_ms,
		"discarded_staged":view.discarded_staged,"observed_builds_per_frame":observed_builds_per_frame,
		"scope":"64x64-cell client mesh/collision streaming; full-world HTTP snapshots remain; not Android timing"}))
	view.free()
	quit(0 if failures.is_empty() else 1)
