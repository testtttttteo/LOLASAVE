// =====================================================================
//  TREELINE — INDICADOR DE LA PASIVA (Seba 22-12: «la pasiva de Maidas
//  no tiene indicador»). Todos los héroes muestran la suya en el mismo
//  lugar: ícono con borde dorado cuando está lista o activa, cuenta
//  (2/3) si se junta, y segundos si está en recarga.
//  Viaja en un solo número: cuenta (10 bits) · tope (7) · segundos (6) · activa (1)
// =====================================================================
{
  const f = (n = 0, de = 0, cd = 0, on = false) => Math.min(1023, Math.max(0, Math.floor(n))) + Math.min(127, de) * 1024 + Math.min(63, Math.max(0, Math.ceil(cd))) * 131072 + (on ? 8388608 : 0);
  Game.prototype.snapPasiva = function (p) {
    const k = HEROES[p.build?.heroe]?.pasiva, fx = p.fx || {}, T = this.combatTime, P = PASIVAS[k], falta = (t) => Math.max(0, (t || 0) - T);
    if (!P || !p.alive) return 0;
    switch (k) {
      case 'sangreReal': return f(p.maidasN, P.cada, 0, (p.maidasN || 0) === P.cada - 1);
      case 'ecosSmok': return f(p.smokN, P.cada, 0, (p.smokN || 0) === P.cada - 1);
      case 'flotar': return f(p.flotarN, 3, fx.flotar ? 0 : falta(p.flotarCd), !!fx.flotar);
      case 'estrelladaEliza': return p.elizaLista ? f(3, 3, 0, true) : f(p.elizaN, 3);
      case 'gotasOra': return f(p.gotasOra, 3, 0, (p.gotasOra || 0) === 2);
      case 'cartuchoDoble': return f((p.tirosEscopeta || 0) % 4, 4, 0, (p.tirosEscopeta || 0) % 4 === 3);
      case 'templeEnano': return f(p.golpesAldor, P.cada, 0, !!fx.templeAldor);
      case 'sedArcana': { const m = this.medidorSed(p); return f(m[0] < 0 ? 0 : m[0], 100, m[0] < 0 ? m[1] : 0); }
      case 'partesParts': return f(0, 0, falta(p.partsCd), falta(p.partsCd) <= 0);
      case 'ratasIkik': return f(0, 0, falta(p.ratasIkikCd), falta(p.ratasIkikCd) <= 0);
      case 'reservaMaya': return f(p.cargasMaya, P.cargas, falta(p.salvaMayaHasta), (p.cargasMaya || 0) >= P.cargas);
      case 'grimorioClare': return f(p.espiritusClare, HABILIDADES.espiritusClare.n, p.grimorioCdClare || 0, !(p.grimorioCdClare > 0));
      case 'yetiAnya': return f(p.golpesAnya, P.golpes, p.yetiCdAnya || 0, this.units.some(u => u.alive && u.kind === 'yetiAnya' && u.owner === p.id));
      case 'juicioDorado': return f(0, 0, falta(p.juicioCd), falta(p.juicioCd) <= 0);
      case 'pasoEnFalso': return f(0, 0, falta(p.pasoCd), falta(p.pasoCd) <= 0);
      case 'recargaMiller': return f(0, 0, falta(p.recargaMillerT), falta(p.recargaMillerT) <= 0);
      case 'resacaTon': return f(0, 0, falta(p.resacaCd), falta(p.resacaCd) <= 0);
      case 'impulsoReuk': return f(0, 0, 0, !!fx.impulsoReuk);
      case 'ritmoKaio': return f(0, 0, 0, this.kaioPas(p) > 0);
      case 'dosVidasBipper': return p.bp && p.bp.mago ? f(p.bp.n, HABILIDADES.robotBipper.golpesVolver, 0, p.bp.n >= HABILIDADES.robotBipper.golpesVolver) : f(0, 0, 0, true);
      case 'portalesHenrik': { const n = p.portalesH ? p.portalesH.quedan : 2; return f(n, 2, 0, n > 0); }
      case 'monedasPippin': return f(p.monedasPippin, 0, 0, (p.monedasPippin || 0) > 0);
      case 'ecoArgus': return f(this.manaArgus(p), 0, 0, this.manaArgus(p) >= 10);
      case 'desenvaineAzka': return f(0, 0, 0, T - (p.ultAtaqueAzka ?? -99) >= P.espera);
      case 'furiaRonin': return f(0, 0, 0, p.hp < p.st.vidaMax * P.umbral);
      case 'guardianOm': return f(0, 0, 0, this.desventajaOm(p));
      case 'duelo': return f(0, 0, 0, this.enDuelo(p));
      case 'corazaMagma': return f(0, 0, 0, !!p.magmaQuema);
      case 'resonancia': { const n = p.resonancia && T - p.resonancia.t <= 4 ? p.resonancia.n : 0; return f(n, 5, 0, n > 0); }
      case 'mantoSombras': return f(0, 0, 0, !!(this.bitsPasiva(p) & 524288) || [...this.players.values()].some(q => q.alive && this.teamOf(q.id) !== this.teamOf(p.id) && q.hp <= q.st.vidaMax * 0.25));
      case 'dueloBosque': return f(0, 0, 0, !!(this.bitsPasiva(p) & 262144));
      case 'regenBestial': return f(0, 0, 0, !!(this.bitsPasiva(p) & 1048576));
      case 'savia': return f(0, 0, 0, !!(this.bitsPasiva(p) & 2097152));
      case 'pasoSigiloso': return f(0, 0, 0, !!(this.bitsPasiva(p) & 4194304));
      case 'furiaBosque': return f(0, 0, 0, !!(this.bitsPasiva(p) & 8388608));
      case 'ultimoAliento': return f(0, 0, 0, !!(this.bitsPasiva(p) & 16777216));
      case 'pactoSangre': return f(0, 0, 0, !!fx.pacto);
      case 'nubeVoladora': return 0;   // se dibuja abajo con su propio porcentaje
      default: return f(0, 0, 0, true);   // siempre activa
    }
  };
}
// Casilla de la pasiva para el marcador lateral
function casillaPasiva(heroe, v) {
  const P = PASIVAS[HEROES[heroe]?.pasiva];
  if (!P) return '';
  const n = v % 1024, de = Math.floor(v / 1024) % 128, cd = Math.floor(v / 131072) % 64, on = v >= 8388608;
  return `<div class="est pas${cd > 0 ? ' cd' : on ? ' on' : ''}" title="${P.nombre}"><img alt="" src="${imgIcono(P.glifo, 'estBueno', 2)}"><span>${P.nombre}</span>${cd > 0 ? `<b class="seg">${cd}</b>` : de ? `<b>${de > 20 ? n : n + '/' + de}</b>` : n ? `<b>${n}</b>` : ''}</div>`;
}
