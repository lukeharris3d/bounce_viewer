import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/vic_GlenIris/lod/lod-meta.json',
  collisionUrl: './assets/vic_GlenIris/vic_GlenIris.collision.glb',
  splatTransform: null,
  camera: {
    position: [15.81, 3.93, 0.85],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [-12.22, 45.0, 0.24],
    target: [-12.22, 0, 0.24],
    fov: 85,
    orthoHeight: 60,
    zoomBaseY: 0,
    defaultClipHeight: 4.43,
  },
  screenshotPrefix: 'vic_GlenIris',
});
