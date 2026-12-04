extends Control
## Bounded connected client: streamed terrain meshes/colliders, calibration models.
const Geometry = preload("res://scripts/terrain_geometry.gd")
const TerrainView = preload("res://scripts/terrain_view.gd")
const Network = preload("res://scripts/network_client.gd")

var net = Network.new()
var terrain_view = TerrainView.new()
var config: Dictionary = {}
var world: Dictionary = {}
var actor: String = "alice"
var connected: bool = false
var polling: bool = false
var command_busy: bool = false
var camera_turn: int = 0
var camera_size: float = 22.0
var follow: bool = true
var inspection_target := Vector2(125.5, 125.5)
var inspection_index: int = -1
var view_ready: bool = false
var camera_waiting: bool = false
var terrain_min: float = 0.0
var terrain_max: float = 0.0
const PREFETCH_METERS: float = 12.0
var held_direction := Vector2.ZERO
var stage := Node3D.new()
var viewport := SubViewport.new()
var view_container := SubViewportContainer.new()
var camera := Camera3D.new()
var camera_probe := Camera3D.new()
var avatars: Dictionary = {}
var imported_assets: Dictionary = {}
var survey := MeshInstance3D.new()
var selected_corner := Node3D.new()
var crate := Node3D.new()
var terrain_fingerprint: int = 0
var status := Label.new()
var details := Label.new()
var message := Label.new()
var login_row := HFlowContainer.new()
var server_field := LineEdit.new()
var actor_field := OptionButton.new()
var key_field := LineEdit.new()
var action_buttons: Array[Button] = []
var actions_row := HFlowContainer.new()
var movement_row := HFlowContainer.new()
var ui_margin := MarginContainer.new()
var footer_scroll := ScrollContainer.new()
var header_panel: Control
var footer_panel: Control
var ui_scale: float = 1.0

func _ready() -> void:
	add_child(net)
	_build_ui()
	_configure_native_ui()
	get_window().size_changed.connect(_configure_native_ui)
	_build_stage()
	var poll := Timer.new()
	poll.wait_time = 0.25
	poll.timeout.connect(_refresh)
	add_child(poll)
	poll.start()
	var movement := Timer.new()
	movement.wait_time = 0.12
	movement.timeout.connect(_move_tick)
	add_child(movement)
	movement.start()
	_load_launch_config()

func _panel(parent: Node, margin: int = 12) -> VBoxContainer:
	var panel := PanelContainer.new()
	panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var style := StyleBoxFlat.new()
	style.bg_color = Color("202d2c")
	style.corner_radius_top_left = 8
	style.corner_radius_top_right = 8
	style.corner_radius_bottom_left = 8
	style.corner_radius_bottom_right = 8
	panel.add_theme_stylebox_override("panel", style)
	parent.add_child(panel)
	var inset := MarginContainer.new()
	for edge in ["left", "right", "top", "bottom"]:
		inset.add_theme_constant_override("margin_" + edge, margin)
	panel.add_child(inset)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 7)
	inset.add_child(column)
	return column

func _button(parent: Node, title: String, action: Callable, authoritative: bool = false) -> Button:
	var button := Button.new()
	button.text = title
	button.custom_minimum_size = Vector2(0, 42)
	button.focus_mode = Control.FOCUS_NONE
	button.pressed.connect(action)
	parent.add_child(button)
	if authoritative:
		action_buttons.append(button)
		button.disabled = true
	return button

