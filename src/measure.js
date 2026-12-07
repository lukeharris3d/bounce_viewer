import {
  BLEND_NORMAL,
  CULLFACE_NONE,
  Color,
  Entity,
  FUNC_LESSEQUAL,
  Mat4,
  Mesh,
  MeshInstance,
  PRIMITIVE_LINES,
  Quat,
  StandardMaterial,
  Vec3,
} from 'playcanvas';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_LEAF_TRIS = 12;
const CLICK_DRAG_THRESHOLD_PX = 5;

function readAccessorFloats(gltf, bin, accessorIndex) {
  const accessor = gltf.accessors[accessorIndex];
  const view = gltf.bufferViews[accessor.bufferView];
  const baseOffset = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const stride = view.byteStride || 12;
  const count = accessor.count;
  const out = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const off = baseOffset + i * stride;
    out[i * 3] = bin.getFloat32(off, true);
    out[i * 3 + 1] = bin.getFloat32(off + 4, true);
    out[i * 3 + 2] = bin.getFloat32(off + 8, true);
  }
  return out;
}

function readAccessorIndices(gltf, bin, accessorIndex) {
  const accessor = gltf.accessors[accessorIndex];
  const view = gltf.bufferViews[accessor.bufferView];
  const baseOffset = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const count = accessor.count;
  const out = new Uint32Array(count);

  if (accessor.componentType === 5123) {
    const stride = view.byteStride || 2;
    for (let i = 0; i < count; i++) out[i] = bin.getUint16(baseOffset + i * stride, true);
  } else if (accessor.componentType === 5125) {
    const stride = view.byteStride || 4;
    for (let i = 0; i < count; i++) out[i] = bin.getUint32(baseOffset + i * stride, true);
  } else if (accessor.componentType === 5121) {
    const stride = view.byteStride || 1;
    for (let i = 0; i < count; i++) out[i] = bin.getUint8(baseOffset + i * stride);
  } else {
    throw new Error(`Unsupported index componentType: ${accessor.componentType}`);
  }
  return out;
}

