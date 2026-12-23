// Aperçus des paysages pour le sélecteur plein écran : src/assets/apercus/<clé>.webp.
//
//   npm run dev                                       (dans un autre terminal)
//   node tools/paysages/apercus.mjs [clé…]            (toutes les scènes par défaut)
//
// Demande Playwright, qui n'est pas une dépendance du projet : NODE_PATH doit y mener s'il est
// installé globalement.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = new URL('../../src/assets/apercus/', import.meta.url);
const PAGE = 'http://localhost:4173/moteur-sim.html?rendu=3d';
const VIEW = { width: 640, height: 400 }, KEPT = 330;   // le bas de l'image n'est que de la route
const WIDTH = 512;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: VIEW });
await page.goto(PAGE);
await page.waitForSelector('html[data-boot=ok]');
const keys = process.argv.length > 2 ? process.argv.slice(2)
  : await page.$$eval('#sceneDropdown [data-key]', tiles => tiles.map(t => t.dataset.key));
await mkdir(OUT, { recursive: true });
for (const key of keys) {
  await page.evaluate(k => localStorage.setItem('vroomScene', k), key);
  await page.reload();
  await page.addStyleTag({ content: 'body > *:not(canvas){ display:none !important; }' });
  await page.waitForSelector('#worldCanvas', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(5000);                      // textures et panorama chargés
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: VIEW.width, height: KEPT }, timeout: 90000 });
  const webp = await page.evaluate(async ([src, width]) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = width; cv.height = Math.round(width * img.height / img.width);
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/webp', 0.8).split(',')[1];
  }, ['data:image/png;base64,' + png.toString('base64'), WIDTH]);
  await writeFile(new URL(`${key}.webp`, OUT), Buffer.from(webp, 'base64'));
  console.log(key);
}
await browser.close();
