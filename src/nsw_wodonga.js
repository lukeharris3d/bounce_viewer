import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/nsw_wodonga/lod/lod-meta.json',
  collisionUrl: './assets/nsw_wodonga/nsw_wodonga.collision.glb',
  splatTransform: null,
  camera: {
    position: [16.77, 3.85, 17.09],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [0.81, 45.0, 3.61],
    target: [0.81, 0, 3.61],
    fov: 85,
    orthoHeight: 55,
    zoomBaseY: 0,
    defaultClipHeight: 4.35,
  },
  screenshotPrefix: 'nsw_wodonga',
});
