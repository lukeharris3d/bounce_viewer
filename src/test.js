import {
  PROJECTION_ORTHOGRAPHIC,
  PROJECTION_PERSPECTIVE,
  SHADERLANGUAGE_GLSL,
  SHADERLANGUAGE_WGSL,
} from 'playcanvas';
import { createViewer } from '@playcanvas/supersplat-viewer/viewer';
import '@playcanvas/supersplat-viewer/viewer.css';
import { createMeasureTool } from './measure.js';

const DEFAULT_SETTINGS = {
  version: 2,
  tonemapping: 'neutral',
  highPrecisionRendering: true,
  background: {
    color: [0.04, 0.05, 0.07],
  },
  postEffectSettings: {
    sharpness: { enabled: false, amount: 0 },
    bloom: { enabled: false, intensity: 0.15, blurLevel: 2 },
    grading: {
      enabled: false,
      brightness: 0,
      contrast: 1,
      saturation: 1,
      tint: [1, 1, 1],
    },
    vignette: {
      enabled: false,
      intensity: 0.5,
      inner: 0.5,
      outer: 1,
      curvature: 0.5,
    },
    fringing: { enabled: false, intensity: 10 },
  },
  animTracks: [],
  cameras: [
    {
      initial: {
        position: [-0.3, 0.14, -0.91],
        target: [0.11, 0, -0.01],
        fov: 85,
      },
    },
  ],
  annotations: [
    {
      position: [0.115, 0.113, -0.415],
      title: 'Top Ortho',
      text: '',
      camera: {
        initial: {
          position: [0.116, 3.0, -0.415],
          target: [0.115, 0.113, -0.415],
          fov: 85,
        },
      },
    },
  ],
  startMode: 'default',
};

const DEFAULT_CONTENT_URL = './assets/test/lod/lod-meta.json';
const DEFAULT_COLLISION_URL = './assets/test/EssendonFields.collision.glb';
const SPLAT_POSITION = [0.131, 0.01, -0.207];
const SPLAT_ROTATION = [-88.69, 59, 1.13];

const urlParams = new URLSearchParams(window.location.search);
const isMobileDevice =
  /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isLowQuality =
  urlParams.has('low') || urlParams.has('mobile') || (isMobileDevice && !urlParams.has('high'));

const container = document.getElementById('viewer');
const fallbackOverlay = document.getElementById('fallback-overlay');
const fallbackMessage = document.getElementById('fallback-message');
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
const measureToggle = document.getElementById('measure-toggle');
const wireframeToggle = document.getElementById('wireframe-toggle');
const topOrthoToggle = document.getElementById('top-ortho-toggle');
const measureClear = document.getElementById('measure-clear');
const measureHint = document.getElementById('measure-hint');
const measureOverlay = document.getElementById('measure-overlay');
const measureLabels = document.getElementById('measure-labels');
const clipSlider = document.getElementById('clip-slider');
const clipValue = document.getElementById('clip-value');
const screenshotBtn = document.getElementById('screenshot-btn');

const CLIP_WGSL = /* wgsl */ `
uniform uClipPlane: vec4f;

fn modifySplatCenter(center: ptr<function, vec3f>) {
}

fn modifySplatRotationScale(originalCenter: vec3f, modifiedCenter: vec3f, rotation: ptr<function, vec4f>, scale: ptr<function, vec3f>) {
    if (dot(originalCenter, uniform.uClipPlane.xyz) + uniform.uClipPlane.w > 0.0) {
        *scale = vec3f(0.0);
    }
}

fn modifySplatColor(center: vec3f, color: ptr<function, vec4f>) {
}
`;

const CLIP_GLSL = /* glsl */ `
uniform vec4 uClipPlane;

void modifySplatCenter(inout vec3 center) {
}

void modifySplatRotationScale(vec3 originalCenter, vec3 modifiedCenter, inout vec4 rotation, inout vec3 scale) {
    if (dot(originalCenter, uClipPlane.xyz) + uClipPlane.w > 0.0) {
        scale = vec3(0.0);
    }
}

void modifySplatColor(vec3 center, inout vec4 color) {
}
`;

let activeViewer = null;
let activeMeasureTool = null;
let activeClipCleanup = null;
let activeObjectUrl = null;

async function assetExists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return false;
    // Vite dev server SPA fallback returns text/html for missing files; reject HTML responses.
    const contentType = res.headers.get('content-type') || '';
    return !contentType.includes('text/html');
  } catch {
    return false;
  }
}

