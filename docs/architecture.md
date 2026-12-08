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
| `src/render/` | `gauges.ts` (compteurs), `camera.ts`, `vision.ts` (la route, image par image), `scenes.ts` (les paysages), `scenery.ts`, `landscapes.ts`, `mesh3d.ts`, `space.ts`, `traffic.ts`, `vehicles.ts`, `sprites.ts`, `paint.ts` |
| `src/ui/` | `menus.ts`, `controls.ts`, `debug.ts`, `workshop.ts` (atelier son), `dom.ts` |
| `src/views/` | le carrousel de vues : `carousel.ts` (liste, gestes, mémorisation), `frame.ts` (ce qu'une vue reçoit, outils de dessin), une vue par fichier (`digital.ts`, `race-hud.ts`, `f1-cockpit.ts`, `gt-cockpit.ts`) |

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

`engine-dsp.ts` produit chaque combustion comme un événement : une bouffée de gaz dont la
force et l'instant varient d'un cycle à l'autre, au calendrier d'allumage réel, envoyée dans
le collecteur de son banc puis dans une ligne d'échappement modélisée par guides d'onde
(lignes à retard rebouclées accordées sur la longueur des tubes). Les références sont citées
en tête du fichier. Il tourne dans un AudioWorklet ; l'ancienne synthèse par tables d'onde
reste en appoint discret, et seule si le navigateur ne connaît pas les AudioWorklets.
Ajouter `?son=ancien` à l'adresse du cockpit fait entendre l'ancienne synthèse seule, pour
comparer.

## Les vues

On change de vue par un glissement horizontal (doigt ou souris), la molette horizontale, les
flèches ← → ou les points en haut de l'écran. Dans l'ordre : aucun compteur, les compteurs,
cockpit F1, voiture de course, numérique, HUD course. Le choix est gardé dans `localStorage`
(`vroomView`) et posé sur `body[data-view]`, que la CSS utilise pour masquer les compteurs.

Une vue est un objet `{ key, label, draw? }` (`frame.ts`). `draw` dessine chaque image sur la
toile `#hudCanvas`, au-dessus de la route, à partir d'un `ViewFrame` calculé par `loop.ts`
(régime, vitesse, rapport, virage…). Pour ajouter une vue : un fichier dans `src/views/`, puis
une ligne dans `VIEWS` (`carousel.ts`).

Les deux habitacles (F1, voiture de course) sont en vraie 3D : `src/views/cockpit3d/`, avec
three.js, chargé à la demande la première fois qu'on passe sur l'une de ces vues (`scene3d`
dans la vue). La scène WebGL est transparente et posée sur la route 2D. Œil du pilote à
l'origine, route vers -z, en mètres : `f1.ts` et `gt.ts` construisent la géométrie,
`textures.ts` fabrique les matières (carbone, alcantara, cuir, caoutchouc, pneus) sur des
toiles, sans aucune image à télécharger, `screen.ts` dessine les écrans du volant et du
tableau, `index.ts` règle la lumière et les reflets d'après les couleurs du paysage. Sans
WebGL, la vue retombe sur son dessin 2D (`f1-cockpit.ts`, `gt-cockpit.ts`).

La route 2D et la scène 3D partagent la même caméra (`render/camera.ts`) : même focale
(`focalPx`), même horizon, et la hauteur d'œil de la vue (`eyeHeight` : 0,72 m en F1,
1,05 m en GT, 1,8 m ailleurs). C'est ce qui pose la voiture sur la route au lieu de la faire
flotter au-dessus.

## Les zones des paysages

Une scène peut découper sa route en zones (`zones`, `zoneLen` dans `render/scenes.ts`) :
bois, prés clôturés, hameau, alpage, mas, désert de cabanes… Chaque zone a sa palette
d'éléments, sa densité, des rangées régulières (clôtures) et des panneaux à son entrée. Le
tirage dépend de la position au sol (`zoneAt` dans `render/scenery.ts`). Les bâtiments
(`house`, `barn`, `chalet`, `farmhouse`, `shack`) sont peints dans `render/landscapes.ts`,
aux couleurs de la palette `art` de la scène ; `lit: true` allume des fenêtres la nuit.

## Typage

Les modules repris tels quels du mono-fichier commencent par `// @ts-nocheck` ; ils sont typés
un par un, au fil des chantiers qui les touchent. Déjà typés : `state.ts`, `drive-state.ts`,
`main.ts`, `profiles.ts`, `gearbox.ts`, `transmission.ts`, `engine-dsp.ts`, `engine-processor.ts`,
`engine-wave.ts`, `geo.ts`,
`geo-math.ts`, `heading.ts`, `gauges.ts`, `debug.ts`, `dom.ts`.

## Tests

`tests/legacy.ts` relit le script du mono-fichier, retrouve une déclaration par son nom et la
rejoue isolément. Chaque test compare le module découpé à sa version d'origine : profils,
résonances de caisse, boîte, pas de physique (pédales et GPS, image par image), calendrier
d'allumage et spectre du moteur, calculs GPS. Quand un changement de son ou de boîte est
voulu, le test qui le compare à l'original est à remplacer par un test du nouveau comportement.
