extends SceneTree
## Native graphical acceptance harness. Captures the real running client.
const MainScene = preload("res://main.tscn")
const Geometry = preload("res://scripts/terrain_geometry.gd")
const TerrainView = preload("res://scripts/terrain_view.gd")
var main
var second
var checks: int = 0
var failures: Array = []
var captures: Array = []
var destination: String = ""
var streaming_observe: bool = false
var observed_frames: int = 0
var missing_coverage_frames: int = 0
var frame_times: Array[float] = []
var traversal_wait_frames: int = 0

class LoginLayout extends "res://scripts/main.gd":
	func _load_launch_config() -> void:
		pass

func _process(delta: float) -> bool:
	if streaming_observe and main != null and main.view_ready:
		observed_frames += 1
		frame_times.append(delta * 1000.0)
		for coordinate in TerrainView.chunks_for_regions([main._camera_footprint(main.camera)]):
			if not main.terrain_view.chunks.has(coordinate):
				missing_coverage_frames += 1
				break
	return false

func wait_terrain(client) -> void:
	var deadline: int = Time.get_ticks_msec() + 10000
	while Time.get_ticks_msec() < deadline:
		await process_frame
		if client.view_ready and not client.camera_waiting and client.terrain_view.jobs.is_empty() and client.terrain_view.prepared.is_empty() and client.terrain_view.staged.is_empty():
			return
	check(false, "Camera terrain failed to become ready")

func _initialize() -> void:
	call_deferred("_run")

func check(condition: bool, description: String) -> void:
	checks += 1
	if not condition:
		failures.append(description)

func frames(count: int = 6) -> void:
	for index in range(count):
		await process_frame
	await RenderingServer.frame_post_draw

func capture(name: String) -> void:
	await frames()
	var image: Image = root.get_texture().get_image()
	var path: String = destination.path_join(name + ".png")
	check(image != null and not image.is_empty(), "Rendered framebuffer exists for " + name)
	if image != null and not image.is_empty():
		check(image.save_png(path) == OK, "Saved rendered screenshot " + name)
		captures.append({"path":name+".png","width":image.get_width(),"height":image.get_height(),
			"worldVersion":main.world.get("version",-1),"cameraTurn":main.camera_turn,
			"residentChunks":main.terrain_view.chunks.size(),"unloads":main.terrain_view.unload_count})

func wait_revision(client, version: int) -> void:
	var deadline: int = Time.get_ticks_msec() + 8000
	while Time.get_ticks_msec() < deadline:
		if not client.world.is_empty() and int(client.world.version) >= version:
			return
		await create_timer(.05).timeout
	check(false, "Rendered client did not receive world revision " + str(version))

