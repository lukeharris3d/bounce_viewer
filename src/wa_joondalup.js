import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/wa_joondalup/lod/lod-meta.json',
  collisionUrl: './assets/wa_joondalup/wa_joondalup.collision.glb',
  splatTransform: null,
  camera: {
    position: [-13.17, 4.1, -4.2],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [-2.0, 45.0, -3.0],
    target: [-2.0, -2.0, -3.0],
    fov: 85,
    orthoHeight: 25,
    zoomBaseY: -2.0,
    defaultClipHeight: 4.5,
  },
  screenshotPrefix: 'wa_joondalup',
});
