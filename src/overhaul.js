// =====================================================================
//  TREELINE — REGLAS DEL OVERHAUL (22-12, rama «overhaul»). Todo (C):
//  propuesto por Claude para que Seba lo pruebe. Un número por línea.
//  · Más aire para pelear: 10% más de vida para todos los héroes.
//  · Control repetido: aturdir, silenciar o encantar otra vez al mismo
//    héroe dentro de 5 s dura la mitad.
//  · Asedio: un solo campamento a la vez, alternando de lado. Seba
//    (22-12): desde el 33% la caja resiste 25% del daño; si las dos
//    están en 33% o menos, la resistencia se quita.
// =====================================================================
CONFIG.OVERHAUL = {
  vida: 1.1,
  control: { ventana: 5, factor: 0.5 },
  asedio: { vida: 4500, aparece: 45, ciclo: 75, critica: 0.33, resiste: 0.25 },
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
  const ronda = G.iniciarAsedio;
  G.iniciarAsedio = function () {
    ronda.call(this);
    for (const p of this.players.values()) p._ctrlOV = null;
    if (!this.as) return;
    // Un campamento a la vez: parte por un lado al azar y va alternando
    this.as.turno = Math.random() < 0.5 ? 0 : 1; this.as.prox = OV.asedio.aparece;
    for (const C of this.as.campos) C.sale = Infinity;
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
  };
  // ---- resistencia de la caja (Seba 22-12)
  G.resisteCaja = function (eq) {
    const q = (e) => { const u = this.as.cajas[e]; return u.hp / u.maxHp <= OV.asedio.critica; };
    return q(eq) && !q(eq === 'A' ? 'B' : 'A');
  };
  const danoCaja = G.asDanoCaja;
  G.asDanoCaja = function (u, amt, src, o) {
    const a = danoCaja.call(this, u, amt, src, o);
    return u.cajaAsedio && a > 0 && this.resisteCaja(u.owner) ? a * (1 - OV.asedio.resiste) : a;
  };
  const snap = G.asSnap;
  G.asSnap = function () {
    const S = this.as, s = snap.call(this), C = S.campos.find(c => c.tropas.some(u => u.alive && u.owner === 'N'));
    s.cp = C ? [C.s, 0] : [S.campos[S.turno].s, Number.isFinite(S.prox) ? Math.max(1, Math.ceil(S.prox - this.combatTime)) : 0];
    s.es = ['A', 'B'].map(e => this.resisteCaja(e) ? 1 : 0);
    return s;
  };
}
