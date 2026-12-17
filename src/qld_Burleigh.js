import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/qld_Burleigh/lod/lod-meta.json',
  collisionUrl: './assets/qld_Burleigh/qld_Burleigh.collision.glb',
  splatTransform: null,
  camera: {
    position: [15.0, 5.14, 30.95],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [8.09, 45.0, -2.42],
    target: [8.09, 0, -2.42],
    fov: 85,
    orthoHeight: 119,
    zoomBaseY: 0,
    defaultClipHeight: 5.64,
  },
  screenshotPrefix: 'qld_Burleigh',
});