func _run() -> void:
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--captures="):
			destination = argument.trim_prefix("--captures=")
	if destination.is_empty():
		quit(2)
		return
	DirAccess.make_dir_recursive_absolute(destination)
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	root.size = Vector2i(390,844)
	var login_probe := LoginLayout.new()
	root.add_child(login_probe)
	login_probe.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	await frames(12)
	check(absf(login_probe.size.x-390)<1, "Disconnected layout fills the logical phone width")
	check(login_probe.login_row.visible, "Disconnected phone layout offers manual server login")
	check(not login_probe.actions_row.visible and not login_probe.movement_row.visible, "Disconnected phone layout leaves room for connection fields")
	check(login_probe.message.get_global_rect().end.y<=844.5, "Disconnected portrait footer fits the phone window")
	for field in [login_probe.server_field,login_probe.key_field,login_probe.actor_field]:
		check(field.get_global_rect().end.x<=390.5 and field.get_global_rect().end.y<=844.5, "Portrait login field stays inside the phone window")
	await frames()
	var login_image: Image = root.get_texture().get_image()
	check(login_image.save_png(destination.path_join("android-login-layout.png"))==OK, "Captured actual disconnected portrait login layout")
	login_probe.free()
	root.size = Vector2i(1280,800)
	main = MainScene.instantiate()
	root.add_child(main)
	var deadline: int = Time.get_ticks_msec() + 10000
	while not main.connected and Time.get_ticks_msec() < deadline:
		await create_timer(.05).timeout
	check(main.connected, "Rendered client authenticates against actual Node authority")
	if not main.connected:
		finish()
		return
	await frames()
	await wait_terrain(main)
	check(main.imported_assets.size() == 2, "Building and tree are present in actual running renderer")
	check(main.terrain_view.chunks.size() == 4, "Four terrain chunks render with collision")
	# A second complete playable scene has its own network adapter and camera.
	second = MainScene.instantiate()
	second.actor = "bob"
	root.add_child(second)
	second.hide()
	deadline = Time.get_ticks_msec() + 10000
	while not second.connected and Time.get_ticks_msec() < deadline:
		await create_timer(.05).timeout
	check(second.connected and second.actor == "bob", "Second complete client scene connects as a distinct tester")
	check(main.net.token != second.net.token, "Two complete clients use separate sessions")
	check(main.viewport.find_world_3d() != second.viewport.find_world_3d(), "Each client has an isolated 3D world and lighting")
	await wait_terrain(second)
	streaming_observe = true
	await capture("terrain-before")
	var terrain: Dictionary = main.world.terrain
	for turn in range(4):
		main.camera_turn = turn
		main._update_camera()
		await frames()
		var points: Array[Vector3] = Geometry.tile_corners({}, 31, 31)
		var low := Vector2(INF, INF)
		var high := Vector2(-INF, -INF)
		for point in points:
			var projected: Vector2 = main.camera.unproject_position(point)
			low = low.min(projected)
			high = high.max(projected)
		var ratio: float = (high.x - low.x) / (high.y - low.y)
		check(absf(ratio - 2.0) < .0001, "Measured 2:1 ground projection at camera quarter turn " + str(turn))
		await capture("view-" + str(turn))
	# The first destination is already resident in the initial four-chunk view.
	main.inspect_next_chunk()
	main._update_camera()
	check(not main.camera_waiting, "Inspection can immediately use an already resident destination")
	await wait_terrain(main)
	check(main.terrain_view.chunks.size() == 1 and main.terrain_view.unload_count >= 3, "Distant view actually unloads three chunk mesh/collider pairs")
	await capture("streaming-away")
	# The next destination is unloaded: retain the old view while its data is prepared.
	var old_camera: Transform3D = main.camera.transform
	main.inspect_next_chunk()
	main._update_camera()
	check(main.camera_waiting and main.camera.transform == old_camera, "Unloaded inspection retains the old camera and terrain while loading")
	await wait_terrain(main)
	check(main.terrain_view.chunks.size() == 1 and main.terrain_view.chunks.has(Vector2i(1,0)), "Distant loading publishes the new chunk and releases the previous one")
	await capture("streaming-distant")
	var offscreen_height: int = int(main.world.terrain.get("32,32",0))
	var remote_edit: Dictionary = await second._earthwork(100)
	check(remote_edit.get("ok",false), "Other authenticated client edits terrain while the first is away")
	await wait_revision(main, int(remote_edit.get("version",0)))
	await wait_terrain(main)
	check(main.terrain_view.chunks.size() == 1, "Receiving an offscreen edit does not force all terrain chunks resident")
	main.follow = true
	await wait_terrain(main)
	check(int(main.world.terrain.get("32,32",0)) == offscreen_height + 100, "Returning client retains the other tester's terrain edit")
	for point in [Vector2(127.5,127.5), Vector2(128.5,128.5)]:
		await physics_frame
		var query := PhysicsRayQueryParameters3D.create(Geometry.to_godot(point.x,point.y,20),Geometry.to_godot(point.x,point.y,-20),1)
		var hit: Dictionary = main.terrain_view.get_world_3d().direct_space_state.intersect_ray(query)
		check(not hit.is_empty() and absf(hit.position.y-Geometry.surface(main.world.terrain,point.x,point.y))<.0001,
			"Revisited rendered client's collision matches the remote edit")
	await capture("streaming-return")
	# A moving camera crosses a chunk boundary with a 12 m prefetch margin.
	main.follow = false
	main.inspection_target = Vector2(64,64)
	await wait_terrain(main)
	for step in range(81):
		main.inspection_target = Vector2(64 + 1.6 * step,64)
		main._update_camera()
		traversal_wait_frames += int(main.camera_waiting)
		await process_frame
	await wait_terrain(main)
	check(main.terrain_view.chunks.size() == 1 and main.terrain_view.chunks.has(Vector2i(1,0)), "Camera traversal ends with only the new chunk resident")
	check(traversal_wait_frames == 0, "Prefetch prevents camera waiting during the sampled continuous border traversal")
	await capture("streaming-east")
	main.follow = true
	await wait_terrain(main)
	var before_height: int = int(main.world.terrain.get("32,32", 0))
	var before_soil: int = int(main.world.inventories.alice.soil)
	var edit: Dictionary = await main._earthwork(100)
	check(edit.get("ok",false), "Visible client's terrain action commits on server")
	await wait_revision(main, int(edit.get("version",0)))
	await wait_revision(second, int(edit.get("version",0)))
	await wait_terrain(main)
	await wait_terrain(second)
	check(int(main.world.terrain.get("32,32",0)) == before_height + 100, "Visible client displays committed elevation")
	check(main.world.terrain == second.world.terrain, "Both complete rendered scenes converge on edit")
	check(int(main.world.inventories.alice.soil) == before_soil - 4800, "Visible client shows exact authoritative soil cost")
	main.camera_turn = 0
	await capture("terrain-after")
	var person: Dictionary = main.world.characters.alice
	var before_x: float = person.x
	main.held_direction = Vector2(1,0)
	# Functional endpoint, not a throughput assertion on the software renderer.
	deadline = Time.get_ticks_msec() + 30000
	while float(main.world.characters.alice.x) < 129.2 and Time.get_ticks_msec() < deadline:
		await create_timer(.05).timeout
	main.held_direction = Vector2.ZERO
	await frames()
	check(float(main.world.characters.alice.x) > before_x, "Visible hold-to-walk controls move continuously through authority")
	check(before_x < 128.0 and float(main.world.characters.alice.x) > 128.0, "Continuous authoritative movement crosses an actual chunk border")
	check(absf(float(main.world.characters.alice.x) / 4.0 - roundf(float(main.world.characters.alice.x) / 4.0)) > .01,
		"Character position is not snapped to tile centers or corners")
	for entry in main.world.previewAssets:
		var instance: Node3D = main.imported_assets[entry.id]
		var anchor: Node3D = instance.find_child("*ground_origin", true, false)
		check(anchor != null and absf(anchor.global_position.y - Geometry.surface(main.world.terrain, entry.x, entry.y)) < .0001,
			"Imported model stays grounded in authoritative terrain: " + str(entry.id))
	root.size = Vector2i(390,844)
	await frames(12)
	check(main.size.x <= 390.5, "Portrait layout fits 390-pixel window")
	check(root.get_texture().get_width() == 390, "Portrait capture is actually 390 pixels wide")
	for button in main.action_buttons:
		check(button.get_global_rect().end.x <= 390.5, "Portrait action button stays within viewport")
	await capture("portrait")
	# Native desktop density/safe-area simulation, explicitly not Android execution.
	root.size = Vector2i(1080,2340)
	main.configure_ui_for_density(3.0,Rect2i(0,72,1080,2214))
	await frames(20)
	check(absf(main.size.x-360)<1 and absf(main.size.y-780)<1, "High-density window uses 360 by 780 logical UI units")
	check(main.ui_margin.get_theme_constant("margin_top")==36, "Phone safe-area top inset scales into logical units")
	check(main.footer_scroll.get_global_rect().end.y<=762.5, "High-density controls remain above the simulated bottom safe area")
	check(main.view_container.size.y>=169, "High-density layout retains a usable terrain viewport")
	for button in main.action_buttons:
		check(button.get_global_rect().end.x<=360.5, "High-density action button fits the logical phone width")
	await capture("android-density-layout")
	main.footer_scroll.scroll_vertical = 10000
	await frames()
	check(main.message.get_global_rect().end.y<=762.5, "Scrolling reaches the last phone control row")
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	root.content_scale_size = Vector2i.ZERO
	for edge in ["top","bottom","left","right"]:
		main.ui_margin.add_theme_constant_override("margin_"+edge,12)
	main.footer_scroll.scroll_vertical = 0
	await frames()
	print("PV_LAYOUT " + JSON.stringify({"window_size":[root.size.x,root.size.y],"client_size":[main.size.x,main.size.y],
		"native_size":[DisplayServer.window_get_size().x,DisplayServer.window_get_size().y]}))
	root.size = Vector2i(1280,800)
	await frames()
	check(missing_coverage_frames == 0, "No observed rendered frame has a missing chunk inside the camera footprint")
	finish()

