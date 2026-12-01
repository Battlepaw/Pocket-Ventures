extends SceneTree
## Two real Godot processes use the same HTTP/outbox adapter as the playable client.
## Local inbox files are test-driver IPC, never a public game endpoint.
const Network = preload("res://scripts/network_client.gd")
var net = Network.new()
var inbox: String = ""
var config_path: String = ""
var actor: String = "alice"
var last_operation: String = ""

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--config="):
			config_path = argument.trim_prefix("--config=")
		if argument.begins_with("--actor="):
			actor = argument.trim_prefix("--actor=")
		if argument.begins_with("--inbox="):
			inbox = argument.trim_prefix("--inbox=")
	if not FileAccess.file_exists(config_path) or inbox.is_empty():
		push_error("Probe requires a local config and inbox")
		quit(2)
		return
	var config: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(config_path))
	root.add_child(net)
	net.configure(config.server, actor, config.state_dir)
	var login: Dictionary = await net.login(str(config.keys[actor]))
	if not login.has("token"):
		push_error("Probe login failed: " + str(login.get("code")))
		quit(2)
		return
	print("PV_PROBE_READY " + JSON.stringify({"actor":actor,"pending":not net.pending.is_empty()}))
	while true:
		if FileAccess.file_exists(inbox):
			var operation: Variant = JSON.parse_string(FileAccess.get_file_as_string(inbox))
			if operation is Dictionary and str(operation.get("id", "")) != last_operation:
				last_operation = str(operation.id)
				var response: Dictionary = {}
				match str(operation.kind):
					"world": response = await net.request("world")
					"command": response = await net.command(operation.command)
					"retry": response = await net.retry_pending()
					"pending": response = {"pending":net.pending}
					"raw": response = await net.request("command", operation.command)
					"quit":
						quit(0)
						return
					_: response = {"ok":false,"code":"UNKNOWN_TEST_OPERATION"}
				print("PV_PROBE " + JSON.stringify({"id":last_operation,"actor":actor,"response":response}))
		await create_timer(.03).timeout
