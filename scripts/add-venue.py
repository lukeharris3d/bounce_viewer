import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

import trimesh


ROOT = Path(__file__).resolve().parent.parent


def run(cmd: str) -> None:
    print(f"\n> {cmd}", flush=True)
    subprocess.run(cmd, cwd=ROOT, shell=True, check=True)


def parse_cam_txt(path: Path):
    text = path.read_text(encoding="utf-8")
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    def find_vec(label: str, required: bool = True):
        for i, ln in enumerate(lines):
            if ln.lower() == label.lower() and i + 1 < len(lines):
                nums = [float(x) for x in re.findall(r"[-+]?\d*\.?\d+", lines[i + 1])]
                if len(nums) == 3:
                    return nums
        if not required:
            return [0, 0, 0]
        raise ValueError(f"Could not parse '{label}' from {path}")

    pos = find_vec("position", required=True)
    target = find_vec("target", required=False)

    min_m = re.search(r"min\s*=\s*([-+]?\d*\.?\d+)", text, re.IGNORECASE)
    max_m = re.search(r"max\s*=\s*([-+]?\d*\.?\d+)", text, re.IGNORECASE)
    if not min_m or not max_m:
        raise ValueError(f"Could not parse clip min=/max= from {path}")

    clip_min = float(min_m.group(1))
    clip_max = float(max_m.group(1))
    return pos, target, clip_min, clip_max


def format_num(val: float) -> str:
    return f"{val:g}"


def display_venue_name(venue: str) -> tuple[str, str]:
    if "_" in venue:
        prefix, raw_name = venue.split("_", 1)
    else:
        prefix, raw_name = "other", venue
    # Split CamelCase and capitalize first letter of each word
    spaced = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", raw_name).replace("_", " ")
    pretty = " ".join(w[:1].upper() + w[1:] for w in spaced.split())
    return prefix.lower(), pretty


def update_vite_config(venue: str) -> None:
    cfg_path = ROOT / "vite.config.js"
    text = cfg_path.read_text(encoding="utf-8")
    if re.search(rf"\b{re.escape(venue)}\s*:", text):
        print(f"vite.config.js already has {venue}")
        return

    entry = f"        {venue}: resolve(__dirname, '{venue}.html'),\n"
    updated = re.sub(
        r"(input:\s*\{[\s\S]*?)(\n\s*\},)",
        rf"\1\n{entry.rstrip()}\2",
        text,
        count=1,
    )
    if updated == text:
        raise RuntimeError("Could not insert entry into vite.config.js")
    cfg_path.write_text(updated, encoding="utf-8")
    print(f"Updated vite.config.js with {venue}")


def update_index_html(venue: str) -> None:
    index_path = ROOT / "index.html"
    text = index_path.read_text(encoding="utf-8")
    href = f"./{venue}.html"
    if href in text:
        print(f"index.html already has {href}")
        return

    prefix, label = display_venue_name(venue)
    cat_id = f"cat-{prefix}"
    cat_title = prefix.upper()

    btn_html = (
        f'              <a class="launch-btn" href="{href}">\n'
        f"                <span>{label}</span>\n"
        f'                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\n'
        f'                  <path d="M5 12h14" />\n'
        f'                  <path d="m12 5 7 7-7 7" />\n'
        f"                </svg>\n"
        f"              </a>"
    )

    sec_re = re.compile(
        rf'(<section class="venue-column" aria-labelledby="{re.escape(cat_id)}">[\s\S]*?<div class="actions">)([\s\S]*?)(</div>\s*</section>)'
    )
    m = sec_re.search(text)
    if m:
        inner = m.group(2)
        if '<p class="empty-note">' in inner:
            new_inner = "\n" + btn_html + "\n            "
        else:
            new_inner = inner.rstrip() + "\n" + btn_html + "\n            "
        updated = text[: m.start(2)] + new_inner + text[m.end(2) :]
    else:
        new_section = (
            f'          <section class="venue-column" aria-labelledby="{cat_id}">\n'
            f'            <h3 id="{cat_id}" class="category-title">{cat_title}</h3>\n'
            f'            <div class="actions">\n'
            f"{btn_html}\n"
            f"            </div>\n"
            f"          </section>\n"
        )
        updated = text.replace(
            "        </div>\n      </div>\n    </main>",
            f"{new_section}        </div>\n      </div>\n    </main>",
            1,
        )

    index_path.write_text(updated, encoding="utf-8")
    print(f"Updated index.html with {cat_title} -> {label}")