func finish() -> void:
	frame_times.sort()
	var pacing: Dictionary = {"observed_frames":observed_frames,"missing_coverage_frames":missing_coverage_frames,
		"continuous_traversal_wait_frames":traversal_wait_frames}
	if not frame_times.is_empty():
		pacing["frame_ms_p50"] = frame_times[int(frame_times.size() * .5)]
		pacing["frame_ms_p95"] = frame_times[mini(frame_times.size()-1,int(frame_times.size() * .95))]
		pacing["frame_ms_max"] = frame_times[-1]
		pacing["max_terrain_commit_ms"] = main.terrain_view.max_commit_ms
		pacing["max_terrain_stage_ms"] = main.terrain_view.max_stage_ms
		pacing["max_terrain_pipeline_ms"] = main.terrain_view.max_pipeline_ms
	var result: Dictionary = {"suite":"native-rendered-client","status":"PASS" if failures.is_empty() else "FAIL",
		"checks":checks,"failures":failures,"captures":captures,"engine":Engine.get_version_info().string,
		"streaming":pacing,"pacing_scope":"Functional scenario includes captures and window/density changes; use performance/comparison.json for matched timing",
		"density_scope":"Desktop simulation of logical scaling and safe-area insets; no Android device execution",
		"renderer":"Compatibility / actual OpenGL; desktop software renderer; not Android or browser performance"}
	var file := FileAccess.open(destination.path_join("visual-report.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result,"  "))
	file.close()
	print("PV_RESULT " + JSON.stringify(result))
	quit(0 if failures.is_empty() else 1)