func _build_ui() -> void:
	var theme := Theme.new()
	theme.default_font_size = 16
	self.theme = theme
	var backdrop := ColorRect.new()
	backdrop.color = Color("131e1d")
	backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(backdrop)
	var margin: MarginContainer = ui_margin
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for edge in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + edge, 12)
	add_child(margin)
	var layout := VBoxContainer.new()
	layout.add_theme_constant_override("separation", 10)
	margin.add_child(layout)
	var header: VBoxContainer = _panel(layout)
	header_panel = header.get_parent().get_parent()
	var title := Label.new()
	title.text = "POCKET VENTURES  /  TERRAIN LAB"
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	title.add_theme_font_size_override("font_size", 23)
	header.add_child(title)
	status.text = "Connect to the local test world"
	status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	status.add_theme_color_override("font_color", Color("a6cfbd"))
	header.add_child(status)
	header.add_child(login_row)
	server_field.text = "http://127.0.0.1:8094"
	server_field.custom_minimum_size.x = 230
	login_row.add_child(server_field)
	actor_field.add_item("Tester A · Alice")
	actor_field.add_item("Tester B · Bob")
	actor_field.add_item("Visitor")
	login_row.add_child(actor_field)
	key_field.placeholder_text = "Development access key"
	key_field.secret = true
	key_field.custom_minimum_size.x = 230
	login_row.add_child(key_field)
	_button(login_row, "Connect", _manual_connect)
	view_container.stretch = true
	view_container.stretch_shrink = 2
	view_container.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	view_container.size_flags_vertical = Control.SIZE_EXPAND_FILL
	view_container.custom_minimum_size.y = 170
	view_container.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layout.add_child(view_container)
	viewport.size = Vector2i(640, 320)
	viewport.own_world_3d = true
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	viewport.handle_input_locally = false
	view_container.add_child(viewport)
	footer_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	footer_scroll.scroll_started.connect(func(): held_direction = Vector2.ZERO)
	layout.add_child(footer_scroll)
	var footer: VBoxContainer = _panel(footer_scroll)
	footer_panel = footer.get_parent().get_parent()
	details.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	details.text = "4 m cells · 32 × 32 cells per chunk · 1.75 m reference people"
	footer.add_child(details)
	var actions: HFlowContainer = actions_row
	footer.add_child(actions)
	actions.hide()
	_button(actions, "Raise corner  +10 cm", func(): _earthwork(100), true)
	_button(actions, "Lower corner  −10 cm", func(): _earthwork(-100), true)
	_button(actions, "Rotate crate", _rotate_crate, true)
	_button(actions, "Turn view", rotate_camera)
	_button(actions, "Zoom +", func(): camera_size = maxf(12, camera_size - 3))
	_button(actions, "Zoom −", func(): camera_size = minf(40, camera_size + 3))
	_button(actions, "Follow / overview", func(): follow = not follow)
	_button(actions, "Inspect next chunk", inspect_next_chunk)
	_button(actions, "Survey", func(): survey.visible = not survey.visible)
	var movement: HFlowContainer = movement_row
	footer.add_child(movement)
	movement.hide()
	for item in [["Walk ↖", Vector2(-1, 0)], ["Walk ↗", Vector2(0, -1)], ["Walk ↙", Vector2(0, 1)], ["Walk ↘", Vector2(1, 0)]]:
		var button := Button.new()
		button.text = item[0]
		button.custom_minimum_size = Vector2(100, 42)
		button.focus_mode = Control.FOCUS_NONE
		var direction: Vector2 = item[1]
		button.button_down.connect(func(): held_direction = direction)
		button.button_up.connect(func(): held_direction = Vector2.ZERO)
		movement.add_child(button)
	message.text = "Engineering trial · candidate art and test dimensions · WASD or hold Walk"
	message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	message.add_theme_font_size_override("font_size", 14)
	message.add_theme_color_override("font_color", Color("b6bfb5"))
	footer.add_child(message)

func _build_stage() -> void:
	viewport.add_child(stage)
	stage.add_child(terrain_view)
	# Show the stage after its initial camera footprint is ready.
	stage.hide()
	terrain_view.set_interest([])
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("263b34")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("dce5d7")
	environment.ambient_light_energy = 0.28
	var atmosphere := WorldEnvironment.new()
	atmosphere.environment = environment
	stage.add_child(atmosphere)
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-55, -35, 0)
	light.light_energy = 0.65
	light.shadow_enabled = true
	stage.add_child(light)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.near = 0.1
	camera.far = 600.0
	stage.add_child(camera)
	camera.current = true
	camera_probe.projection = Camera3D.PROJECTION_ORTHOGONAL
	stage.add_child(camera_probe)
	camera_probe.current = false
	stage.add_child(survey)
	stage.add_child(selected_corner)
	_cube(selected_corner, Vector3(0, 0.08, 0), Vector3(.22, .16, .22), Color("eac079"))
	stage.add_child(crate)
	_cube(crate, Vector3(0, .45, 0), Vector3(1, .9, 1), Color("946938"))
	_cube(crate, Vector3(0, .85, 0), Vector3(1.04, .12, 1.04), Color("573f29"))
	for identity in ["alice", "bob", "visitor"]:
		var root := Node3D.new()
		var coat: Color = {"alice": Color("c6aa63"), "bob": Color("668eac"), "visitor": Color("a0a095")}[identity]
		_cube(root, Vector3(-.12, .11, 0), Vector3(.19, .22, .32), Color("332d28"))
		_cube(root, Vector3(.12, .11, 0), Vector3(.19, .22, .32), Color("332d28"))
		_cube(root, Vector3(0, .53, 0), Vector3(.36, .62, .24), Color("404b48"))
		_cube(root, Vector3(0, 1.10, 0), Vector3(.46, .52, .29), coat)
		_cube(root, Vector3(0, 1.385, 0), Vector3(.14, .05, .14), Color("c39872"))
		_cube(root, Vector3(0, 1.575, 0), Vector3(.32, .35, .30), Color("c39872"))
		_cube(root, Vector3(-.30, 1.06, 0), Vector3(.13, .52, .20), coat)
		_cube(root, Vector3(.30, 1.06, 0), Vector3(.13, .52, .20), coat)
		var label := Label3D.new()
		label.text = identity.capitalize()
		label.position.y = 2.05
		label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		label.font_size = 32
		label.pixel_size = .008
		root.add_child(label)
		stage.add_child(root)
		avatars[identity] = root
	_update_camera()

