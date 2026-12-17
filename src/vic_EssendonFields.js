import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/vic_EssendonFields/lod/lod-meta.json',
  collisionUrl: './assets/vic_EssendonFields/vic_EssendonFields.collision.glb',
  splatTransform: null,
  camera: {
    position: [-17.35, 3.03, 4.84],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [-3.4, 45.0, -0.18],
    target: [-3.4, 0, -0.18],
    fov: 85,
    orthoHeight: 51,
    zoomBaseY: 0,
    defaultClipHeight: 3.53,
  },
  screenshotPrefix: 'vic_EssendonFields',
});
