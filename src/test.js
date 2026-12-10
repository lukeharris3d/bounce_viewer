import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/test/lod/lod-meta.json',
  collisionUrl: './assets/test/EssendonFields.collision.glb',
  splatTransform: {
    position: [0.131, 0.01, -0.207],
    rotation: [-88.69, 59, 1.13],
  },
  camera: {
    position: [-0.3, 0.14, -0.91],
    target: [0.11, 0, -0.01],
    fov: 85,
  },
  topOrtho: {
    position: [0.116, 3.0, -0.415],
    target: [0.115, 0.113, -0.415],
    fov: 85,
    orthoHeight: 1.05,
    zoomBaseY: 0.113,
    defaultClipHeight: 0.12,
  },
  screenshotPrefix: 'bounce-venue',
});