func _cube(parent: Node3D, position_m: Vector3, size_m: Vector3, color: Color) -> void:
	var mesh := BoxMesh.new()
	mesh.size = size_m
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.position = position_m
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 1.0
	instance.material_override = material
	parent.add_child(instance)

func _load_launch_config() -> void:
	var path: String = ProjectSettings.globalize_path("res://").path_join("../data/godot-trial/local-session.json").simplify_path()
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--config="):
			path = argument.trim_prefix("--config=")
		if argument.begins_with("--actor="):
			actor = argument.trim_prefix("--actor=")
	if FileAccess.file_exists(path):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
		if parsed is Dictionary:
			config = parsed
			actor_field.select(["alice", "bob", "visitor"].find(actor))
			server_field.text = str(config.get("server", server_field.text))
			key_field.text = str(config.get("keys", {}).get(actor, ""))
			_manual_connect()

func _manual_connect() -> void:
	connected = false
	_update_buttons()
	actor = ["alice", "bob", "visitor"][actor_field.selected]
	net.configure(server_field.text, actor, str(config.get("state_dir", "user://")))
	status.text = "Connecting…"
	var result: Dictionary = await net.login(key_field.text)
	if result.has("token"):
		login_row.hide()
		await _refresh()
	else:
		status.text = "Connection failed · " + str(result.get("code", "UNKNOWN"))
		login_row.show()
		_update_buttons()

func _refresh() -> void:
	if polling or net.token.is_empty():
		return
	polling = true
	if not net.pending.is_empty() and not command_busy:
		var receipt: Dictionary = await net.retry_pending()
		if not receipt.get("transport_error", false):
			message.text = "Recovered pending action · " + ("confirmed" if receipt.get("ok", false) else str(receipt.get("code")))
	var result: Dictionary = await net.request("world")
	if result.has("world"):
		connected = true
		var incoming: Dictionary = result["world"]
		if world.is_empty() or int(incoming.version) >= int(world.version):
			_accept_world(incoming)
	else:
		connected = false
		status.text = "Disconnected · server state is retained · retrying"
		if net.token.is_empty():
			login_row.show()
	_update_buttons()
	polling = false

func _accept_world(incoming: Dictionary) -> void:
	world = incoming
	terrain_view.update_world(world)
	var terrain: Dictionary = world.terrain
	for identity in avatars:
		var person: Dictionary = world.characters[identity]
		avatars[identity].position = Geometry.to_godot(person.x, person.y, person.z)
		avatars[identity].rotation.y = int(person.facing) * PI / 2.0
	var object: Dictionary = world.objects.crate
	crate.position = Geometry.to_godot(object.x, object.y, Geometry.surface(terrain, object.x, object.y))
	crate.rotation.y = int(object.orientation) * PI / 2.0
	selected_corner.position = Geometry.to_godot(128, 128, Geometry.corner_height(terrain, 32, 32))
	if imported_assets.is_empty():
		for asset in world.get("previewAssets", []):
			var file: String = "res://assets/trial/" + str(asset.kind) + ".glb"
			var packed: PackedScene = load(file)
			if packed == null:
				message.text = "Asset missing: " + file
				continue
			var instance: Node3D = packed.instantiate()
			instance.position = Geometry.to_godot(asset.x, asset.y, Geometry.surface(terrain, asset.x, asset.y))
			instance.rotation.y = int(asset.orientation) * PI / 2.0
			stage.add_child(instance)
			imported_assets[asset.id] = instance
	var fingerprint: int = hash(terrain)
	if fingerprint != terrain_fingerprint:
		_update_survey(terrain)
		terrain_fingerprint = fingerprint
		terrain_min = 0.0
		terrain_max = 0.0
		for height in terrain.values():
			terrain_min = minf(terrain_min, float(height) / 1000.0)
			terrain_max = maxf(terrain_max, float(height) / 1000.0)
	status.text = "%s connected · shared world v%d · corner (32,32): %d mm" % [actor.capitalize(), int(world.version), int(terrain.get("32,32", 0))]
	_update_details()

