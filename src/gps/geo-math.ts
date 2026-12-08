// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.

// Cap déduit de deux positions successives. Beaucoup de navigateurs embarqués (dont celui
// de la Tesla) renvoient toujours `heading: null` : le cap doit alors se calculer à partir
// du trajet réellement parcouru, ce qui marche partout dès qu'on avance assez pour que le
// déplacement dépasse le bruit du GPS.
export function bearingBetween(lat1, lon1, lat2, lon2){
  const rad = d => d * Math.PI / 180;
  const f1 = rad(lat1), f2 = rad(lat2), dl = rad(lon2 - lon1);
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
// distance approchée en mètres entre deux points proches (projection plane, suffisant ici)
export function metresBetween(lat1, lon1, lat2, lon2){
  const dLat = (lat2 - lat1) * 111320;
  const dLon = (lon2 - lon1) * 111320 * Math.cos(lat1 * Math.PI / 180);
  return Math.hypot(dLat, dLon);
}
