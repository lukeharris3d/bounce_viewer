import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/sa_Marleston/lod/lod-meta.json',
  collisionUrl: './assets/sa_Marleston/sa_Marleston.collision.glb',
  splatTransform: null,
  camera: {
    position: [-20.79, 4.13, -11.07],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [4.58, 45.0, -0.45],
    target: [4.58, 0, -0.45],
    fov: 85,
    orthoHeight: 74,
    zoomBaseY: 0,
    defaultClipHeight: 4.63,
  },
  screenshotPrefix: 'sa_Marleston',
});