func _update_details() -> void:
	if world.is_empty():
		return
	details.text = "4 m cells · %d resident chunks · %d preparing · soil %d · prepare %.1f ms · publish %.1f ms%s" % [terrain_view.chunks.size(), terrain_view.jobs.size() + terrain_view.staged.size(), int(world.inventories[actor].soil), terrain_view.last_stage_ms, terrain_view.last_rebuild_ms, " · preparing view…" if camera_waiting else ""]

func _update_survey(terrain: Dictionary) -> void:
	var vertices := PackedVector3Array()
	var colors := PackedColorArray()
	for ty in range(28, 36):
		for tx in range(28, 36):
			var corners: Array[Vector3] = Geometry.tile_corners(terrain, tx, ty)
			for edge in range(4):
				vertices.append(corners[edge] + Vector3.UP * .018)
				vertices.append(corners[(edge + 1) % 4] + Vector3.UP * .018)
				var highlighted: bool = tx in [31, 32] and ty in [31, 32]
				var color: Color = Color("e7c586") if highlighted else Color("344e3b")
				colors.append_array(PackedColorArray([color, color]))
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_COLOR] = colors
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_LINES, arrays)
	survey.mesh = mesh
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	survey.material_override = material

func _update_buttons() -> void:
	var show_tools: bool = not world.is_empty() and not login_row.visible
	actions_row.visible = show_tools
	movement_row.visible = show_tools
	for button in action_buttons:
		button.disabled = not connected or not view_ready or command_busy or not net.pending.is_empty()

func _send(command: Dictionary) -> Dictionary:
	if not connected or command_busy:
		return {"ok": false, "code": "CLIENT_BUSY"}
	command_busy = true
	_update_buttons()
	var result: Dictionary = await net.command(command)
	message.text = "Server confirmed action" if result.get("ok", false) else "Server response · " + str(result.get("code", "UNKNOWN"))
	if result.get("transport_error", false):
		connected = false
		message.text = "Connection interrupted · exact pending action retained for retry"
	command_busy = false
	await _refresh()
	_update_buttons()
	return result

func _earthwork(delta: int) -> Dictionary:
	if world.is_empty():
		return {"ok": false, "code": "NOT_CONNECTED"}
	return await _send({"type": "earthwork", "cx": 32, "cy": 32, "delta": delta, "expectedVersion": int(world.version)})

func _rotate_crate() -> void:
	if not world.is_empty():
		await _send({"type": "rotate", "object": "crate", "expectedVersion": int(world.objects.crate.version)})

func rotate_camera() -> void:
	camera_turn = (camera_turn + 1) % 4
	_update_camera()

func _process(_delta: float) -> void:
	_refresh_ui_layout()
	_update_camera()
	_update_details()

func _configure_native_ui() -> void:
	if OS.has_feature("android"):
		var density: float = maxf(1.0,float(DisplayServer.screen_get_dpi())/160.0)
		var safe: Rect2i = DisplayServer.get_display_safe_area()
		safe.position -= DisplayServer.window_get_position()
		configure_ui_for_density(density,safe)

