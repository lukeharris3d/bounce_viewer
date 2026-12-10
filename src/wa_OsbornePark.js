import { initViewerPage } from './viewer-page.js';

initViewerPage({
  contentUrl: './assets/wa_OsbornePark/lod/lod-meta.json',
  collisionUrl: './assets/wa_OsbornePark/wa_OsbornePark.collision.glb',
  splatTransform: null,
  camera: {
    position: [-1.15, 3.94, 25.35],
    target: [0, 0, 0],
    fov: 85,
  },
  topOrtho: {
    position: [6.64, 45.0, 6.83],
    target: [6.64, 2.17, 6.83],
    fov: 85,
    orthoHeight: 25,
    zoomBaseY: 2.17,
    defaultClipHeight: 4.5,
  },
  screenshotPrefix: 'wa_OsbornePark',
});
