extends Node
## Engine-neutral HTTP adapter. No SceneMultiplayer wire protocol.
## An uncertain command retains its exact identity until a definitive receipt.
var base_url: String = ""
var actor: String = ""
var token: String = ""
var pending: Dictionary = {}
var outbox_path: String = ""

func configure(url: String, identity: String, state_dir: String = "user://") -> void:
	token = ""
	pending = {}
	base_url = url.trim_suffix("/")
	actor = identity
	outbox_path = state_dir.path_join("outbox_%s_%s.json" % [base_url.sha256_text().substr(0, 12), actor])
	if FileAccess.file_exists(outbox_path):
		var saved: Variant = JSON.parse_string(FileAccess.get_file_as_string(outbox_path))
		if saved is Dictionary and saved.get("actor") == actor and saved.get("server") == base_url and saved.get("command") is Dictionary:
			pending = saved.get("command", {})

func request(endpoint: String, data: Variant = null) -> Dictionary:
	var http := HTTPRequest.new()
	http.timeout = 2.0
	add_child(http)
	var headers := PackedStringArray(["Content-Type: application/json"])
	if not token.is_empty():
		headers.append("Authorization: Bearer " + token)
	var method: int = HTTPClient.METHOD_GET if data == null else HTTPClient.METHOD_POST
	var body: String = "" if data == null else JSON.stringify(data)
	var error: int = http.request(base_url + "/api/v1/" + endpoint, headers, method, body)
	if error != OK:
		http.queue_free()
		return {"ok": false, "code": "NETWORK", "transport_error": true}
	var response: Array = await http.request_completed
	http.queue_free()
	if response[0] != HTTPRequest.RESULT_SUCCESS:
		return {"ok": false, "code": "NETWORK", "transport_error": true}
	if int(response[1]) >= 500:
		return {"ok": false, "code": "SERVER_UNAVAILABLE", "transport_error": true}
	var parsed: Variant = JSON.parse_string((response[3] as PackedByteArray).get_string_from_utf8())
	if not parsed is Dictionary:
		return {"ok": false, "code": "INVALID_RESPONSE", "transport_error": true}
	if int(response[1]) == 401:
		token = ""
	parsed["_http_status"] = int(response[1])
	return parsed

func login(key: String) -> Dictionary:
	var result: Dictionary = await request("session", {"actor": actor, "key": key})
	if result.has("token"):
		token = str(result["token"])
	return result

func command(input: Dictionary) -> Dictionary:
	if not pending.is_empty():
		return {"ok": false, "code": "PENDING_COMMAND"}
	if token.is_empty():
		return {"ok": false, "code": "UNAUTHENTICATED"}
	pending = input.duplicate(true)
	pending["protocol"] = 1
	if not pending.has("requestId"):
		pending["requestId"] = Crypto.new().generate_random_bytes(16).hex_encode()
	if not _save_outbox():
		pending = {}
		return {"ok": false, "code": "OUTBOX_WRITE_FAILED"}
	return await retry_pending()

func retry_pending() -> Dictionary:
	if pending.is_empty():
		return {"ok": false, "code": "NO_PENDING_COMMAND"}
	if token.is_empty():
		return {"ok": false, "code": "UNAUTHENTICATED"}
	var result: Dictionary = await request("command", pending)
	if not result.get("transport_error", false) and typeof(result.get("ok")) != TYPE_BOOL:
		return {"ok": false, "code": "INVALID_RECEIPT", "transport_error": true}
	if not result.get("transport_error", false) and result.has("ok") and result.get("code") != "UNAUTHENTICATED":
		pending = {}
		if FileAccess.file_exists(outbox_path):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(outbox_path))
	return result

func _save_outbox() -> bool:
	var file := FileAccess.open(outbox_path + ".tmp", FileAccess.WRITE)
	if file == null:
		return false
	file.store_string(JSON.stringify({"actor": actor, "server": base_url, "command": pending}))
	file.close()
	return DirAccess.rename_absolute(ProjectSettings.globalize_path(outbox_path + ".tmp"), ProjectSettings.globalize_path(outbox_path)) == OK