function getFilenameFromUrl(url) {
  try {
    const pathname = new URL(url, window.location.href).pathname;
    const base = pathname.split('/').pop();
    return base || undefined;
  } catch {
    return undefined;
  }
}

async function mountViewer({ contentUrl, contentFilename, collisionUrl }) {
  if (activeClipCleanup) {
    activeClipCleanup();
    activeClipCleanup = null;
  }
  if (activeMeasureTool) {
    activeMeasureTool.destroy();
    activeMeasureTool = null;
  }
  if (activeViewer) {
    activeViewer.destroy();
    activeViewer = null;
  }

  const viewer = await createViewer({
    container,
    settings: {
      ...DEFAULT_SETTINGS,
      highPrecisionRendering: !isLowQuality,
    },
    contentUrl,
    contentFilename,
    ...(collisionUrl ? { collisionUrl } : {}),
    ui: false,
    noanim: true,
    budget: isLowQuality ? 1.5 : 16,
    hpr: !isLowQuality,
  });

  activeViewer = viewer;
  activeMeasureTool = createMeasureTool({
    viewer,
    collisionUrl,
    toggleBtn: measureToggle,
    wireframeBtn: wireframeToggle,
    clearBtn: measureClear,
    hintEl: measureHint,
    overlaySvg: measureOverlay,
    labelsEl: measureLabels,
  });

  viewer.events.on('loaded:changed', (loaded) => {
    if (!loaded) return;

    const gsplats = viewer.app.root.findComponents('gsplat');
    for (const gsplat of gsplats) {
      gsplat.entity.setLocalPosition(...SPLAT_POSITION);
      gsplat.entity.setLocalEulerAngles(...SPLAT_ROTATION);
    }

    const material = viewer.app.scene?.gsplat?.material;
    if (material && gsplats.length > 0) {
      const wgsl = material.getShaderChunks(SHADERLANGUAGE_WGSL);
      const glsl = material.getShaderChunks(SHADERLANGUAGE_GLSL);
      wgsl.set('gsplatModifyVS', CLIP_WGSL);
      glsl.set('gsplatModifyVS', CLIP_GLSL);
      material.setParameter('uClipPlane', [0, 0, 0, -1]);
      material.update();

      const applyClipHeight = () => {
        const val = parseFloat(clipSlider.value);
        const max = parseFloat(clipSlider.max);
        if (val >= max - 0.0005) {
          material.setParameter('uClipPlane', [0, 0, 0, -1]);
          clipValue.textContent = 'Off';
        } else {
          material.setParameter('uClipPlane', [0, 1, 0, -val]);
          clipValue.textContent = `${val.toFixed(2)}m`;
        }
        viewer.app.renderNextFrame = true;
      };

      clipSlider.addEventListener('input', applyClipHeight);
      applyClipHeight();

      let topOrthoActive = false;
      const syncOrthoZoom = () => {
        if (!topOrthoActive) return;
        const cam = viewer.app.root.findComponent('camera');
        if (!cam) return;
        const dist = cam.entity.getPosition().y - 0.113;
        cam.orthoHeight = Math.max(0.15, Math.abs(dist) * 0.45);
      };

      const setTopOrtho = (next) => {
        topOrthoActive = next;
        topOrthoToggle.setAttribute('aria-pressed', topOrthoActive ? 'true' : 'false');
        const cam = viewer.app.root.findComponent('camera');
        if (topOrthoActive) {
          activeMeasureTool?.setWireframeVisible(false);
          if (parseFloat(clipSlider.value) >= parseFloat(clipSlider.max) - 0.0005) {
            clipSlider.value = '0.12';
            applyClipHeight();
          }
          viewer.selectAnnotation(0);
          if (cam) {
            cam.projection = PROJECTION_ORTHOGRAPHIC;
            cam.orthoHeight = 1.05;
          }
        } else {
          if (cam) {
            cam.projection = PROJECTION_PERSPECTIVE;
          }
          viewer.resetCamera();
        }
        viewer.app.renderNextFrame = true;
      };

      const onTopOrthoClick = () => setTopOrtho(!topOrthoActive);
      const onTopOrthoKey = (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        if (e.key === 't' || e.key === 'T') {
          setTopOrtho(!topOrthoActive);
        }
      };

      topOrthoToggle.addEventListener('click', onTopOrthoClick);
      window.addEventListener('keydown', onTopOrthoKey);
      viewer.app.on('update', syncOrthoZoom);

      const onScreenshotClick = async () => {
        if (screenshotBtn.disabled) return;
        screenshotBtn.disabled = true;
        try {
          const canvas = viewer.app.graphicsDevice?.canvas;
          const width = Math.max(1, Math.round(canvas?.clientWidth || window.innerWidth));
          const height = Math.max(1, Math.round(canvas?.clientHeight || window.innerHeight));
          const result = await viewer.captureFrame({
            width,
            height,
            supersample: isLowQuality ? 1 : 2,
          });

          const img = new Image();
          img.src = result.data.startsWith('data:')
            ? result.data
            : `data:image/png;base64,${result.data}`;
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });

          const out = document.createElement('canvas');
          out.width = result.width;
          out.height = result.height;
          const ctx = out.getContext('2d');
          ctx.drawImage(img, 0, 0);

          const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92));
          if (!blob) return;

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          a.href = url;
          a.download = `bounce-venue-${stamp}.jpg`;
          a.click();
          URL.revokeObjectURL(url);
        } catch (err) {
          console.error('Screenshot failed:', err);
        } finally {
          screenshotBtn.disabled = false;
        }
      };

      screenshotBtn.addEventListener('click', onScreenshotClick);

      activeClipCleanup = () => {
        clipSlider.removeEventListener('input', applyClipHeight);
        topOrthoToggle.removeEventListener('click', onTopOrthoClick);
        screenshotBtn.removeEventListener('click', onScreenshotClick);
        window.removeEventListener('keydown', onTopOrthoKey);
        viewer.app.off('update', syncOrthoZoom);
      };
    }

    viewer.state.animationPaused = true;
    viewer.state.cameraMode = 'orbit';
    if (isLowQuality) {
      viewer.state.quality = 'performance';
    } else {
      const maxQuality = viewer.state.qualityAvailable?.at(-1);
      if (maxQuality) {
        viewer.state.quality = maxQuality;
      }
    }
    if (viewer.app.scene?.gsplat) {
      viewer.app.scene.gsplat.minContribution = isLowQuality ? 1.5 : 0.25;
    }
    viewer.app.renderNextFrame = true;
  });

  return viewer;
}

