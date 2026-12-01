extends SceneTree
## Native graphical acceptance harness. Captures the real running client.
const MainScene = preload("res://main.tscn")
const Geometry = preload("res://scripts/terrain_geometry.gd")
var main
var second
var checks: int = 0
var failures: Array = []
var captures: Array = []
var destination: String = ""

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
			"worldVersion":main.world.get("version",-1),"cameraTurn":main.camera_turn})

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
	var before_height: int = int(main.world.terrain.get("32,32", 0))
	var before_soil: int = int(main.world.inventories.alice.soil)
	var edit: Dictionary = await main._earthwork(100)
	check(edit.get("ok",false), "Visible client's terrain action commits on server")
	await wait_revision(main, int(edit.get("version",0)))
	await wait_revision(second, int(edit.get("version",0)))
	check(int(main.world.terrain.get("32,32",0)) == before_height + 100, "Visible client displays committed elevation")
	check(main.world.terrain == second.world.terrain, "Both complete rendered scenes converge on edit")
	check(int(main.world.inventories.alice.soil) == before_soil - 4800, "Visible client shows exact authoritative soil cost")
	main.camera_turn = 0
	await capture("terrain-after")
	var person: Dictionary = main.world.characters.alice
	var before_x: float = person.x
	main.held_direction = Vector2(1,0)
	await create_timer(.9).timeout
	main.held_direction = Vector2.ZERO
	await frames()
	check(float(main.world.characters.alice.x) > before_x, "Visible hold-to-walk controls move continuously through authority")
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
	print("PV_LAYOUT " + JSON.stringify({"window_size":[root.size.x,root.size.y],"client_size":[main.size.x,main.size.y],
		"native_size":[DisplayServer.window_get_size().x,DisplayServer.window_get_size().y]}))
	root.size = Vector2i(1280,800)
	await frames()
	finish()

func finish() -> void:
	var result: Dictionary = {"suite":"native-rendered-client","status":"PASS" if failures.is_empty() else "FAIL",
		"checks":checks,"failures":failures,"captures":captures,"engine":Engine.get_version_info().string,
		"renderer":"Compatibility / native desktop; not Android or browser performance"}
	var file := FileAccess.open(destination.path_join("visual-report.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result,"  "))
	file.close()
	print("PV_RESULT " + JSON.stringify(result))
	quit(0 if failures.is_empty() else 1)
