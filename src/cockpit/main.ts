// Point d'entrée du cockpit.
//
// Chaque module déclare ses constantes, ses fonctions et son état ; rien de ce qui dépend d'un
// autre module ne s'exécute pendant le chargement. Les branchements de l'interface (écouteurs,
// préférences enregistrées, première peinture des menus) sont lancés ici, une fois tous les
// modules chargés, dans l'ordre du mono-fichier d'origine (public/legacy/moteur-sim.html).
import './state';
// Les trois modules qui tirent du hasard au chargement (particules, gouttes et étoiles, décor
// de bord de route) sont chargés d'abord, dans l'ordre d'origine : à graine égale, le décor
// tiré est le même que dans le mono-fichier, ce qui permet de comparer les deux image par image.
import '../render/camera';
import '../render/scenes';
import '../render/scenery';
import './disclaimer';
import { initDebugToggle } from '../ui/debug';
import { loadSavedEngines } from '../engine/user-engines';
import { initMenus } from '../ui/menus';
import { initWorkshop } from '../ui/workshop';
import { initControls } from '../ui/controls';
import { initGauges } from '../render/gauges';
import { startLoop } from './loop';

initDebugToggle();
loadSavedEngines();
initMenus();
initWorkshop();
initControls();
initGauges();
startLoop();

// Signale au garde-fou de moteur-sim.html que le code a bien démarré.
document.documentElement.dataset.boot = 'ok';
document.getElementById('bootError')?.setAttribute('hidden', '');
