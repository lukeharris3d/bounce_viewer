import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/vic_Heidelberg/lod/lod-meta.json',
  collisionUrl: './assets/vic_Heidelberg/vic_Heidelberg.collision.glb',
  splatTransform: null,
  camera: {
    position: [-36.16, 5.32, 9.15],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [-1.99, 45.0, -5.77],
    target: [-1.99, 0, -5.77],
    fov: 85,
    orthoHeight: 86,
    zoomBaseY: 0,
    defaultClipHeight: 5.82,
  },
  screenshotPrefix: 'vic_Heidelberg',
});
