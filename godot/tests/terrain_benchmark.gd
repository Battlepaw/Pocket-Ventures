extends SceneTree
## Matched CPU/frame benchmark. Run the same harness against each candidate.
const Geometry = preload("res://scripts/terrain_geometry.gd")
const TerrainView = preload("res://scripts/terrain_view.gd")
var samples: Array[float] = []
var observing: bool = false
var previous_tick: int = 0

func _initialize() -> void:
	call_deferred("_run")

func _process(_delta: float) -> bool:
	var now: int = Time.get_ticks_usec()
	if observing and previous_tick > 0:
		samples.append(float(now - previous_tick) / 1000.0)
	previous_tick = now
	return false

func _run() -> void:
	var destination: String = ""
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--output="):
			destination = argument.trim_prefix("--output=")
	var terrain: Dictionary = {}
	for y in range(65):
		for x in range(65):
			terrain["%d,%d" % [x,y]] = int(round((sin(float(x)*.13)+cos(float(y)*.17)) * 5.0)) * 100
	var stage := Node3D.new()
	root.add_child(stage)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 28
	stage.add_child(camera)
	camera.position = Geometry.to_godot(150,150,25)
	camera.look_at(Geometry.to_godot(128,128,0))
	camera.current = true
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-50,-35,0)
	stage.add_child(light)
	var view = TerrainView.new()
	stage.add_child(view)
	view.update_world({"terrain":terrain,"cover":{}})
	var failures: Array = []
	if not await view.wait_until_idle():
		failures.append("Initial terrain did not become ready")
	for frame in range(8):
		await process_frame
	for property in view.get_property_list():
		if property.name in ["max_stage_ms","max_pipeline_ms","max_commit_ms"]:
			view.set(property.name,0.0)
	observing = true
	previous_tick = Time.get_ticks_usec()
	var publication_times: Array[float] = []
	var latency_times: Array[float] = []
	for iteration in range(16):
		var edit_started: int = Time.get_ticks_usec()
		terrain["32,32"] += 100 if iteration % 2 == 0 else -100
		view.update_world({"terrain":terrain,"cover":{}})
		if not await view.wait_until_idle():
			failures.append("Edit timed out")
		publication_times.append(view.last_rebuild_ms)
		latency_times.append((Time.get_ticks_usec()-edit_started)/1000.0)
		for frame in range(2):
			await physics_frame
		for point in [Vector2(127.5,127.5),Vector2(128.5,128.5)]:
			var query := PhysicsRayQueryParameters3D.create(Geometry.to_godot(point.x,point.y,20),Geometry.to_godot(point.x,point.y,-20),1)
			var hit: Dictionary = view.get_world_3d().direct_space_state.intersect_ray(query)
			if hit.is_empty() or absf(hit.position.y-Geometry.surface(terrain,point.x,point.y))>.0001:
				failures.append("Edited mesh/collision mismatch")
	observing = false
	samples.sort()
	publication_times.sort()
	latency_times.sort()
	var result: Dictionary = {"schema":1,"engine":Engine.get_version_info().string,"display":DisplayServer.get_name(),
		"status":"PASS" if failures.is_empty() else "FAIL","failures":failures,"edits":16,"chunks_per_edit":4,
		"frame_samples":samples.size(),"frame_ms_p50":samples[int(samples.size()*.5)],
		"frame_ms_p95":samples[mini(samples.size()-1,int(samples.size()*.95))],"frame_ms_max":samples[-1],
		"publish_ms_p50":publication_times[8],"publish_ms_max":publication_times[-1],
		"edit_latency_ms_p50":latency_times[8],"edit_latency_ms_max":latency_times[-1],
		"scope":"Matched four-chunk terrain-edit fixture; desktop CPU/OpenGL or headless as labeled; not Android"}
	for property in view.get_property_list():
		if property.name in ["max_stage_ms","max_builds_per_frame","max_commit_ms","max_pipeline_ms","peak_staged"]:
			result[property.name] = view.get(property.name)
	if not destination.is_empty():
		var file := FileAccess.open(destination,FileAccess.WRITE)
		file.store_string(JSON.stringify(result,"  ")+"\n")
		file.close()
	print("PV_BENCHMARK "+JSON.stringify(result))
	quit(0 if failures.is_empty() else 1)
