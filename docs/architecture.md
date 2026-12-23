# Architecture du cockpit

Le cockpit (`moteur-sim.html`) est une page Vite dont le code vit dans `src/`, en modules
TypeScript. Le mono-fichier d'origine est gardé tel quel dans `public/legacy/moteur-sim.html`,
servi à l'adresse `legacy/moteur-sim.html` : c'est la référence à laquelle les tests comparent
le code découpé.

## Lancer, tester, construire

```sh
npm install
npm run dev        # serveur de développement, http://localhost:4173
npm test           # tests Vitest (comparaison avec le mono-fichier d'origine)
npm run typecheck  # vérification TypeScript
npm run build      # site statique dans dist/
```

Le GPS et la boussole exigent HTTPS hors de `localhost` : pour essayer sur un téléphone ou
dans la voiture, passer par le site déployé.

## Les modules

| Dossier | Rôle |
|---|---|
| `src/cockpit/` | `main.ts` (point d'entrée), `loop.ts` (boucle principale), `state.ts` et `drive-state.ts` (état partagé), `disclaimer.ts`, `cockpit.css` |
| `src/engine/` | `profiles.ts` (les moteurs), `gearbox.ts` (rapports, régime ⇄ vitesse), `transmission.ts` (pas de physique), `user-engines.ts` (moteurs enregistrés) |
| `src/audio/` | `synth.ts` (graphe Web Audio, mise à jour par image), `engine-dsp.ts` (le moteur synthétisé combustion par combustion, calcul pur), `engine-processor.ts` (l'AudioWorklet qui le fait tourner), `engine-wave.ts` (ancienne table d'onde, gardée en appoint), `fx.ts` (pétarades, démarreur, nitro, tonnerre, tampons de bruit) |
| `src/gps/` | `geo.ts` (vitesse GPS), `heading.ts` (cap et courbure), `geo-math.ts` (cap et distance entre deux points) |
| `src/render/` | `gauges.ts` (compteurs), `gauge-bake.ts` (leurs matières, calculées une fois), `gauge-needle.ts` (inertie des aiguilles, calcul pur), `camera.ts`, `vision.ts` (la route, image par image), `scenes.ts` (les paysages), `scenery.ts`, `landscapes.ts`, `mesh3d.ts`, `space.ts`, `traffic.ts`, `vehicles.ts`, `sprites.ts`, `paint.ts` |
| `src/render/gl/` | paysages en 3D (WebGL2), chargés à la demande par `vision3d.ts` : `world3d.ts` (la toile, la résolution adaptative), `road-scene.ts` (le moteur commun, décrit par une `SceneSpec`), `shaders.ts` (programmes communs et type `Look`), `plants.ts`, `foliage.ts` et `succulents.ts` (géométrie des plantes), `solids.ts` (briques pour les objets pleins), `noise.ts`, `gl-utils.ts` |
| `src/render/gl/scenes/` | un paysage par trio de fichiers : `mountain.ts` (la `SceneSpec`), `mountain-look.ts` (matières et lumière), `mountain-terrain.ts` (relief et placement, calcul pur, testé) ; de même `sunset*`, `night*`, `desert*`, `circuit*`, `city*`, `space*`, `pixel*`, `storm*`, `ocean*`, `cartoon*`, `moon*` (Lune) ; partagés : `headlights.ts` (phares), `woodland.ts` (feuillages et balises de Nuit et Orage) |
| `src/render/gl/buildings.ts` | immeubles de Ville : volumes, corniches, balcons, escaliers de secours, toits, enseignes ; la longueur de la normale porte la matière, et la trame `BAY`/`FLOOR` doit rester celle de `cell` dans `city-look.ts`, qui peint fenêtres et pièces |
| `src/ui/` | `menus.ts`, `picker.ts` (sélecteur plein écran des moteurs et des paysages), `picker-layout.ts` (taille des tuiles, calcul pur), `controls.ts`, `debug.ts`, `workshop.ts` (atelier son), `dom.ts` |

## Trois règles

1. **Rien ne s'exécute au chargement d'un module qui dépende d'un autre module.** Les modules
   déclarent constantes, fonctions et état. Les écouteurs, les préférences enregistrées et le
   démarrage de la boucle sont lancés par `main.ts`, une fois tout chargé (`initMenus()`,
   `initWorkshop()`, `startLoop()`…). Les imports circulaires restent ainsi sans danger.
2. **Une variable écrite par plusieurs modules vit dans un objet d'état** de `state.ts` (ou
   `drive-state.ts` pour la conduite), jamais dans une variable exportée : un import ES est en
   lecture seule. Une variable lue ailleurs mais écrite par son seul module peut rester un
   `export let`.
