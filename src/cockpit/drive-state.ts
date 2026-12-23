// État de conduite : ce que la boucle principale, le son et l'interface se partagent d'une
// image à l'autre, et les constantes qui le règlent. Ce module n'importe rien.

export const drive = {
  // régulateur de vitesse (bouton du panneau de commandes)
  cruiseControlOn: false,
  cruiseTargetSpeed: 0, // vitesse verrouillée à l'activation, que le régulateur maintient
  currentEngineKey: 'mecanique' as string,
  rupteurOn: false,
  antilagOn: false,
  nitroKickTimer: 0, // à l'activation du Nitro : pic de régime affiché/son + route qui défile à l'envers
  nitroState: 'ready' as 'ready' | 'active' | 'cooldown', // 'ready' | 'active' | 'cooldown'
  nitroTimer: 0,
  limiterCooldown: 0,        // rebond au rupteur en dernier rapport, plein gaz
  // --- détection d'allure constante (atténuation du son) -----------------------------------
  // On ne juge plus la stabilité sur la pédale mais sur la vitesse elle-même : tant qu'on
  // reste dans une fenêtre de +/- STEADY_BAND_KMH autour d'une vitesse de référence, et assez
  // longtemps, on considère qu'on roule et on efface le moteur. Dès qu'on sort de la fenêtre
  // (ou qu'on accélère/freine franchement), la référence se recale et le son revient.
  // réglables depuis l'atelier, d'où des `let` : ce sont les trois valeurs qu'on
  // a envie de tâtonner à l'oreille en roulant
  STEADY_BAND_KMH: 5,        // +/- 5 km/h autour de la référence = « allure constante »
  STEADY_HOLD_S: 3,          // temps à tenir dans la fenêtre avant d'atténuer
  STEADY_LEVEL: 0.25,        // niveau du moteur une fois l'allure stabilisée
  steadyRefSpeed: 0,
  steadyTimer: 0,
  steadySpeedRate: 0,
  prevSteadySpeed: 0,
  prevThrottleCruise: 0,
  prevGearCruise: 1,
  cruiseFade: 1,
  // Décélération : toute perte de vitesse, à n'importe quelle allure (75->70, 110->105,
  // 5->0…), efface jusqu'à la moitié du volume sur les 5 premiers km/h perdus, et le rend
  // dès qu'on réaccélère. `decelRefSpeed` suit le dernier pic de vitesse tant qu'on freine ou
  // qu'on lève le pied ; dès qu'on repousse l'accélérateur, il se recale instantanément sur
  // la vitesse courante — la perte repart de zéro tout de suite, sans attendre d'avoir
  // regagné la vitesse perdue. Indépendant de l'allure constante ci-dessus, qui juge la
  // stabilité prolongée, pas le sens dans lequel la vitesse évolue.
  lowSpeedFade: 1,
  decelRefSpeed: 0,
  // Un changement de rapport est un événement, pas une allure : il doit passer par-dessus les
  // deux atténuations ci-dessus. C'est précisément ce qui manquait aux rétrogradations, qui
  // n'arrivent QUE pied levé ou au frein — donc systématiquement au moment où l'atténuation de
  // décélération avait déjà coupé la moitié du volume. Le son revient à plein pendant la durée
  // du passage, puis redescend tout seul vers le niveau que dicte la conduite.
  prevGearEvent: 1,
  shiftPunchTimer: 0,        // s restantes de « plein volume » après un changement de rapport
  downshiftBlipTimer: 0,     // s restantes de coup de gaz de rattrapage (rétrogradation)
  // Coup de gaz : le point mort du cockpit. Purement sonore et visuel (aiguille), il ne touche
  // ni à la vitesse ni aux rapports — on fait monter le moteur dans les tours à l'arrêt sans
  // que la voiture avance ni que la conduite réelle en cours soit faussée. La pédale du
  // cockpit et le bouton du banc d'essai de l'atelier pilotent le même état.
  revPedalHeld: false,
  revPedal: 0,
  rpmWander: 0,
  rpmWanderTarget: 0,
  rpmWanderTimer: 0, // micro-instabilité du régime
  rpmShown: 0,               // régime affiché et entendu, qui rejoint celui de la boîte
  shiftSlewTimer: 0,
  shiftSlewRate: 0,
  shiftCut: 0,
  // Démarrage : le lanceur tourne, puis le moteur prend et s'envole avant de se poser au ralenti
  starterTimer: 0,
  startFlare: 0,
  limiterDipAmount: 0,       // tr/min perdus au rupteur
  limiterFallTimer: 0,       // temps de coupure restant, pendant lequel le régime tombe
  limiterFallRate: 0,
  limiterRecoveryRate: 0,
};

// --- réglages ------------------------------------------------------------------------
export const NITRO_KICK_DURATION = 0.6;
export const STEADY_RATE_KMH_S = 1.5;  // au-delà, on considère qu'on accélère ou qu'on freine
export const DECEL_FADE_SPAN = 5;      // km/h de perte pour atteindre l'atténuation maximale
export const DECEL_FADE_FLOOR = 0.5;   // niveau minimal, atteint dès 5 km/h de perte
export const SHIFT_PUNCH_S = 0.9;
export const DOWNSHIFT_BLIP_S = 0.4;
export const DOWNSHIFT_BLIP_FRAC = 0.12; // hauteur du coup de gaz, en % de la plage ralenti-zone rouge
// Passage de rapport : le régime ne saute pas d'une valeur à l'autre, il y va — le temps
// que l'embrayage reprenne, avec le couple coupé pendant la montée d'un rapport. C'est ce
// creux suivi de la reprise qui fait entendre un changement de vitesse ; un saut instantané
// sonne comme une note qui change.
export const UPSHIFT_S = 0.21, DOWNSHIFT_S = 0.17;
export const LIMITER_RECOVERY_TIME = 0.06; // secondes pour remonter après une coupure
export const NITRO_DURATION = 3.5;
export const NITRO_COOLDOWN = 6;
export const DEFAULT_CRACKLE = 0.55; // pétarade appliquée par défaut aux moteurs qui n'en ont pas (v6/v8/v12)