func configure_ui_for_density(density: float, safe: Rect2i = Rect2i()) -> void:
	# Logical UI pixels stay readable; the 3D viewport retains its separate low resolution.
	var window: Window = get_window()
	ui_scale = clampf(density,1.0,maxf(1.0,float(window.size.x)/320.0))
	window.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	window.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_IGNORE
	var logical := Vector2i(roundi(window.size.x/ui_scale),roundi(window.size.y/ui_scale))
	if window.content_scale_size != logical:
		window.content_scale_size = logical
	var insets: Array[int] = [0,0,0,0]
	if safe.has_area():
		insets = [maxi(0,safe.position.x),maxi(0,safe.position.y),maxi(0,window.size.x-safe.end.x),maxi(0,window.size.y-safe.end.y)]
	for index in range(4):
		ui_margin.add_theme_constant_override("margin_"+["left","top","right","bottom"][index],12+ceili(insets[index]/ui_scale))

func _refresh_ui_layout() -> void:
	if header_panel == null or footer_panel == null:
		return
	var height: float = get_viewport_rect().size.y
	var scene_height: float = clampf(height*.23,90.0,170.0)
	view_container.custom_minimum_size.y = scene_height
	var insets: int = ui_margin.get_theme_constant("margin_top")+ui_margin.get_theme_constant("margin_bottom")
	var available: float = maxf(64.0,height-header_panel.get_combined_minimum_size().y-scene_height-insets-20.0)
	var desired: float = minf(footer_panel.get_combined_minimum_size().y,available)
	if absf(footer_scroll.custom_minimum_size.y-desired)>.5:
		footer_scroll.custom_minimum_size.y = desired

func inspect_next_chunk() -> void:
	inspection_index = (inspection_index + 1) % 4
	inspection_target = [Vector2(64, 64), Vector2(192, 64), Vector2(192, 192), Vector2(64, 192)][inspection_index]
	follow = false

func _camera_footprint(view: Camera3D) -> Rect2:
	# Bound the whole view at both extrema of the current heightmap, not just y=0.
	var extent := Vector2(viewport.size)
	var points: Array[Vector2] = []
	for screen in [Vector2.ZERO, Vector2(extent.x, 0), extent, Vector2(0, extent.y)]:
		var origin: Vector3 = view.project_ray_origin(screen)
		var direction: Vector3 = view.project_ray_normal(screen)
		for elevation in [terrain_min, terrain_max]:
			var ground: Vector3 = origin + direction * ((elevation - origin.y) / direction.y)
			points.append(Vector2(ground.x, -ground.z))
	var rectangle := Rect2(points[0], Vector2.ZERO)
	for point in points:
		rectangle = rectangle.expand(point)
	return rectangle.grow(Geometry.TILE)

func _update_camera() -> void:
	var target := Geometry.to_godot(inspection_target.x, inspection_target.y, 0.0)
	if follow and not world.is_empty():
		var person: Dictionary = world.characters[actor]
		target = Geometry.to_godot(person.x, person.y, person.z)
	var azimuth: float = PI / 4.0 + camera_turn * PI / 2.0
	# 45-degree azimuth, 30-degree elevation gives a 2:1 ground diamond.
	var offset := Vector3(cos(azimuth) * cos(PI / 6.0), sin(PI / 6.0), sin(azimuth) * cos(PI / 6.0)) * 60.0
	camera_probe.position = target + offset
	camera_probe.look_at(target)
	camera_probe.size = camera_size
	if world.is_empty():
		camera.transform = camera_probe.transform
		camera.size = camera_size
		return
	var proposed: Rect2 = _camera_footprint(camera_probe)
	var regions: Array[Rect2] = [proposed.grow(PREFETCH_METERS)]
	if view_ready:
		regions.append(_camera_footprint(camera))
	terrain_view.set_interest(regions)
	camera_waiting = not terrain_view.region_ready(proposed)
	if not camera_waiting:
		camera.transform = camera_probe.transform
		camera.size = camera_size
		stage.show()
		if not view_ready:
			view_ready = true
			_update_buttons()
		terrain_view.set_interest([proposed.grow(PREFETCH_METERS)])

func _move_tick() -> void:
	if not connected or not view_ready or camera_waiting or command_busy or world.is_empty() or not net.pending.is_empty():
		return
	var direction: Vector2 = held_direction
	if Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP):
		direction.y -= 1
	if Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN):
		direction.y += 1
	if Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT):
		direction.x -= 1
	if Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT):
		direction.x += 1
	if direction.length_squared() < .01:
		return
	direction = direction.normalized().rotated(camera_turn * PI / 2.0) * .30
	var person: Dictionary = world.characters[actor]
	await _send({"type": "move", "x": float(person.x) + direction.x, "y": float(person.y) + direction.y})

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		held_direction = Vector2.ZERO