async function loadCollisionGeometry(_app, url, transform) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch collision GLB (${res.status})`);
  }

  const buffer = await res.arrayBuffer();
  const view = new DataView(buffer);
  if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) {
    throw new Error('Invalid GLB header.');
  }

  let offset = 12;
  let gltf = null;
  let binOffset = 0;
  let binLength = 0;

  while (offset + 8 <= view.byteLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataOffset = offset + 8;

    if (chunkType === 0x4e4f534a) {
      const jsonBytes = new Uint8Array(buffer, dataOffset, chunkLength);
      gltf = JSON.parse(new TextDecoder().decode(jsonBytes));
    } else if (chunkType === 0x004e4942) {
      binOffset = dataOffset;
      binLength = chunkLength;
    }

    offset = dataOffset + chunkLength;
  }

  if (!gltf || !binLength || !gltf.meshes?.length) {
    throw new Error('Collision GLB contains no mesh data.');
  }

  const bin = new DataView(buffer, binOffset, binLength);
  const allPositions = [];
  const allIndices = [];
  let vertexOffset = 0;

  for (const mesh of gltf.meshes) {
    for (const prim of mesh.primitives || []) {
      if (prim.mode !== undefined && prim.mode !== 4) continue; // TRIANGLES only
      const posAccessor = prim.attributes?.POSITION;
      if (posAccessor === undefined) continue;

      const pos = readAccessorFloats(gltf, bin, posAccessor);
      for (let i = 0; i < pos.length; i++) {
        allPositions.push(pos[i]);
      }

      const vertCount = pos.length / 3;
      if (prim.indices !== undefined) {
        const idx = readAccessorIndices(gltf, bin, prim.indices);
        for (let i = 0; i < idx.length; i++) {
          allIndices.push(idx[i] + vertexOffset);
        }
      } else {
        for (let i = 0; i < vertCount; i++) {
          allIndices.push(i + vertexOffset);
        }
      }

      vertexOffset += vertCount;
    }
  }

  if (allIndices.length < 3) {
    throw new Error('Collision GLB contains no triangles.');
  }

  const posArray = new Float32Array(allPositions);
  if (transform) {
    const pos = transform.position || [0, 0, 0];
    const rot = transform.rotation || [0, 0, 0];
    const quat = new Quat().setFromEulerAngles(rot[0], rot[1], rot[2]);
    const mat = new Mat4().setTRS(new Vec3(pos[0], pos[1], pos[2]), quat, Vec3.ONE);
    const v = new Vec3();
    for (let i = 0; i < posArray.length; i += 3) {
      v.set(posArray[i], posArray[i + 1], posArray[i + 2]);
      mat.transformPoint(v, v);
      posArray[i] = v.x;
      posArray[i + 1] = v.y;
      posArray[i + 2] = v.z;
    }
  }

  return {
    positions: posArray,
    indices: new Uint32Array(allIndices),
  };
}

class CollisionBVH {
  constructor(positions, indices) {
    const numTris = Math.floor(indices.length / 3);
    this.numTris = numTris;

    this.v0x = new Float32Array(numTris);
    this.v0y = new Float32Array(numTris);
    this.v0z = new Float32Array(numTris);
    this.v1x = new Float32Array(numTris);
    this.v1y = new Float32Array(numTris);
    this.v1z = new Float32Array(numTris);
    this.v2x = new Float32Array(numTris);
    this.v2y = new Float32Array(numTris);
    this.v2z = new Float32Array(numTris);

    this.triOrder = new Uint32Array(numTris);
    this.cx = new Float32Array(numTris);
    this.cy = new Float32Array(numTris);
    this.cz = new Float32Array(numTris);

    for (let t = 0; t < numTris; t++) {
      this.triOrder[t] = t;
      const i0 = indices[t * 3] * 3;
      const i1 = indices[t * 3 + 1] * 3;
      const i2 = indices[t * 3 + 2] * 3;

      const x0 = positions[i0], y0 = positions[i0 + 1], z0 = positions[i0 + 2];
      const x1 = positions[i1], y1 = positions[i1 + 1], z1 = positions[i1 + 2];
      const x2 = positions[i2], y2 = positions[i2 + 1], z2 = positions[i2 + 2];

      this.v0x[t] = x0; this.v0y[t] = y0; this.v0z[t] = z0;
      this.v1x[t] = x1; this.v1y[t] = y1; this.v1z[t] = z1;
      this.v2x[t] = x2; this.v2y[t] = y2; this.v2z[t] = z2;

      this.cx[t] = (x0 + x1 + x2) / 3;
      this.cy[t] = (y0 + y1 + y2) / 3;
      this.cz[t] = (z0 + z1 + z2) / 3;
    }

    this.root = this._buildNode(0, numTris);
  }

  _buildNode(start, end) {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let i = start; i < end; i++) {
      const t = this.triOrder[i];
      const x0 = this.v0x[t], y0 = this.v0y[t], z0 = this.v0z[t];
      const x1 = this.v1x[t], y1 = this.v1y[t], z1 = this.v1z[t];
      const x2 = this.v2x[t], y2 = this.v2y[t], z2 = this.v2z[t];

      if (x0 < minX) minX = x0; if (x0 > maxX) maxX = x0;
      if (x1 < minX) minX = x1; if (x1 > maxX) maxX = x1;
      if (x2 < minX) minX = x2; if (x2 > maxX) maxX = x2;

      if (y0 < minY) minY = y0; if (y0 > maxY) maxY = y0;
      if (y1 < minY) minY = y1; if (y1 > maxY) maxY = y1;
      if (y2 < minY) minY = y2; if (y2 > maxY) maxY = y2;

      if (z0 < minZ) minZ = z0; if (z0 > maxZ) maxZ = z0;
      if (z1 < minZ) minZ = z1; if (z1 > maxZ) maxZ = z1;
      if (z2 < minZ) minZ = z2; if (z2 > maxZ) maxZ = z2;
    }

    const count = end - start;
    if (count <= MAX_LEAF_TRIS) {
      return { minX, minY, minZ, maxX, maxY, maxZ, start, count, left: null, right: null };
    }

    const dx = maxX - minX;
    const dy = maxY - minY;
    const dz = maxZ - minZ;
    const centroids = dx >= dy && dx >= dz ? this.cx : dy >= dz ? this.cy : this.cz;

    let sum = 0;
    for (let i = start; i < end; i++) {
      sum += centroids[this.triOrder[i]];
    }
    const midVal = sum / count;

    let leftIdx = start;
    let rightIdx = end - 1;
    while (leftIdx <= rightIdx) {
      if (centroids[this.triOrder[leftIdx]] < midVal) {
        leftIdx++;
      } else {
        const tmp = this.triOrder[leftIdx];
        this.triOrder[leftIdx] = this.triOrder[rightIdx];
        this.triOrder[rightIdx] = tmp;
        rightIdx--;
      }
    }

    if (leftIdx === start || leftIdx === end) {
      leftIdx = start + (count >> 1);
    }

    return {
      minX, minY, minZ, maxX, maxY, maxZ,
      start: 0,
      count: 0,
      left: this._buildNode(start, leftIdx),
      right: this._buildNode(leftIdx, end),
    };
  }

  raycast(ox, oy, oz, dx, dy, dz) {
    const invDx = dx !== 0 ? 1 / dx : 1e30;
    const invDy = dy !== 0 ? 1 / dy : 1e30;
    const invDz = dz !== 0 ? 1 / dz : 1e30;

    let bestT = Infinity;
    const stack = [this.root];

    while (stack.length > 0) {
      const node = stack.pop();

      const tx1 = (node.minX - ox) * invDx;
      const tx2 = (node.maxX - ox) * invDx;
      let tmin = Math.min(tx1, tx2);
      let tmax = Math.max(tx1, tx2);

      const ty1 = (node.minY - oy) * invDy;
      const ty2 = (node.maxY - oy) * invDy;
      tmin = Math.max(tmin, Math.min(ty1, ty2));
      tmax = Math.min(tmax, Math.max(ty1, ty2));

      const tz1 = (node.minZ - oz) * invDz;
      const tz2 = (node.maxZ - oz) * invDz;
      tmin = Math.max(tmin, Math.min(tz1, tz2));
      tmax = Math.min(tmax, Math.max(tz1, tz2));

      if (tmax < 0 || tmin > tmax || tmin > bestT) continue;

      if (node.count > 0) {
        for (let i = node.start; i < node.start + node.count; i++) {
          const tIdx = this.triOrder[i];
          const t = this._intersectTriangle(tIdx, ox, oy, oz, dx, dy, dz);
          if (t > 1e-5 && t < bestT) {
            bestT = t;
          }
        }
      } else {
        if (node.left) stack.push(node.left);
        if (node.right) stack.push(node.right);
      }
    }

    if (!Number.isFinite(bestT)) return null;
    return new Vec3(ox + dx * bestT, oy + dy * bestT, oz + dz * bestT);
  }

  _intersectTriangle(tIdx, ox, oy, oz, dx, dy, dz) {
    const v0x = this.v0x[tIdx], v0y = this.v0y[tIdx], v0z = this.v0z[tIdx];
    const e1x = this.v1x[tIdx] - v0x;
    const e1y = this.v1y[tIdx] - v0y;
    const e1z = this.v1z[tIdx] - v0z;
    const e2x = this.v2x[tIdx] - v0x;
    const e2y = this.v2y[tIdx] - v0y;
    const e2z = this.v2z[tIdx] - v0z;

    const px = dy * e2z - dz * e2y;
    const py = dz * e2x - dx * e2z;
    const pz = dx * e2y - dy * e2x;

    const det = e1x * px + e1y * py + e1z * pz;
    if (det > -1e-7 && det < 1e-7) return -1;

    const invDet = 1 / det;
    const tx = ox - v0x;
    const ty = oy - v0y;
    const tz = oz - v0z;

    const u = (tx * px + ty * py + tz * pz) * invDet;
    if (u < 0 || u > 1) return -1;

    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;

    const v = (dx * qx + dy * qy + dz * qz) * invDet;
    if (v < 0 || u + v > 1) return -1;

    return (e2x * qx + e2y * qy + e2z * qz) * invDet;
  }
}

function formatDistance(meters) {
  if (meters < 1) {
    return `${(meters * 100).toFixed(1)} cm`;
  }
  return `${meters.toFixed(2)} m`;
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function buildWireframeEntity(app, positions, indices) {
  const numTris = Math.floor(indices.length / 3);
  const edgeSet = new Set();
  const lineIndices = [];

  const addEdge = (a, b) => {
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    const key = lo * 0x100000000 + hi;
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      lineIndices.push(a, b);
    }
  };

  for (let t = 0; t < numTris; t++) {
    const i0 = indices[t * 3];
    const i1 = indices[t * 3 + 1];
    const i2 = indices[t * 3 + 2];
    addEdge(i0, i1);
    addEdge(i1, i2);
    addEdge(i2, i0);
  }

  const mesh = new Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.setIndices(new Uint32Array(lineIndices));
  mesh.update(PRIMITIVE_LINES, true);

  const material = new StandardMaterial();
  material.useLighting = false;
  material.useSkybox = false;
  material.useFog = false;
  material.useTonemap = false;
  material.ambient = new Color(0, 0, 0);
  material.diffuse = new Color(0, 0, 0);
  material.specular = new Color(0, 0, 0);
  material.emissive = new Color(0.22, 0.74, 0.97);
  material.opacity = 0.55;
  material.blendType = BLEND_NORMAL;
  material.depthTest = true;
  material.depthFunc = FUNC_LESSEQUAL;
  material.depthWrite = false;
  material.cull = CULLFACE_NONE;
  material.update();

  const meshInstance = new MeshInstance(mesh, material);
  const entity = new Entity('collision-wireframe', app);
  entity.addComponent('render', {
    meshInstances: [meshInstance],
    castShadows: false,
    receiveShadows: false,
  });

  app.root.addChild(entity);
  return { entity, mesh, material };
}

export function createMeasureTool({
  viewer,
  collisionUrl,
  transform,
  toggleBtn,
  wireframeBtn,
  clearBtn,
  hintEl,
  overlaySvg,
  labelsEl,
}) {
  const app = viewer.app;
  let bvh = null;
  let wireframe = null;
  let wireframeVisible = true;
  let loadError = null;
  let active = false;
  let startPoint = null;
  let hoverPoint = null;
  const measurements = [];

  let pointerDownPos = null;
  const screenA = new Vec3();
  const screenB = new Vec3();
  const rayFrom = new Vec3();
  const rayTo = new Vec3();
  const rayDir = new Vec3();
  const midpoint = new Vec3();

  if (!collisionUrl) {
    toggleBtn.disabled = true;
    toggleBtn.title = 'No collision mesh available';
    if (wireframeBtn) {
      wireframeBtn.disabled = true;
      wireframeBtn.title = 'No collision mesh available';
    }
  } else {
    toggleBtn.disabled = true;
    toggleBtn.title = 'Loading collision mesh...';
    if (wireframeBtn) wireframeBtn.disabled = true;
    loadCollisionGeometry(app, collisionUrl, transform)
      .then(({ positions, indices }) => {
        bvh = new CollisionBVH(positions, indices);
        wireframe = buildWireframeEntity(app, positions, indices);
        wireframe.entity.enabled = wireframeVisible;
        app.renderNextFrame = true;

        toggleBtn.disabled = false;
        toggleBtn.title = 'Toggle collision-mesh measure tool (M)';
        if (wireframeBtn) wireframeBtn.disabled = false;
        updateUI();
      })
      .catch((err) => {
        loadError = err?.message || 'Failed to load collision mesh';
        console.warn('Measure tool collision load failed:', err);
        toggleBtn.disabled = true;
        toggleBtn.title = loadError;
        if (wireframeBtn) {
          wireframeBtn.disabled = true;
          wireframeBtn.title = loadError;
        }
        updateUI();
      });
  }

  function setWireframeVisible(next) {
    wireframeVisible = next;
    if (wireframe) {
      wireframe.entity.enabled = wireframeVisible;
      app.renderNextFrame = true;
    }
    updateUI();
  }

  function updateUI() {
    toggleBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    if (wireframeBtn) {
      wireframeBtn.setAttribute('aria-pressed', wireframeVisible ? 'true' : 'false');
    }
    document.body.classList.toggle('measuring', active);
    clearBtn.hidden = measurements.length === 0 && !startPoint;

    if (!active) {
      hintEl.hidden = true;
      return;
    }

    hintEl.hidden = false;
    if (loadError) {
      hintEl.textContent = loadError;
    } else if (!bvh) {
      hintEl.textContent = 'Loading collision mesh...';
    } else if (!startPoint) {
      hintEl.textContent = 'Click collision mesh to set start point (M to exit)';
    } else {
      hintEl.textContent = 'Click collision mesh to set end point (Esc to cancel)';
    }
  }

  function setActive(next) {
    if (next && !bvh) return;
    active = next;
    if (!active) {
      startPoint = null;
      hoverPoint = null;
    }
    updateUI();
  }

  function clearAll() {
    measurements.length = 0;
    startPoint = null;
    updateUI();
  }

  function raycastAtClientPos(clientX, clientY) {
    if (!bvh) return null;
    const canvas = app.graphicsDevice?.canvas;
    const cameraComp = app.root.findComponent('camera');
    if (!canvas || !cameraComp) return null;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;

    cameraComp.screenToWorld(x, y, cameraComp.nearClip, rayFrom);
    cameraComp.screenToWorld(x, y, cameraComp.farClip, rayTo);
    rayDir.sub2(rayTo, rayFrom).normalize();

    return bvh.raycast(rayFrom.x, rayFrom.y, rayFrom.z, rayDir.x, rayDir.y, rayDir.z);
  }

  function renderOverlay() {
    overlaySvg.textContent = '';
    labelsEl.textContent = '';

    const cameraComp = app.root.findComponent('camera');
    if (!cameraComp) return;

    const drawSegment = (a, b, isPreview) => {
      cameraComp.worldToScreen(a, screenA);
      cameraComp.worldToScreen(b, screenB);

      const aVisible = screenA.z > 0;
      const bVisible = screenB.z > 0;

      if (aVisible && bVisible) {
        overlaySvg.appendChild(
          createSvgEl('line', {
            x1: screenA.x.toFixed(1),
            y1: screenA.y.toFixed(1),
            x2: screenB.x.toFixed(1),
            y2: screenB.y.toFixed(1),
            stroke: isPreview ? '#38bdf8' : '#ff6b2b',
            'stroke-width': isPreview ? 2 : 2.5,
            ...(isPreview ? { 'stroke-dasharray': '6 5' } : {}),
            'stroke-linecap': 'round',
          })
        );

        midpoint.add2(a, b).mulScalar(0.5);
        cameraComp.worldToScreen(midpoint, screenA);
        if (screenA.z > 0) {
          const dist = a.distance(b);
          const label = document.createElement('div');
          label.className = isPreview ? 'measure-label measure-label--preview' : 'measure-label';
          label.style.left = `${screenA.x.toFixed(1)}px`;
          label.style.top = `${screenA.y.toFixed(1)}px`;
          label.textContent = formatDistance(dist);
          labelsEl.appendChild(label);
        }
      }

      if (aVisible) {
        cameraComp.worldToScreen(a, screenA);
        overlaySvg.appendChild(
          createSvgEl('circle', {
            cx: screenA.x.toFixed(1),
            cy: screenA.y.toFixed(1),
            r: 4.5,
            fill: isPreview ? '#38bdf8' : '#ff6b2b',
            stroke: '#0a0c10',
            'stroke-width': 1.5,
          })
        );
      }

      if (bVisible) {
        cameraComp.worldToScreen(b, screenB);
        overlaySvg.appendChild(
          createSvgEl('circle', {
            cx: screenB.x.toFixed(1),
            cy: screenB.y.toFixed(1),
            r: 4.5,
            fill: isPreview ? '#38bdf8' : '#ff6b2b',
            stroke: '#0a0c10',
            'stroke-width': 1.5,
          })
        );
      }
    };

    for (const m of measurements) {
      drawSegment(m.a, m.b, false);
    }

    if (active && startPoint && hoverPoint) {
      drawSegment(startPoint, hoverPoint, true);
    } else if (active && startPoint) {
      cameraComp.worldToScreen(startPoint, screenA);
      if (screenA.z > 0) {
        overlaySvg.appendChild(
          createSvgEl('circle', {
            cx: screenA.x.toFixed(1),
            cy: screenA.y.toFixed(1),
            r: 5,
            fill: '#ff6b2b',
            stroke: '#ffffff',
            'stroke-width': 1.5,
          })
        );
      }
    } else if (active && hoverPoint) {
      cameraComp.worldToScreen(hoverPoint, screenA);
      if (screenA.z > 0) {
        overlaySvg.appendChild(
          createSvgEl('circle', {
            cx: screenA.x.toFixed(1),
            cy: screenA.y.toFixed(1),
            r: 4,
            fill: '#38bdf8',
            stroke: '#0a0c10',
            'stroke-width': 1.5,
          })
        );
      }
    }
  }

  function onPointerDown(e) {
    if (!active || e.button !== 0) return;
    if (e.target !== app.graphicsDevice?.canvas) return;
    pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  function onPointerMove(e) {
    if (!active) return;
    if (e.target !== app.graphicsDevice?.canvas) {
      hoverPoint = null;
      return;
    }
    hoverPoint = raycastAtClientPos(e.clientX, e.clientY);
  }

  function onPointerUp(e) {
    if (!active || e.button !== 0 || !pointerDownPos) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    pointerDownPos = null;

    if (Math.hypot(dx, dy) > CLICK_DRAG_THRESHOLD_PX) return;
    if (e.target !== app.graphicsDevice?.canvas) return;

    const hit = raycastAtClientPos(e.clientX, e.clientY);
    if (!hit) return;

    if (!startPoint) {
      startPoint = hit.clone();
    } else {
      measurements.push({ a: startPoint.clone(), b: hit.clone() });
      startPoint = null;
    }
    updateUI();
  }

  function onKeyDown(e) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'm' || e.key === 'M') {
      setActive(!active);
    } else if (e.key === 'w' || e.key === 'W') {
      setWireframeVisible(!wireframeVisible);
    } else if (e.key === 'Escape' && active) {
      if (startPoint) {
        startPoint = null;
        updateUI();
      } else {
        setActive(false);
      }
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && active) {
      if (startPoint) {
        startPoint = null;
      } else if (measurements.length > 0) {
        measurements.pop();
      }
      updateUI();
    }
  }

  function onToggleClick() {
    setActive(!active);
  }

  function onWireframeClick() {
    setWireframeVisible(!wireframeVisible);
  }

  function onClearClick() {
    clearAll();
  }

  toggleBtn.addEventListener('click', onToggleClick);
  if (wireframeBtn) wireframeBtn.addEventListener('click', onWireframeClick);
  clearBtn.addEventListener('click', onClearClick);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  app.on('update', renderOverlay);

  updateUI();

  return {
    setWireframeVisible,
    destroy() {
      setActive(false);
      if (wireframe) {
        wireframe.entity.destroy();
        wireframe.mesh.destroy();
        wireframe.material.destroy();
        wireframe = null;
      }
      overlaySvg.textContent = '';
      labelsEl.textContent = '';
      toggleBtn.removeEventListener('click', onToggleClick);
      if (wireframeBtn) wireframeBtn.removeEventListener('click', onWireframeClick);
      clearBtn.removeEventListener('click', onClearClick);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      app.off('update', renderOverlay);
    },
  };
}
