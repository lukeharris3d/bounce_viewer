import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/qld_HendraUrbanXtreme/lod/lod-meta.json',
  collisionUrl: './assets/qld_HendraUrbanXtreme/qld_HendraUrbanXtreme.collision.glb',
  splatTransform: null,
  camera: {
    position: [8.88, 6.72, -22.43],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [4.59, 45.0, -9.7],
    target: [4.59, 0, -9.7],
    fov: 85,
    orthoHeight: 109,
    zoomBaseY: 0,
    defaultClipHeight: 7.22,
  },
  screenshotPrefix: 'qld_HendraUrbanXtreme',
});