function showFallback(message) {
  if (message) {
    fallbackMessage.textContent = message;
  }
  fallbackOverlay.hidden = false;
}

function hideFallback() {
  fallbackOverlay.hidden = true;
}

async function loadLocalFile(file) {
  if (!file) return;
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
  }
  activeObjectUrl = URL.createObjectURL(file);
  hideFallback();
  try {
    await mountViewer({
      contentUrl: activeObjectUrl,
      contentFilename: file.name,
    });
  } catch (err) {
    console.error('Failed to load dropped splat file:', err);
    showFallback(`Could not load "${file.name}": ${err?.message || err}`);
  }
}

function wireFallbackEvents() {
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    loadLocalFile(file);
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    loadLocalFile(file);
  });
}

async function init() {
  wireFallbackEvents();

  const params = new URLSearchParams(window.location.search);
  const queryContent = params.get('content');
  const queryCollision = params.get('collision');

  if (queryContent) {
    try {
      await mountViewer({
        contentUrl: queryContent,
        contentFilename: getFilenameFromUrl(queryContent),
        collisionUrl: queryCollision || undefined,
      });
      return;
    } catch (err) {
      console.error('Failed to load ?content= splat:', err);
      showFallback(`Failed to load "${queryContent}". Drop or select a local splat file instead.`);
      return;
    }
  }

  const hasLocalLod = await assetExists(DEFAULT_CONTENT_URL);
  if (!hasLocalLod) {
    showFallback();
    return;
  }

  const hasCollision = await assetExists(DEFAULT_COLLISION_URL);
  try {
    await mountViewer({
      contentUrl: DEFAULT_CONTENT_URL,
      contentFilename: 'lod-meta.json',
      collisionUrl: hasCollision ? DEFAULT_COLLISION_URL : undefined,
    });
  } catch (err) {
    console.error('Failed to initialize SuperSplat viewer:', err);
    showFallback(`Failed to initialize viewer: ${err?.message || err}`);
  }
}

window.addEventListener('beforeunload', () => {
  if (activeClipCleanup) {
    activeClipCleanup();
    activeClipCleanup = null;
  }
  if (activeMeasureTool) {
    activeMeasureTool.destroy();
    activeMeasureTool = null;
  }
  if (activeViewer) {
    activeViewer.destroy();
    activeViewer = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
});

init();

