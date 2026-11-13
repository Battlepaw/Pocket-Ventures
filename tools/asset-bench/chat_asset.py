"""Render one editable PV asset card copied from a Google Doc. Requires Pillow."""
import base64
import io
import json
import math
import pathlib
import sys
from PIL import Image

def render(text, destination):
    lines = [line.strip() for line in text.splitlines()]
    a = lines.index("BEGIN PV ASSET 1")
    b = lines.index("END PV ASSET", a)
    block = lines[a + 1:b]
    split = block.index("PIXELS")
    meta = json.loads("\n".join(block[:split]))
    rows = block[split + 1:]
    width, height = meta["canvas"]
    if not all(type(n) is int and 1 <= n <= 256 for n in (width, height)):
        raise ValueError("Invalid canvas")
    if len(rows) != height or any(len(row) != width for row in rows):
        raise ValueError("Row count or width differs from canvas")
    if meta["status"] != "candidate" or not all(isinstance(meta[k], str) and meta[k].strip() for k in ("id", "sourceRef", "sourceVersion")):
        raise ValueError("Candidate identity and provenance required")
    if len(meta["anchorPx"]) != 2 or not all(type(n) is int and 0 <= n < limit for n, limit in zip(meta["anchorPx"], (width, height))):
        raise ValueError("Anchor outside frame")
    if len(meta["worldSizeM"]) != 3 or not all(type(n) in (int, float) and math.isfinite(n) and n > 0 for n in meta["worldSizeM"]):
        raise ValueError("Positive physical dimensions required")
    if type(meta["orientation"]) is not int or meta["orientation"] not in range(4):
        raise ValueError("Invalid facing")
    palette = {k: bytes.fromhex(v) for k, v in meta["palette"].items()}
    if any(len(k) != 1 or len(v) != 4 for k, v in palette.items()):
        raise ValueError("Use one symbol per RGBA color")
    image = Image.frombytes("RGBA", (width, height), b"".join(palette[s] for row in rows for s in row))
    data = io.BytesIO()
    image.save(data, format="PNG")
    draft = {k: meta[k] for k in ("id", "sourceRef", "sourceVersion", "status", "anchorPx", "worldSizeM", "orientation")}
    draft.update(format="pv.asset-bench/1", png="data:image/png;base64," + base64.b64encode(data.getvalue()).decode(), preview={"ppm":16,"quadrant":0})
    destination.mkdir(parents=True, exist_ok=False)
    (destination / "sprite.png").write_bytes(data.getvalue())
    image.resize((width * 12, height * 12), Image.Resampling.NEAREST).save(destination / "preview.png")
    (destination / "editable-draft.json").write_text(json.dumps(draft))
if __name__ == "__main__":
    render(pathlib.Path(sys.argv[1]).read_text(), pathlib.Path(sys.argv[2]))
