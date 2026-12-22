// =====================================================================
//  TREELINE — AJUSTES (Seba 22-12): volumen de la música y de los
//  efectos por separado, sensibilidad al apuntar, lado de los botones y
//  su tamaño. Se guardan en el teléfono.
// =====================================================================
(() => {
  const BASE = { ...AJUSTES, teclas: { ...AJUSTES.teclas } }, NUM = { musica: [0, 100], efectos: [0, 100], sens: [50, 200], botones: [70, 140] };
  try {
    const g = JSON.parse(localStorage.getItem('treeline-ajustes') || 'null');
    if (g) { for (const k in NUM) if (Number.isFinite(g[k])) AJUSTES[k] = Math.max(NUM[k][0], Math.min(NUM[k][1], g[k])); if (g.lado === 'izq') AJUSTES.lado = 'izq'; if (g.estado === 0) AJUSTES.estado = 0; if (g.teclas) { const T = AJUSTES.teclas; for (const a in T) if (typeof g.teclas[a] === 'string' && g.teclas[a]) T[a] = g.teclas[a]; } }
    else { if (!musica.on) AJUSTES.musica = 0; if (!sonido.on) AJUSTES.efectos = 0; }   // venía con el botón antiguo apagado
  } catch (e) { /* sin storage */ }
  const curva = (v) => Math.pow(v / 70, 1.6);   // 70 = como sonaba antes; el oído no es lineal
  const aplica = () => {
    if ((AJUSTES.musica > 0) !== musica.on) musica.setOn(AJUSTES.musica > 0);
    musica.setNivel(curva(AJUSTES.musica));
    sonido.vol = 0.55 * curva(AJUSTES.efectos); sonido.setOn(AJUSTES.efectos > 0);
    document.body.classList.toggle('zurdo', AJUSTES.lado === 'izq');
    $('hud-vida').classList.toggle('no', !AJUSTES.estado);
    for (let i = 0; i < 4; i++) $('b-h' + i).querySelector('.key').textContent = nombreTecla(AJUSTES.teclas['h' + i]);
    document.documentElement.style.setProperty('--tam-bot', AJUSTES.botones / 100);
  };
  const pinta = () => {
    for (const k in NUM) { const i = $('aj-' + k); i.value = AJUSTES[k]; i.style.setProperty('--v', (AJUSTES[k] - NUM[k][0]) / (NUM[k][1] - NUM[k][0]) * 100 + '%'); $('aj-v-' + k).textContent = AJUSTES[k] + '%'; }
    document.querySelectorAll('.aj-lado .sel-op').forEach(b => { b.classList.toggle('on', b.dataset.l === AJUSTES.lado); b.setAttribute('aria-pressed', b.dataset.l === AJUSTES.lado); });
    document.querySelectorAll('.aj-estado .sel-op').forEach(b => { b.classList.toggle('on', +b.dataset.v === AJUSTES.estado); b.setAttribute('aria-pressed', +b.dataset.v === AJUSTES.estado); });
    document.querySelectorAll('#aj-teclas button').forEach(b => { const a = b.dataset.a; b.classList.toggle('on', a === espera); b.querySelector('b').textContent = a === espera ? '...' : nombreTecla(AJUSTES.teclas[a]); });
    $('aj-prev').classList.toggle('zurdo', AJUSTES.lado === 'izq');
  };
  // Teclas (PC): se toca la acción y luego la tecla; si ya la usaba otra acción, se intercambian
  let espera = null;
  const NOMBRES = { arriba: 'Arriba', abajo: 'Abajo', izq: 'Izquierda', der: 'Derecha', atacar: 'Atacar', cancelar: 'Cancelar', h0: 'Habilidad 1', h1: 'Habilidad 2', h2: 'Ulti', h3: 'Habilidad 4' };
  $('aj-teclas').innerHTML = Object.keys(NOMBRES).map(a => `<button data-a="${a}"><span>${NOMBRES[a]}</span><b></b></button>`).join('');
  document.querySelectorAll('#aj-teclas button').forEach(b => { b.onclick = () => { espera = espera === b.dataset.a ? null : b.dataset.a; pinta(); }; });
  window.addEventListener('keydown', (e) => {
    if (!espera || $('scr-ajustes').classList.contains('hidden')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const k = e.key.toLowerCase(), T = AJUSTES.teclas;
    if (['shift', 'control', 'alt', 'altgraph', 'meta', 'capslock', 'dead'].includes(k)) return;
    if (k !== 'escape') { for (const a in T) if (T[a] === k) T[a] = T[espera]; T[espera] = k; }
    espera = null; guarda();
  }, true);
  const guarda = () => { try { localStorage.setItem('treeline-ajustes', JSON.stringify(AJUSTES)); } catch (e) { /* sin storage */ } aplica(); pinta(); };
  for (const k in NUM) {
    $('aj-' + k).addEventListener('input', (e) => { AJUSTES[k] = +e.target.value; guarda(); });
    if (k === 'efectos') $('aj-' + k).addEventListener('change', () => sonido.play('golpe', {}));
  }
  document.querySelectorAll('.aj-lado .sel-op').forEach(b => { b.onclick = () => { AJUSTES.lado = b.dataset.l; guarda(); }; });
  document.querySelectorAll('.aj-estado .sel-op').forEach(b => { b.onclick = () => { AJUSTES.estado = +b.dataset.v; guarda(); }; });
  $('aj-reset').onclick = () => { Object.assign(AJUSTES, BASE); AJUSTES.teclas = { ...BASE.teclas }; espera = null; guarda(); };
  const abre = (v) => { $('scr-ajustes').classList.toggle('hidden', !v); espera = null; if (v) pinta(); };
  $('b-ajustes').onclick = $('b-ajustes-p').onclick = $('b-ajustes-j').onclick = () => abre(true);
  $('aj-ok').onclick = () => abre(false);
  $('scr-ajustes').addEventListener('click', (e) => { if (e.target === $('scr-ajustes')) abre(false); });
  $('b-ajustes-j').addEventListener('pointerdown', (e) => e.stopPropagation());
  window.addEventListener('keydown', (e) => { if ((e.key === 'm' || e.key === 'M') && !teclaPropia('m') && e.target.tagName !== 'INPUT') { AJUSTES.efectos = sonido.on ? AJUSTES.efectos || BASE.efectos : 0; guarda(); } });
  const cog = aURL(spriteSimple(['....qq....', '.q.qqqq.q.', '.qqqqqqqq.', '..qqppqq..', 'qqqp..pqqq', 'qqqp..pqqq', '..qqppqq..', '.qqqqqqqq.', '.q.qqqq.q.', '....qq....']), 2);
  document.querySelectorAll('img.cog').forEach(i => { i.src = cog; });
  aplica();
})();
