import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/sa_Greenacres/lod/lod-meta.json',
  collisionUrl: './assets/sa_Greenacres/sa_Greenacres.collision.glb',
  splatTransform: null,
  camera: {
    position: [18.42, 5.02, 19.01],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [-9.42, 45.0, 9.07],
    target: [-9.42, 0, 9.07],
    fov: 85,
    orthoHeight: 66,
    zoomBaseY: 0,
    defaultClipHeight: 5.52,
  },
  screenshotPrefix: 'sa_Greenacres',
});