def main():
    parser = argparse.ArgumentParser(description="Add a new Bounce venue end-to-end.")
    parser.add_argument("venue", help="Venue folder name under assets/ (e.g. vic_Blackburn)")
    parser.add_argument("--skip-lod", action="store_true", help="Skip LOD generation")
    parser.add_argument("--skip-collision", action="store_true", help="Skip voxel collision generation")
    parser.add_argument("--skip-decimate", action="store_true", help="Skip trimesh decimate & slice")
    args = parser.parse_args()

    venue = args.venue.strip().strip("/\\")
    venue_dir = ROOT / "assets" / venue
    ply_path = venue_dir / f"{venue}.ply"
    cam_path = venue_dir / "cam.txt"

    if not ply_path.exists():
        sys.exit(f"Missing PLY: {ply_path}")
    if not cam_path.exists():
        sys.exit(f"Missing cam.txt: {cam_path}")

    pos, target, clip_min, clip_max = parse_cam_txt(cam_path)
    slice_y = (clip_min + (clip_min + clip_max) / 2.0) / 2.0
    default_clip_height = min(clip_max, max(clip_min, round(pos[1] + 0.5, 2)))
    print(f"Venue: {venue}")
    print(f"  position={pos}, target={target}, clip=[{clip_min}, {clip_max}], slice_y={slice_y}")

    # 1. Streamed LODs
    lod_dir = ROOT / "public" / "assets" / venue / "lod"
    lod_dir.mkdir(parents=True, exist_ok=True)
    if not args.skip_lod:
        run(f'splat-transform "{ply_path}" "{lod_dir / "lod-meta.json"}" -w')

    # 2. Voxel collision mesh (with 50% pre-decimation for D3D12 TDR safety)
    scene_glb = venue_dir / "scene.collision.glb"
    temp_ply = venue_dir / "temp_collision.ply"
    voxel_json = venue_dir / "scene.voxel.json"
    voxel_bin = venue_dir / "scene.voxel.bin"

    if not args.skip_collision:
        try:
            run(f'splat-transform -w "{ply_path}" -d 50% "{temp_ply}"')
            run(
                f'splat-transform -w -g 1 --voxel-size 0.07 --seed-pos "0,1,0" '
                f'--voxel-floor-fill 3 --collision-mesh smooth "{temp_ply}" "{voxel_json}"'
            )
        finally:
            for f in (temp_ply, voxel_json, voxel_bin):
                if f.exists():
                    f.unlink()
                    print(f"Deleted {f.name}")

    # 3. Decimate to 2M tris & slice below slice_y
    dst_glb = ROOT / "public" / "assets" / venue / f"{venue}.collision.glb"
    dst_glb.parent.mkdir(parents=True, exist_ok=True)
    ortho_cx, ortho_cz, ortho_height = target[0], target[2], 45
    if not args.skip_decimate:
        print(f"\nLoading {scene_glb} for decimation & slicing...", flush=True)
        mesh = trimesh.load(scene_glb, force="scene").to_mesh()
        dec = mesh.simplify_quadric_decimation(face_count=2000000)
        print(f"Decimated: {len(dec.vertices)} verts, {len(dec.faces)} faces")
        dec = dec.slice_plane([0, slice_y, 0], [0, -1, 0])
        print(f"Sliced (Y <= {slice_y}): {len(dec.vertices)} verts, {len(dec.faces)} faces")
        dec.export(dst_glb)
        print(f"Exported {dst_glb} ({dst_glb.stat().st_size} bytes)")
        b = dec.bounds
        ortho_cx = round(float((b[0][0] + b[1][0]) / 2.0), 2)
        ortho_cz = round(float((b[0][2] + b[1][2]) / 2.0), 2)
        size_x = float(b[1][0] - b[0][0])
        size_z = float(b[1][2] - b[0][2])
        ortho_height = max(25, round(max(size_z, size_x / 1.5) * 1.1))
    elif dst_glb.exists():
        b = trimesh.load(dst_glb, force="scene").to_mesh().bounds
        ortho_cx = round(float((b[0][0] + b[1][0]) / 2.0), 2)
        ortho_cz = round(float((b[0][2] + b[1][2]) / 2.0), 2)
        size_x = float(b[1][0] - b[0][0])
        size_z = float(b[1][2] - b[0][2])
        ortho_height = max(25, round(max(size_z, size_x / 1.5) * 1.1))

    # 4. Write src/<venue>.js
    js_path = ROOT / "src" / f"{venue}.js"
    js_content = f"""import {{ initViewerPage }} from './viewer-page.js';

initViewerPage({{
  contentUrl: './assets/{venue}/lod/lod-meta.json',
  collisionUrl: './assets/{venue}/{venue}.collision.glb',
  splatTransform: null,
  camera: {{
    position: [{pos[0]}, {pos[1]}, {pos[2]}],
    target: [0, 0, 0],
    fov: 85,
  }},
  topOrtho: {{
    position: [{ortho_cx}, 45.0, {ortho_cz}],
    target: [{ortho_cx}, 0, {ortho_cz}],
    fov: 85,
    orthoHeight: {ortho_height},
    zoomBaseY: 0,
    defaultClipHeight: {default_clip_height},
  }},
  screenshotPrefix: '{venue}',
}});
"""
    js_path.write_text(js_content, encoding="utf-8")
    print(f"Wrote {js_path}")

    # 5. Write <venue>.html from wa_OsbornePark.html template
    template_html = (ROOT / "wa_OsbornePark.html").read_text(encoding="utf-8")
    cmin = format_num(clip_min)
    cmax = format_num(clip_max)
    html_content = template_html.replace("<title>wa_OsbornePark</title>", f"<title>{venue}</title>")
    html_content = html_content.replace("./src/wa_OsbornePark.js", f"./src/{venue}.js")
    html_content = re.sub(
        r'(<input id="clip-slider"[^>]*?)\s+min="[^"]*"\s+max="[^"]*"(\s+step="[^"]*")\s+value="[^"]*"',
        rf'\1 min="{cmin}" max="{cmax}"\2 value="{cmax}"',
        html_content,
        count=1,
    )
    html_path = ROOT / f"{venue}.html"
    html_path.write_text(html_content, encoding="utf-8")
    print(f"Wrote {html_path}")

    # 6. Register in vite.config.js & index.html, then build
    update_vite_config(venue)
    update_index_html(venue)
    run("npm run build")
    print(f"\nDone! Open http://localhost:5173/{venue}.html")


if __name__ == "__main__":
    main()
