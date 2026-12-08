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
| `src/audio/` | `synth.ts` (graphe Web Audio, mise à jour par image), `engine-wave.ts` (table d'onde du moteur, calcul pur), `fx.ts` (pétarades, démarreur, nitro, tonnerre, tampons de bruit) |
| `src/gps/` | `geo.ts` (vitesse GPS), `heading.ts` (cap et courbure), `geo-math.ts` (cap et distance entre deux points) |
| `src/render/` | `gauges.ts` (compteurs), `camera.ts`, `vision.ts` (la route, image par image), `scenes.ts` (les paysages), `scenery.ts`, `landscapes.ts`, `mesh3d.ts`, `space.ts`, `traffic.ts`, `vehicles.ts`, `sprites.ts`, `paint.ts` |
| `src/ui/` | `menus.ts`, `controls.ts`, `debug.ts`, `workshop.ts` (atelier son), `dom.ts` |

## Trois règles

1. **Rien ne s'exécute au chargement d'un module qui dépende d'un autre module.** Les modules
   déclarent constantes, fonctions et état. Les écouteurs, les préférences enregistrées et le
   démarrage de la boucle sont lancés par `main.ts`, une fois tout chargé (`initMenus()`,
   `initWorkshop()`, `startLoop()`…). Les imports circulaires restent ainsi sans danger.
2. **Une variable écrite par plusieurs modules vit dans un objet d'état** de `state.ts` (ou
   `drive-state.ts` pour la conduite), jamais dans une variable exportée : un import ES est en
   lecture seule. Une variable lue ailleurs mais écrite par son seul module peut rester un
   `export let`.
3. **Les calculs purs sont séparés de Web Audio et du DOM** (`engine-wave.ts`, `gearbox.ts`,
   `geo-math.ts`) pour être testables sans navigateur.

## Typage

Les modules repris tels quels du mono-fichier commencent par `// @ts-nocheck` ; ils sont typés
un par un, au fil des chantiers qui les touchent. Déjà typés : `state.ts`, `drive-state.ts`,
`main.ts`, `profiles.ts`, `gearbox.ts`, `transmission.ts`, `engine-wave.ts`, `geo.ts`,
`geo-math.ts`, `heading.ts`, `gauges.ts`, `debug.ts`, `dom.ts`.

## Tests

`tests/legacy.ts` relit le script du mono-fichier, retrouve une déclaration par son nom et la
rejoue isolément. Chaque test compare le module découpé à sa version d'origine : profils,
résonances de caisse, boîte, pas de physique (pédales et GPS, image par image), calendrier
d'allumage et spectre du moteur, calculs GPS. Quand un changement de son ou de boîte est
voulu, le test qui le compare à l'original est à remplacer par un test du nouveau comportement.
