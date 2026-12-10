import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/wa_Cannington/lod/lod-meta.json',
  collisionUrl: './assets/wa_Cannington/wa_Cannington.collision.glb',
  splatTransform: null,
  camera: {
    position: [-6.62, 2.82, 5.75],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [-8.0, 45.0, 2.0],
    target: [-8.0, 1.0, 2.0],
    fov: 85,
    orthoHeight: 22,
    zoomBaseY: 1.0,
    defaultClipHeight: 3.5,
  },
  screenshotPrefix: 'wa_Cannington',
});
