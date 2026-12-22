// =====================================================================
//  TREELINE — qué canción suena en cada pantalla, botón de música y
//  aviso del campamento en el marcador (overhaul, 22-12).
// =====================================================================
(() => {
  const btn = $('b-musica'), pinta = () => { if (btn) btn.textContent = musica.on ? 'Música: sí' : 'Música: no'; };
  if (btn) btn.onclick = () => { musica.setOn(!musica.on); pinta(); };
  pinta();
  const ve = (id) => !$(id).classList.contains('hidden');
  const hw = document.querySelector('.home-wrap'), sub = () => hw.classList.toggle('en-sub', !$('sp-online').classList.contains('hidden') || !$('sp-bots').classList.contains('hidden'));
  new MutationObserver(sub).observe(hw, { attributes: true, subtree: true, attributeFilter: ['class'] });
  setInterval(() => {
    let c = null, v = 1;
    if (ve('scr-home') || ve('scr-coleccion') || ve('scr-patch') || ve('scr-lobby')) c = 'menu';
    else if (ve('scr-draft')) c = 'eleccion';
    else if (!ve('scr-results') && !ve('scr-over') && ve('scr-pausa') === false) {
      const l = S.buf && S.buf.latest();
      if (l && (l.ph === 'combat' || l.ph === 'countdown')) { c = 'combate'; if (l.ph === 'combat' && l.tm > 0 && l.tm <= 60) v = 1.12; }
    }
    musica.pon(c, v); musica.tick();
  }, 120);
  document.addEventListener('visibilitychange', () => musica.tick());
})();