3. **Les calculs purs sont séparés de Web Audio et du DOM** (`engine-dsp.ts`, `engine-wave.ts`,
   `gearbox.ts`, `geo-math.ts`) pour être testables sans navigateur.

## Le son du moteur

`engine-dsp.ts` produit chaque combustion comme un événement : une bouffée de gaz (front raide
puis vidange) dont la force et l'instant varient d'un cycle à l'autre, au calendrier d'allumage
réel. Elle parcourt le tube de son cylindre, rejoint son banc, traverse une ligne d'échappement
en guide d'onde, et sort rayonnée. S'y ajoutent l'admission et la distribution. Les références
sont citées en tête du fichier. Tout tourne dans un AudioWorklet ; l'ancienne synthèse par
tables d'onde ne joue plus que si le navigateur n'en a pas.

Ce qui distingue un moteur d'un autre (longueur et inégalité des collecteurs, admission, grain,
volume) est dans `VOICING_OVERRIDES` de `profiles.ts` ; les moteurs de l'atelier le déduisent de
leurs curseurs (`engineVoicing`). Le timbre a été calé par la mesure, bande par bande, sur de
vrais enregistrements en charge. Aucun n'est embarqué dans le projet.

Le rupteur et la nitro agissent dans le moteur (paramètres `cut` et `boost` de l'AudioWorklet) :
allumage coupé puis mélange qui claque dans la ligne, combustions plus violentes. `fx.ts` n'ajoute
que l'électrovanne et le jet de gaz de la nitro.
Ajouter `?son=ancien` à l'adresse du cockpit fait entendre l'ancienne synthèse seule, pour
comparer.

## Les compteurs

`gauge-bake.ts` calcule une fois le boîtier pixel par pixel, à la résolution de l'écran : la
lunette réfléchit le ciel et le sol du paysage choisi (`sky` et `ground` de `scenes.ts`). Il est
recalculé quand la taille ou le paysage change ; les graduations, quand le moteur change. Chaque
image ne fait que superposer ces calques et tourner l'aiguille, et rien si elle n'a pas bougé.
La lumière vient toujours d'en haut à gauche (`SHADOW`). L'aiguille est un ressort amorti
(`gauge-needle.ts`) ; elle balaye l'échelle à l'allumage, à l'arrêt seulement.

## Le sélecteur de moteur et de paysage

Les deux boutons du bas ouvrent le même écran (`picker.ts`), qui cache la route : de grandes
tuiles, un appui pour choisir et revenir. `layoutTiles` cherche le nombre de colonnes qui rend les
tuiles les plus grandes sans défilement, et ne fait défiler que si elles passeraient sous une
taille facile à toucher. Pas de balayage ni de petites cibles : l'écran sert dans une voiture.

## Les paysages en 3D

Une scène qui porte `world3d: true` dans `scenes.ts` est rendue en WebGL2, sans bibliothèque,
sur une toile glissée sous `#visionCanvas`. Le canevas 2D devient transparent et ne dessine plus
que les véhicules : les deux partagent la même caméra (`project` dans `shaders.ts`
reprend focale, hauteur d'œil, horizon et courbure de `camera.ts` et `vision.ts`), donc toute
modification de l'une doit être reportée dans l'autre.

Si WebGL2 manque, si le rendu serait logiciel, si l'appareil reste sous 24 images/s ou si le contexte est perdu, la scène repasse
d'elle-même à son ancien dessin 2D. `?rendu=2d` force ce dessin, pour comparer ;
`?rendu=3d` force la 3D même sans carte graphique.

Pour ajouter un paysage : écrire sa `SceneSpec` dans `src/render/gl/scenes/`, l'inscrire dans
`SCENES_3D` (`vision3d.ts`), poser `world3d: true` dans `scenes.ts`, puis produire son image pour le
sélecteur : `node tools/paysages/apercus.mjs <clé>` écrit `src/assets/apercus/<clé>.webp` (sans
elle, la tuile montre un dégradé aux couleurs de la scène).

Les horizons (`src/assets/*.webp`) sont calculés d'avance par les scripts de `tools/paysages/` :
`massif.mjs` pour Montagne (relief érodé par l'eau, neige selon la pente), `collines.mjs` pour
Coucher de soleil (champs, bosquets, brume à contre-jour), `nuit.mjs` pour Nuit (collines boisées,
hameaux éclairés), `orage.mjs` pour Orage, `mesas.mjs` pour Désert, `gratte-ciel.mjs` pour Ville, `planetes.mjs`
pour Espace (un atlas de planètes que le ciel lit lui-même), `vallons.mjs`
pour Circuit, `commun.mjs` pour le rendu. Le soleil y
est figé : le champ `sun` de la `SceneSpec` doit rester le même.

Pixel World n'a pas de panorama : son relief est un maillage de blocs, fourni par tranche
(`terrain` dans la `SceneSpec`, briques dans `gl/voxels.ts`).

Sous l'eau n'a pas de panorama : l'eau, la surface vue de dessous et les rais de lumière sont calculés
dans `ocean-look.ts`, les coraux et les animaux viennent de `gl/reef.ts`. `swim` fait tourner un objet en
rond en ondulant ; deux objets de même `tag` nagent ensemble, ce qui tient les bancs. `trafficTint`
(scenes.ts) teinte les véhicules dessinés en 2D.

Cartoon écrit ses couleurs telles qu'à l'écran, en deux aplats (ombre et lumière), sans `encode`. Les
contours viennent d'`outline` : chaque objet est redessiné gonflé de quelques pixels et le shader n'en
garde que l'envers, qui dépasse tout autour. Les volumes sont dans `gl/toons.ts` ; `inkOutline`
(scenes.ts) cerne de même les véhicules dessinés en 2D.

Lune lit elle-même son image (`lune.mjs` : le disque de la Terre et l'horizon de montagnes), comme Espace
lit son atlas ; les deux partagent le champ d'étoiles de `stars.ts`. Les grands cratères sont dans le relief
(`moon-terrain.ts`), les petits dans le shader (`pits`). `airless` (scenes.ts) coupe le bruit du vent et
`rovers` remplace les voitures par des jeeps lunaires.

Orage ajoute la pluie (`rain`), le vent (`wind`) et l'éclair : `updateLightning` (vision.ts) en tire le
moment, la force et le tonnerre, puis les passe aux shaders dans `uFlash`.

## Typage

Les modules repris tels quels du mono-fichier commencent par `// @ts-nocheck` ; ils sont typés
un par un, au fil des chantiers qui les touchent. Déjà typés : `state.ts`, `drive-state.ts`,
`main.ts`, `profiles.ts`, `gearbox.ts`, `transmission.ts`, `engine-dsp.ts`, `engine-processor.ts`,
`engine-wave.ts`, `geo.ts`,
`geo-math.ts`, `heading.ts`, `gauges.ts`, `gauge-bake.ts`, `gauge-needle.ts`, `debug.ts`, `dom.ts`.

## Tests

`tests/legacy.ts` relit le script du mono-fichier, retrouve une déclaration par son nom et la
rejoue isolément. Chaque test compare le module découpé à sa version d'origine : profils,
résonances de caisse, boîte, pas de physique (pédales et GPS, image par image), calendrier
d'allumage et spectre du moteur, calculs GPS. Quand un changement de son ou de boîte est
voulu, le test qui le compare à l'original est à remplacer par un test du nouveau comportement.
