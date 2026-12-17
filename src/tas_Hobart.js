import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/tas_Hobart/lod/lod-meta.json',
  collisionUrl: './assets/tas_Hobart/tas_Hobart.collision.glb',
  splatTransform: null,
  camera: {
    position: [13.33, 5.35, -7.73],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [-19.49, 45.0, -1.72],
    target: [-19.49, 0, -1.72],
    fov: 85,
    orthoHeight: 53,
    zoomBaseY: 0,
    defaultClipHeight: 5.85,
  },
  screenshotPrefix: 'tas_Hobart',
});
