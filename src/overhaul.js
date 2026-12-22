// =====================================================================
//  TREELINE — REGLAS DEL OVERHAUL (22-12, rama «overhaul»). Todo (C):
//  propuesto por Claude para que Seba lo pruebe. Un número por línea.
//  · Más aire para pelear: 10% más de vida para todos los héroes.
//  · Control repetido: aturdir, silenciar o encantar otra vez al mismo
//    héroe dentro de 5 s dura la mitad.
//  · El equipo que va perdiendo reaparece 25% antes.
//  · Asedio: un solo campamento a la vez, alternando de lado, y la caja
//    se protege con un escudo al bajar de 66% y de 33%.
// =====================================================================
CONFIG.OVERHAUL = {
  vida: 1.1,
  control: { ventana: 5, factor: 0.5 },
  remonta: { factor: 0.75, dif: 4, difPct: 0.1 },   // va perdiendo: 4 kills menos, o 10 puntos menos de medidor / caja
  asedio: { vida: 4500, aparece: 45, ciclo: 75, fases: [0.66, 0.33], escudo: 0.12, escudoT: 8 },
};
const OV = CONFIG.OVERHAUL;
for (const h of Object.values(HEROES)) h.vida = Math.round(h.vida * OV.vida / 5) * 5;
AS.caja.vida = OV.asedio.vida;

{
  const G = Game.prototype, DUROS = new Set(['aturdido', 'silence', 'encantado']);
  // ---- control repetido (cuenta desde que termina el anterior)
  const aplica = G.aplicarEfecto;
  G.aplicarEfecto = function (t, key, val) {
    if (!DUROS.has(key) || !t || t.esUnidad || !t.build || !val || !Number.isFinite(val.t)) return aplica.call(this, t, key, val);
    const m = t._ctrlOV || (t._ctrlOV = {}), ahora = this.combatTime || 0, rep = m[key] !== undefined && ahora < m[key] && ahora > (m[key + 'I'] || 0) + 0.12;
    const v = rep ? { ...val, t: val.t * OV.control.factor } : val, r = aplica.call(this, t, key, v);
    if (t.fx && t.fx[key]) { if (!rep) m[key + 'I'] = ahora; m[key] = ahora + (t.fx[key].t || 0) + OV.control.ventana; }
    return r;
  };
  // ---- el que va perdiendo reaparece antes
  G.pierdeOV = function (eq) {
    const o = eq === 'A' ? 'B' : 'A';
    let m = null;
    if (this.as) m = { A: this.asPct('A'), B: this.asPct('B') };
    else if (this.sa) m = this.sa.medidor; else if (this.cm) m = this.cm.medidor;
    if (m && Number.isFinite(m.A)) { const f = Math.max(m.A, m.B) > 1.5 ? 100 : 1; return (m[o] - m[eq]) / f >= OV.remonta.difPct; }
    const k = this.marcador; return !!k && Number.isFinite(k.A) && k[o] - k[eq] >= OV.remonta.dif;
  };
  const mata = G.kill;
  G.kill = function (p, src) {
    const vivo = p.alive, r = mata.call(this, p, src);
    if (vivo && !p.alive && this.modo === 'equipos' && p.respawn > 0 && this.pierdeOV(this.teamOf(p.id))) p.respawn = Math.max(1, p.respawn * OV.remonta.factor);
    return r;
  };
  const ronda = G.iniciarAsedio;
  G.iniciarAsedio = function () {
    ronda.call(this);
    for (const p of this.players.values()) p._ctrlOV = null;
    if (!this.as) return;
    // Un campamento a la vez: parte por un lado al azar y va alternando
    this.as.turno = Math.random() < 0.5 ? 0 : 1; this.as.prox = OV.asedio.aparece;
    for (const C of this.as.campos) C.sale = Infinity;
    for (const u of Object.values(this.as.cajas)) { u.fase = 0; u.escudo = 0; u.escudoT = 0; }
  };
  const tropas = G.asTropas;
  G.asTropas = function (dt) {
    const S = this.as, neutral = S.campos.some(C => C.tropas.some(u => u.alive && u.owner === 'N'));
    for (const C of S.campos) if (C.tropas.length && !C.tropas.some(u => u.alive)) C.tropas = [];
    if (!neutral && this.combatTime >= S.prox) {
      const C = S.campos[S.turno]; C.tropas = []; C.sale = this.combatTime; C.avisado = true; S.turno ^= 1; S.prox = Infinity;
    }
    tropas.call(this, dt);
    for (const C of S.campos) if (C.sale !== Infinity) {
      if (C.tropas.some(u => u.owner !== 'N')) { C.sale = Infinity; S.prox = this.combatTime + OV.asedio.ciclo; }   // lo tomaron: el próximo sale al otro lado
      else if (!C.tropas.length) { C.sale = Infinity; S.prox = this.combatTime + OV.asedio.ciclo; }   // cayó sin dueño
    }
    for (const u of Object.values(S.cajas)) if (u.escudoT > 0) { u.escudoT -= dt; if (u.escudoT <= 0) u.escudo = 0; }
  };
  // ---- escudo de la caja: no se pasa de una fase de un solo golpe
  const danoCaja = G.asDanoCaja;
  G.asDanoCaja = function (u, amt, src, o) {
    let a = danoCaja.call(this, u, amt, src, o);
    if (!u.cajaAsedio || a <= 0) return a;
    if (u.escudo > 0) { const q = Math.min(u.escudo, a); u.escudo -= q; a -= q; if (u.escudo <= 0) { u.escudoT = 0; this.emit({ k: 'escudoRoto', x: u.x | 0, y: u.y | 0 }); } if (a <= 0) return 0; }
    const f = OV.asedio.fases[u.fase];
    if (f !== undefined && (u.hp - a) / u.maxHp <= f) {
      a = Math.max(0, u.hp - u.maxHp * f); u.fase++; u.escudo = u.maxHp * OV.asedio.escudo; u.escudoT = OV.asedio.escudoT;
      this.emit({ k: 'ring', x: u.x | 0, y: u.y | 0, r: 70, c: 'acero' });
    }
    return a;
  };
  const snap = G.asSnap;
  G.asSnap = function () {
    const S = this.as, s = snap.call(this), C = S.campos.find(c => c.tropas.some(u => u.alive && u.owner === 'N'));
    s.cp = C ? [C.s, 0] : [S.campos[S.turno].s, Number.isFinite(S.prox) ? Math.max(1, Math.ceil(S.prox - this.combatTime)) : 0];
    s.es = ['A', 'B'].map(e => +((S.cajas[e].escudo || 0) / S.cajas[e].maxHp).toFixed(3));
    return s;
  };
}
