import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// Site statique multi-pages. `base: './'` garde des chemins relatifs : le build fonctionne
// aussi bien à la racine d'un domaine que dans un sous-dossier (GitHub Pages /vroom/).
// public/legacy/moteur-sim.html est copié tel quel : c'est le mono-fichier d'origine, gardé
// jouable à côté de la version découpée pour comparer à l'oreille et à l'œil.
export default defineConfig({
  base: './',
  server: { port: 4173 },
  preview: { port: 4173 },
  build: {
    target: 'chrome109', // navigateur de l'écran Tesla
    // Le minifieur CSS réécrit certaines couleurs et ombres : les boutons ne sont plus tout à
    // fait identiques à ceux du mono-fichier d'origine. 4 ko de gzip en plus, on s'en passe.
    cssMinify: false,
    // three.js (habitacles 3D) part dans un morceau à part, chargé à la demande
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        cockpit: resolve(import.meta.dirname, 'moteur-sim.html'),
      },
    },
  },
  worker: { format: 'es' },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
