import { debugState, geoState } from '../cockpit/state';
import { drive } from '../cockpit/drive-state';
import type { EngineProfile } from './profiles';
import { DEFAULT_GEAR_RATIOS, SHIFT_DOWN_BRAKE_DEFAULT, SHIFT_DOWN_COAST_DEFAULT, SHIFT_UP_FRAC_DEFAULT, engineRPMForSpeed } from './gearbox';

export const physics = {
  speed: 0,        // km/h
  gear: 1,          // 1..N selon le nombre de rapports du profil (0 = point mort / à l'arrêt)
  rpm: 0,
  throttle: 0,      // 0..1
  brake: 0,         // 0..1
  running: false,
};

export function stepPhysics(dt: number, profile: EngineProfile){
  if(!physics.running){
    physics.speed = 0; physics.rpm = 0; physics.gear = 1;
    physics.throttle = 0; physics.brake = 0;
    return;
  }

  if(debugState.debugMode){
    const nitroActive = drive.nitroState === 'active';
    const maxAccel = nitroActive ? 3.6 * 2.6 : 3.6;   // m/s^2 pied au plancher (fortement boosté pendant le nitro)
    const maxDecel = 8.5;   // m/s^2 freinage
    const drag = 2.2;       // m/s^2 frein moteur / trainee au relachement (décélération franche au lever de pied)

    let speedMps = physics.speed / 3.6;
    let a = 0;
    if(drive.cruiseControlOn && physics.brake < 0.02){
      // régulateur : rappel proportionnel vers la vitesse verrouillée à l'activation, plutôt
      // qu'un pied fixe à valeur constante (qui ne peut pas tenir une vitesse stable — l'accélération
      // et le frein moteur du modèle physique ne s'équilibrent à aucune position fixe de pédale).
      const targetMps = drive.cruiseTargetSpeed / 3.6;
      a = (targetMps - speedMps) * 0.8;
      physics.throttle = Math.max(0, Math.min(1, a / maxAccel + 0.05));
    } else if(physics.brake > 0.02){
      a = -maxDecel * physics.brake;
    } else if(physics.throttle > 0.02){
      // le nitro garde de la patate même à haute vitesse, contrairement à l'accélération normale
      const falloff = nitroActive ? 1 - Math.min(speedMps / 70, 0.25) : 1 - Math.min(speedMps / 70, 0.6);
      a = maxAccel * physics.throttle * falloff;
    } else {
      a = -drag;
    }
    speedMps = Math.max(0, speedMps + a * dt);
    physics.speed = speedMps * 3.6;
  } else {
    // mode réel : la vitesse vient du GPS du navigateur, pas de pédales.
    // on lisse le signal (bruyant en GPS) et on déduit un couple accélérateur/frein "virtuel"
    // de sa dérivée, pour continuer à piloter le son comme en mode débug.
    const targetSpeed = geoState.gpsSpeedKmh != null ? geoState.gpsSpeedKmh : physics.speed;
    geoState.smoothedGpsSpeed += (targetSpeed - geoState.smoothedGpsSpeed) * Math.min(1, dt * 2.5);
    const accel = (geoState.smoothedGpsSpeed - geoState.prevSpeedForAccel) / Math.max(dt, 0.001); // km/h par seconde
    geoState.prevSpeedForAccel = geoState.smoothedGpsSpeed;
    physics.speed = geoState.smoothedGpsSpeed;
    physics.throttle = accel > 0.3 ? Math.min(1, accel / 6) : 0;
    physics.brake = accel < -0.3 ? Math.min(1, -accel / 12) : 0;
  }

  if(physics.speed < 0.5){ physics.gear = 1; }

  // rapports et seuils de passage : propres au profil s'il les définit, sinon valeurs par
  // défaut — configurables depuis l'atelier (curseurs "Passage de vitesse")
  const ratios = profile.gearRatios || DEFAULT_GEAR_RATIOS;
  const shiftUpFrac = profile.shiftUpFrac ?? SHIFT_UP_FRAC_DEFAULT;
  const shiftDownCoastFrac = profile.shiftDownCoastFrac ?? SHIFT_DOWN_COAST_DEFAULT;
  const shiftDownBrakeFrac = profile.shiftDownBrakeFrac ?? SHIFT_DOWN_BRAKE_DEFAULT;

  // régime théorique dans le rapport actuel
  let rpm = physics.speed < 0.5
    ? profile.idleRPM
    : Math.max(profile.idleRPM, engineRPMForSpeed(physics.speed, physics.gear, ratios));

  // boîte automatique : monte / rétrograde
  const range = profile.redline - profile.idleRPM;
  const shiftUp = profile.idleRPM + range * shiftUpFrac;
  // au freinage, rétrogradage plus franc et progressif (frein moteur) qu'au simple relâchement
  const shiftDown = physics.brake > 0.1
    ? profile.idleRPM + range * shiftDownBrakeFrac
    : profile.idleRPM + range * shiftDownCoastFrac;
  // Pompage : avec des seuils rapprochés, le rapport supérieur peut retomber sous le seuil
  // de rétrogradation à la vitesse même où l'on vient de monter (l'écart entre deux rapports
  // n'est pas linéaire), et la boîte peut alors basculer d'un rapport à l'autre à CHAQUE
  // image. C'est exactement ce qui s'est produit en resserrant les seuils pour des passages
  // plus fréquents : rapports 1 et 2 ont basculé toutes les 17 ms pendant près de 2 s, avec
  // le crépitement audio et l'aiguille erratique que ça donne. On ne monte donc plus
  // seulement si le régime le justifie, mais aussi si le rapport visé ne réclamera pas
  // aussitôt de rétrograder — ce qui protège n'importe quelle combinaison de seuils et de
  // rapports, y compris ceux réglés à la main dans l'atelier.
  const nextGearRpm = physics.gear < ratios.length
    ? engineRPMForSpeed(physics.speed, physics.gear + 1, ratios)
    : Infinity;
  const downFloor = profile.idleRPM + range * shiftDownCoastFrac;
  if(rpm > shiftUp && physics.gear < ratios.length && nextGearRpm >= downFloor){
    physics.gear++;
    rpm = Math.max(profile.idleRPM, nextGearRpm);
  } else if(rpm < shiftDown && physics.gear > 1 && physics.speed > 0.5){
    const testRpm = engineRPMForSpeed(physics.speed, physics.gear - 1, ratios);
    // même garde-fou, côté rétrogradation : au freinage, shiftDown (frac haute) peut être
    // franchi alors que le rapport du dessous repasserait aussitôt au-dessus de shiftUp,
    // ce qui redéclenche la montée l'image suivante — pompage identique à celui déjà réglé
    // côté montée, mais côté freinage cette fois.
    if(testRpm < profile.redline && testRpm < shiftUp){
      physics.gear--;
      rpm = Math.max(profile.idleRPM, testRpm);
    }
  }

  physics.rpm = Math.min(rpm, profile.maxRPM);
}
