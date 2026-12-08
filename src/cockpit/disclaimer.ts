// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.

// ---------------------------------------------------------------------
// 0. AVERTISSEMENT / CGU
// ---------------------------------------------------------------------
const disclaimerOverlay = document.getElementById('disclaimerOverlay');
const cguOverlay = document.getElementById('cguOverlay');
const cguCheck = document.getElementById('cguCheck');
const acceptBtn = document.getElementById('acceptBtn');
const openCgu = document.getElementById('openCgu');
const closeCgu = document.getElementById('closeCgu');
const footerCguLink = document.getElementById('footerCguLink');

cguCheck.addEventListener('change', () => { acceptBtn.disabled = !cguCheck.checked; });
openCgu.addEventListener('click', (e) => { e.preventDefault(); cguOverlay.classList.remove('hide'); });
closeCgu.addEventListener('click', () => { cguOverlay.classList.add('hide'); });
acceptBtn.addEventListener('click', () => { disclaimerOverlay.classList.add('hide'); });
footerCguLink.addEventListener('click', (e) => { e.preventDefault(); cguOverlay.classList.remove('hide'); });
