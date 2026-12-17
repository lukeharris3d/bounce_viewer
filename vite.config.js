import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        test: resolve(__dirname, 'test.html'),
        wa_Cannington: resolve(__dirname, 'wa_Cannington.html'),
        wa_joondalup: resolve(__dirname, 'wa_joondalup.html'),
        wa_OsbornePark: resolve(__dirname, 'wa_OsbornePark.html'),
        vic_Blackburn: resolve(__dirname, 'vic_Blackburn.html'),
        vic_EssendonFields: resolve(__dirname, 'vic_EssendonFields.html'),
        vic_GlenIris: resolve(__dirname, 'vic_GlenIris.html'),
        vic_Heidelberg: resolve(__dirname, 'vic_Heidelberg.html'),
        qld_Burleigh: resolve(__dirname, 'qld_Burleigh.html'),
        sa_Greenacres: resolve(__dirname, 'sa_Greenacres.html'),
        sa_Marleston: resolve(__dirname, 'sa_Marleston.html'),
        nsw_wodonga: resolve(__dirname, 'nsw_wodonga.html'),
        qld_HendraUrbanXtreme: resolve(__dirname, 'qld_HendraUrbanXtreme.html'),
        tas_Hobart: resolve(__dirname, 'tas_Hobart.html'),
      },
    },
  },
});

