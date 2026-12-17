import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/vic_Blackburn/lod/lod-meta.json',
  collisionUrl: './assets/vic_Blackburn/vic_Blackburn.collision.glb',
  splatTransform: null,
  camera: {
    position: [20.2, 4.63, -11.3],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [4.3, 45.0, 2.1],
    target: [4.3, 0, 2.1],
    fov: 85,
    orthoHeight: 65,
    zoomBaseY: 0,
    defaultClipHeight: 5.13,
  },
  screenshotPrefix: 'vic_Blackburn',
});
