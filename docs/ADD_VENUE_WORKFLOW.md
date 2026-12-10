# Add a New Venue Page (`bounce_viewer`)

## Quick Start (Automated)
Place `<venue_name>.ply` and `cam.txt` (`position` and `clip` `min=` / `max=`) under `assets/<venue_name>/`, then run:
```bat
add-venue.bat <venue_name>
```
This runs [add-venue.py](file:///E:/Bounce/_dev/bounce_viewer/scripts/add-venue.py) end-to-end: streamed LODs, 50%-reduced voxel collision mesh (deleting `temp_collision.ply`, `scene.voxel.json`, `scene.voxel.bin`), `2M`-tri decimation & `Y <= slice_y` slicing, `src/<venue_name>.js` (`target: [0, 0, 0]` + auto-fitted `topOrtho`), `<venue_name>.html`, `vite.config.js`, `index.html`, and `npm run build`.

---

Use this manual reference whenever inspecting or adjusting individual steps under `assets/<venue_name>/`:
- `<venue_name>.ply` (already positioned, rotated, and scaled in world space)
- `cam.txt` (`position` and `clip` `min=` / `max=`; `target` defaults to `[0, 0, 0]`)

## 1. Convert `.ply` to Streamed LODs
```powershell
New-Item -ItemType Directory -Force "public\assets\<venue_name>\lod" | Out-Null
splat-transform "assets\<venue_name>\<venue_name>.ply" "public\assets\<venue_name>\lod\lod-meta.json" -w
```

## 2. Generate `scene.collision.glb` from `.ply`
For large 10M-splat venues that hit Windows D3D12 TDR (`DXGI_ERROR_DEVICE_HUNG`), reduce the `.ply` by 50% first, generate `scene.collision.glb`, then delete `temp_collision.ply` (keeping `scene.collision.glb`):
```powershell
splat-transform -w "assets\<venue_name>\<venue_name>.ply" -d 50% "assets\<venue_name>\temp_collision.ply"
splat-transform -w -g 1 --voxel-size 0.07 --seed-pos "0,1,0" --voxel-floor-fill 3 --collision-mesh smooth "assets\<venue_name>\temp_collision.ply" "assets\<venue_name>\scene.voxel.json"
Remove-Item -Force "assets\<venue_name>\temp_collision.ply", "assets\<venue_name>\scene.voxel.json", "assets\<venue_name>\scene.voxel.bin"
```
This outputs `assets\<venue_name>\scene.collision.glb` (pre-aligned in world space — no transform needed).

## 3. Decimate & Slice `scene.collision.glb`
Using `trimesh` (`5.2.2` + `fast-simplification` + `shapely`):
1. Load `assets/<venue_name>/scene.collision.glb` (do **not** apply any transform).
2. Decimate to **`2,000,000` tris** (`simplify_quadric_decimation(face_count=2000000)`).
3. Compute the slice height from `cam.txt` `clip` (`min`, `max`):
   - `mid = (min + max) / 2`
   - `slice_y = (min + mid) / 2` (25% up from `min` to `max`, e.g. `4.0` when `min=2.0`, `max=10`)
4. Slice and keep everything **below** `slice_y` (`slice_plane([0, slice_y, 0], [0, -1, 0])`).
5. Export to `public/assets/<venue_name>/<venue_name>.collision.glb`.

```python
import os, trimesh

venue = '<venue_name>'
clip_min, clip_max = 2.0, 10.0  # from cam.txt
slice_y = (clip_min + (clip_min + clip_max) / 2) / 2

src = f'assets/{venue}/scene.collision.glb'
dst = f'public/assets/{venue}/{venue}.collision.glb'
os.makedirs(os.path.dirname(dst), exist_ok=True)

mesh = trimesh.load(src, force='scene').to_mesh()
dec = mesh.simplify_quadric_decimation(face_count=2000000)
dec = dec.slice_plane([0, slice_y, 0], [0, -1, 0])
dec.export(dst)
```

## 4. Create Page Script (`src/<venue_name>.js`)
Call `initViewerPage(...)` from `./viewer-page.js`:
- `contentUrl: './assets/<venue_name>/lod/lod-meta.json'`
- `collisionUrl: './assets/<venue_name>/<venue_name>.collision.glb'`
- `splatTransform: null` (PLY already has correct position/rotation/scale)
- `camera`: `{ position, target, fov: 85 }` from `cam.txt`
- `topOrtho`: `{ position, target, fov: 85, orthoHeight, zoomBaseY, defaultClipHeight }` (`defaultClipHeight` inside `[clip_min, clip_max]`, e.g. just above camera Y)
- `screenshotPrefix: '<venue_name>'`

## 5. Create HTML (`<venue_name>.html`) & Register in Build
1. Copy `test.html` to `<venue_name>.html`:
   - Set `<title><venue_name></title>`
   - Set `#clip-slider` `min`, `max`, `value` from `cam.txt` `clip` (`min=` / `max=`)
   - Point `<script type="module" src="./src/<venue_name>.js"></script>`
2. Add `<venue_name>: resolve(__dirname, '<venue_name>.html')` to `vite.config.js` `build.rollupOptions.input`.
3. Add a launch button for `./<venue_name>.html` in `index.html`.

## 6. Verify Locally
```powershell
npm run build
npm run dev
```
Open `http://localhost:5173/<venue_name>.html` and verify:
- Camera matches `cam.txt` and navigation is turntable (`orbit`)
- Wireframe (`1`) aligns with the splat and stops at `slice_y`
- Measure (`M`), Height slider, Top Ortho (`T`), and Screenshot work
- Keep local unless asked to commit/push
