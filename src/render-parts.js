// =====================================================================
//  LOLA — DIBUJO DE PARTS (Seba 20-12). Tanque cosido de partes: máscara
//  de calavera con un clavo, brazo de carne remendado, guantelete azul con
//  calavera en la hombrera, panza con un parche morado y estrella dorada,
//  bufanda roja y pata de palo. Todo en imágenes guardadas.
// =====================================================================

// Seba (20-12, r2): más cariño — modelo por capas (pata de palo, pierna con bota, brazo remendado, guantelete con calavera, panza con parche),
// armado en poses: caminar (solo los pies), puñetazo, agachado con la boca abierta, gordo (con alguien adentro) y brazos arriba (remiendo)
const PARTS_POSES = {
  base0: ['..........................................', '..........................................', '..........................................', '..........................................', '.................mm.......................', '................mWWm......................', '.................mm.k.....................', '...............qqqqqqq4...................', '..............qqqqqqqqq4..................', '.............qq4qqqqqq4q4.................', '.............q4kkk4qkkk43.................', '.............q4kyk44kyk43.................', '.............qq4k4qq4k443.................', '.............q44qq4k4q443...qqqq..........', '..............4kqkqkqkq3...qkqqkb.........', '...444......RRRk4k4k4k3RR..qqkkqBb........', '..44344...RRrRRRRRRRRRRRrRbBqqqBBcb.......', '..434434.RRrRRq444444444RRbBBBBBBBcb......', '..4kk443.Rr3q4q44y44k44443bBcBBBcBBb......', '..344k43..3qPPPk4k44k444443bBBBBBBb.......', '...34443..3qPkPPk44k44q44432bBcBBb........', '...44343.3q4PPkPPkDDDDqq4432bBBBBb........', '...344k3.3q44kkkkDDIyDD44432bcBcBb........', '...43k43.3q444444DIyOyD4432bBBBBBBb.......', '..434443.34444444DDIyDD443bcBcBcBcbb......', '..4q44443234444444DkDD4443bBBBBBBBBb......', '..44q4443.2344444444k4y432bbcbcbcbbb......', '..k4k4k43.22334444444443322bbbbbbbb.......', '...k.k.k...wwqwwwwwOwwwqwww...............', '...........nnnnn1nRRRnn1nnnn..............', '...........WmWy.......nnnnn...............', '...........WmW........n3443...............', '...........wWw........434k43..............', '...........Wmw........434443..............', '...........mWw........3q4443..............', '............wwWww.....wwwwwww.............', '...........wwwwwww....wwWWWww.............', '..........................................'],
  base1: ['..........................................', '..........................................', '..........................................', '..........................................', '.................mm.......................', '................mWWm......................', '.................mm.k.....................', '...............qqqqqqq4...................', '..............qqqqqqqqq4..................', '.............qq4qqqqqq4q4.................', '.............q4kkk4qkkk43.................', '.............q4kyk44kyk43.................', '.............qq4k4qq4k443.................', '.............q44qq4k4q443...qqqq..........', '..............4kqkqkqkq3...qkqqkb.........', '...444......RRRk4k4k4k3RR..qqkkqBb........', '..44344...RRrRRRRRRRRRRRrRbBqqqBBcb.......', '..434434.RRrRRq444444444RRbBBBBBBBcb......', '..4kk443.Rr3q4q44y44k44443bBcBBBcBBb......', '..344k43..3qPPPk4k44k444443bBBBBBBb.......', '...34443..3qPkPPk44k44q44432bBcBBb........', '...44343.3q4PPkPPkDDDDqq4432bBBBBb........', '...344k3.3q44kkkkDDIyDD44432bcBcBb........', '...43k43.3q444444DIyOyD4432bBBBBBBb.......', '..434443.34444444DDIyDD443bcBcBcBcbb......', '..4q44443234444444DkDD4443bBBBBBBBBb......', '..44q4443.2344444444k4y432bbcbcbcbbb......', '..k4k4k43.22334444444443322bbbbbbbb.......', '...k.k.k...wwqwwwwwOwwwqwww...............', '...........nnnnn1nRRRnn1nnnn..............', '...........WmWy.......nnnnn...............', '...........WmW........n3443...............', '...........wwWww......434k43..............', '...........wwwwwww....434443..............', '......................3q4443..............', '......................wwwwwww.............', '......................wwWWWww.............', '..........................................'],
  base2: ['..........................................', '..........................................', '..........................................', '..........................................', '.................mm.......................', '................mWWm......................', '.................mm.k.....................', '...............qqqqqqq4...................', '..............qqqqqqqqq4..................', '.............qq4qqqqqq4q4.................', '.............q4kkk4qkkk43.................', '.............q4kyk44kyk43.................', '.............qq4k4qq4k443.................', '.............q44qq4k4q443...qqqq..........', '..............4kqkqkqkq3...qkqqkb.........', '...444......RRRk4k4k4k3RR..qqkkqBb........', '..44344...RRrRRRRRRRRRRRrRbBqqqBBcb.......', '..434434.RRrRRq444444444RRbBBBBBBBcb......', '..4kk443.Rr3q4q44y44k44443bBcBBBcBBb......', '..344k43..3qPPPk4k44k444443bBBBBBBb.......', '...34443..3qPkPPk44k44q44432bBcBBb........', '...44343.3q4PPkPPkDDDDqq4432bBBBBb........', '...344k3.3q44kkkkDDIyDD44432bcBcBb........', '...43k43.3q444444DIyOyD4432bBBBBBBb.......', '..434443.34444444DDIyDD443bcBcBcBcbb......', '..4q44443234444444DkDD4443bBBBBBBBBb......', '..44q4443.2344444444k4y432bbcbcbcbbb......', '..k4k4k43.22334444444443322bbbbbbbb.......', '...k.k.k...wwqwwwwwOwwwqwww...............', '...........nnnnn1nRRRnn1nnnn..............', '...........WmWy.......nnnnn...............', '...........WmW........434k43..............', '...........wWw........434443..............', '...........Wmw........3q4443..............', '...........mWw........wwwwwww.............', '............wwWww.....wwWWWww.............', '...........wwwwwww........................', '..........................................'],
  golpe: ['..........................................', '..........................................', '..........................................', '..........................................', '..................mm......................', '.................mWWm.....................', '..................mm.k....................', '................qqqqqqq4..................', '...............qqqqqqqqq4.................', '..............qq4qqqqqq4q4................', '..............q4kkk4qkkk43................', '..............q4kyk44kyk43................', '..............qq4k4qq4k443................', '..............q44qq4k4q443..qqqq..........', '...............4kqkqkqkq3..qkqqkb.........', '..444.......RRRRk4k4k4k3R..qqkkqBb........', '.44344....RRrRRRRRRRRRRRrRbBqqqBBbBBBBBBb.', '.434434..RRrRRq444444444RRbBBBBBBBbBcBBb..', '.4kk443..Rr3q4q44y44k44443bBcBBBcBbBBBBb..', '.344k43...3qPPPk4k44k4444432bBBBBBbcBcBb..', '..34443...3qPkPPk44k44q44432bBBBBbBBBBBBb.', '..44343..3q4PPkPPkDDDDqq4432bBBBbcBcBcBcbb', '..344k3..3q44kkkkDDIyDD44432....bBBBBBBBBb', '..43k43..3q444444DIyOyD44322....bbcbcbcbbb', '.434443..34444444DDIyDD44322.....bbbbbbbb.', '.4q44443.234444444DkDD444322..............', '.44q4443..2344444444k4y43222..............', '.k4k4k43..22334444444443322...............', '..k.k.k....wwqwwwwwOwwwqwww...............', '...........nnnnn1nRRRnn1nnnn..............', '...........WmWy.......nnnnn...............', '...........WmW........n3443...............', '...........wWw........434k43..............', '...........Wmw........434443..............', '...........mWw........3q4443..............', '............wwWww.....wwwwwww.............', '...........wwwwwww....wwWWWww.............', '..........................................'],
  agacha: ['..........................................', '..........................................', '..........................................', '..........................................', '..........................................', '..........................................', '..........................................', '..........................................', '....................mm....................', '...................mWWm...................', '....................mm.k..................', '..................qqqqqqq4................', '.................qqqqqqqqq4...............', '................qq4qqqqqq4q4..............', '................q4kkk4qkkk43..............', '................q4kyk44kyk43..............', '................qq4k4qq4k443qqqq..........', '................q4kkkkkkkk4qkqqkb.........', '...444......RRRRR4kReeeeRk3qqkkqBb........', '..44344...RRrRRRRRkkRRRRkkbBqqqBBcb.......', '..434434.RRrRRq44444q4q4qRbBBBBBBBcb......', '..4kk443.Rr3q4q44y44k44443bBcBBBcBBb......', '..344k43..3qPPPk4k44k444443bBBBBBBb.......', '...34443..3qPkPPk44k44q44432bBcBBb........', '...44343.3q4PPkPPkDDDDqq4432bBBBBb........', '...344k3.3q44kkkkDDIyDD44432bcBcBb........', '...43k43.3q444444DIyOyD4432bBBBBBBb.......', '..434443.34444444DDIyDD443bcBcBcBcbb......', '..4q44443234444444DkDD4443bBBBBBBBBb......', '..44q4443.2344444444k4y432bbcbcbcbbb......', '..k4k4k43.22334444444443322bbbbbbbb.......', '...k.k.k..nwwqwwwwwOwwwqwwwnn.............', '..........Wnnnnn1nRRRnn1nnn4..............', '.........WmW..............344.............', '.........wWw.............43444............', '.........Wmw.............44344............', '........wwWww............33333............', '........wwwwww...........22222............'],
  gordo0: ['..........................................', '..........................................', '..........................................', '..........................................', '.................mm.......................', '................mWWm......................', '.................mm.k.....................', '...............qqqqqqq4...................', '..............qqqqqqqqq4..................', '.............qq4qqqqqq4q4.................', '.............q4kkk4qkkk43.................', '.............q4kyk44kyk43.................', '.............qq4k4qq4k443.................', '.............q44qq4k4q443...qqqq..........', '..............4kqkqkqkq3...qkqqkb.........', '...444......RRRk4k4k4k3RR..qqkkqBb........', '..44344...RRr3344444444433bBqqqBBcb.......', '..434434.RR344444444444444bBBBBBBBcb......', '..4kk443.R3444444444444444bBcBBBcBBb......', '..344k43.344444444444444444bBBBBBBb.......', '...3444334444444444444444443bBcBBb........', '...443433444k444k444k444k333bBBBBb........', '...344k244k444k44DDDDDk333k3bcBcBb........', '...43k4324444444DDIyIDD3333bBBBBBBb.......', '..43444324444444DIyOyID333bcBcBcBcbb......', '..4q444432444444DDIyIDD333bBBBBBBBBb......', '..44q4443.2443333DDDDD3322bbcbcbcbbb......', '..k4k4k43.22333333333322222bbbbbbbb.......', '...k.k.k...ww2233333222222w...............', '...........nnnnn1nR2Rnn1nnnn..............', '...........WmWy.......nnnnn...............', '...........WmW........n3443...............', '...........wWw........434k43..............', '...........Wmw........434443..............', '...........mWw........3q4443..............', '............wwWww.....wwwwwww.............', '...........wwwwwww....wwWWWww.............', '..........................................'],
  gordo1: ['..........................................', '..........................................', '..........................................', '..........................................', '.................mm.......................', '................mWWm......................', '.................mm.k.....................', '...............qqqqqqq4...................', '..............qqqqqqqqq4..................', '.............qq4qqqqqq4q4.................', '.............q4kkk4qkkk43.................', '.............q4kyk44kyk43.................', '.............qq4k4qq4k443.................', '.............q44qq4k4q443...qqqq..........', '..............4kqkqkqkq3...qkqqkb.........', '...444......RRRk4k4k4k3RR..qqkkqBb........', '..44344...RRr3344444444433bBqqqBBcb.......', '..434434.RR344444444444444bBBBBBBBcb......', '..4kk443.R3444444444444444bBcBBBcBBb......', '..344k43.344444444444444444bBBBBBBb.......', '...3444334444444444444444443bBcBBb........', '...443433444k444k444k444k333bBBBBb........', '...344k244k444k44DDDDDk333k3bcBcBb........', '...43k4324444444DDIyIDD3333bBBBBBBb.......', '..43444324444444DIyOyID333bcBcBcBcbb......', '..4q444432444444DDIyIDD333bBBBBBBBBb......', '..44q4443.2443333DDDDD3322bbcbcbcbbb......', '..k4k4k43.22333333333322222bbbbbbbb.......', '...k.k.k...ww2233333222222w...............', '...........nnnnn1nR2Rnn1nnnn..............', '...........WmWy.......nnnnn...............', '...........WmW........n3443...............', '...........wwWww......434k43..............', '...........wwwwwww....434443..............', '......................3q4443..............', '......................wwwwwww.............', '......................wwWWWww.............', '..........................................'],
  gordo2: ['..........................................', '..........................................', '..........................................', '..........................................', '.................mm.......................', '................mWWm......................', '.................mm.k.....................', '...............qqqqqqq4...................', '..............qqqqqqqqq4..................', '.............qq4qqqqqq4q4.................', '.............q4kkk4qkkk43.................', '.............q4kyk44kyk43.................', '.............qq4k4qq4k443.................', '.............q44qq4k4q443...qqqq..........', '..............4kqkqkqkq3...qkqqkb.........', '...444......RRRk4k4k4k3RR..qqkkqBb........', '..44344...RRr3344444444433bBqqqBBcb.......', '..434434.RR344444444444444bBBBBBBBcb......', '..4kk443.R3444444444444444bBcBBBcBBb......', '..344k43.344444444444444444bBBBBBBb.......', '...3444334444444444444444443bBcBBb........', '...443433444k444k444k444k333bBBBBb........', '...344k244k444k44DDDDDk333k3bcBcBb........', '...43k4324444444DDIyIDD3333bBBBBBBb.......', '..43444324444444DIyOyID333bcBcBcBcbb......', '..4q444432444444DDIyIDD333bBBBBBBBBb......', '..44q4443.2443333DDDDD3322bbcbcbcbbb......', '..k4k4k43.22333333333322222bbbbbbbb.......', '...k.k.k...ww2233333222222w...............', '...........nnnnn1nR2Rnn1nnnn..............', '...........WmWy.......nnnnn...............', '...........WmW........434k43..............', '...........wWw........434443..............', '...........Wmw........3q4443..............', '...........mWw........wwwwwww.............', '............wwWww.....wwWWWww.............', '...........wwwwwww........................', '..........................................'],
  flex: ['..........................................', '..........................................', '..........................................', '..........................................', '.................mm.......................', '................mWWm......................', '.................mm.k.....................', '...............qqqqqqq4...................', '..............qqqqqqqqq4..................', '.............qq4qqqqqq4q4...qqqq..........', '...444.......q4kkk4qkkk43..qkqqkb.........', '..44344......q4kyk44kyk43..qqkkqBb........', '..434434.....qq4k4qq4k443.bBqqqBBcb.......', '..4kk443.....q44qq4k4q443.bBBBBBBBcb......', '..344k43......4kqkqkqkq3..bBcBBBcBBb......', '...34443....RRRk4k4k4k3RR..bBBBBBBb.......', '...44343..RRrRRRRRRRRRRRrRR.bBcBBb........', '...344k3.RRrRRq444444444RRrRbBBBBb........', '...43k43.Rr3q4q44y44k444433RbcBcBb........', '..434443..3qPPPk4k44k444443bBBBBBBb.......', '..4q44443.3qPkPPk44k44q444bcBcBcBcbb......', '..44q44433q4PPkPPkDDDDqq44bBBBBBBBBb......', '..k4k4k433q44kkkkDDIyDD444bbcbcbcbbb......', '...k.k.k.3q444444DIyOyD4432bbbbbbbb.......', '.........34444444DDIyDD44322..............', '.........234444444DkDD444322..............', '..........2344444444k4y43222..............', '..........22334444444443322...............', '...........wwqwwwwwOwwwqwww...............', '...........nnnnn1nRRRnn1nnnn..............', '...........WmWy.......nnnnn...............', '...........WmW........n3443...............', '...........wWw........434k43..............', '...........Wmw........434443..............', '...........mWw........3q4443..............', '............wwWww.....wwwwwww.............', '...........wwwwwww....wwWWWww.............', '..........................................'],
};
const PARTS_ANCLA = 18;   // x del centro del torso en el lienzo (para que no salte al girar)
function partsCuerpo(k) { return grandeDe('parts2' + k, 42, 38, PARTS_POSES[k]); }
// Partes sueltas del Rearmado: central (torso con la estrella), máscara, brazo de carne, guantelete y pata de palo
const PARTS_PIEZAS = [
  ['.qqqqq.', 'qqqqqqq', 'qkkqkkq', 'qyk.qyk', 'qqqkqqq', 'qkqkqkq', '.qqqqq.'],
  ['..44...', '.4344..', '.4434..', '.3443..', '.4434..', '.34443.', '..k4k..'],
  ['.bbb...', 'bBBcb..', 'bBBBBb.', '.bBcBb.', '.bBBBb.', 'bcBcBcb', '.bbbbb.'],
  ['..Wm...', '..WmW..', '..wW...', '..Wm...', '.wwWww.'],
];
const PARTS_NUCLEO = ['..RRRRR..', '.R34444R.', '3444DDD43', '344DDyDD4', '34DDyOyD4', '344DDyDD4', '3444DDD43', '.wwwwwww.', '..nnnnn..'];
const PARTS_GANCHO = ['.33..', '3..3.', '...3.', '..33.', '.4...'];
Object.assign(CAPAS, { cuerpoParts: L(Object.fromEntries(PARTS_POSES.base0.slice(5, 29).map((r, i) => [i, r.slice(6, 26)]))) });
Object.assign(APARIENCIA, { parts: { piel: OCULTO, back: [[], []], cuerpo: [['cuerpoParts'], ['cuerpoParts']], cabeza: [[], []] } });
Object.assign(FONDOS, { parts: ['r', 'D'] });
Object.assign(GLIFOS, {
  escudosParts: ['..ccc....', '.c...c...', 'c.444.c..', 'c.4kk.vvv', 'c.444v...', '.c..v.44.', '..cv.4kk4', '...v.444.', '....v....'],
  ganchoParts:  ['......33.', '.....3..3', '........3', '......33.', '.....4...', '....4....', '...4.....', '..4......', 'WW.......'],
  lenguaParts:  ['..qqqqq..', '.qkkqkkq.', '.qyk.qyk.', '.qqRRRqq.', '..qReRq..', '...ReR...', '...ReRR..', '....eRRe.', '.....eRe.'],
  partesParts:  ['.qq...bb.', 'qkkq.bBBb', '.qq...bb.', '....D....', '...DyD...', '....D....', '.44...Wm.', '4344..Wm.', '.44..wwW.'],
});
function partsImg(F, k) { return grandeDe('partsI_' + k, F[0].length, F.length, F).der; }

class PartsRender {
  dibujaParts(p, cx, cy, izq, moviendo, sw, sube) {
    const g = this.g, T = this.time, b = p.par || 0, carga = !!(b & 16), canal = !!(b & 4);
    const swT = sw && sw.t > 0 ? sw.tipo : null;
    const lengua = swT === 'lenguaParts' || (this.vistaZonas || []).some(z => z.kind === 'lenguaParts' && z.owner === p.id);
    const paso = moviendo ? Math.floor(T * 5) % 3 : 0;
    const pose = carga ? 'gordo' + paso : lengua ? 'agacha' : canal ? 'flex' : (swT === 'punoParts' || swT === 'ganchoParts' || (b & 8)) ? 'golpe' : 'base' + paso;
    const img = partsCuerpo(pose)[izq ? 'izq' : 'der'], W = img.width;
    const lx = Math.round(cx) - (izq ? W - PARTS_ANCLA : PARTS_ANCLA), ly = Math.round(cy) + 8 - 36 - sube;   // el torso queda fijo al girar y al caminar
    if (canal) { g.globalAlpha = 0.5 + 0.3 * Math.sin(T * 20); this.ring(Math.round(cx), ly + 24, 18, PALETA.acero2, 1, 2); g.globalAlpha = 1; }
    if (carga) {   // gordo: la panza respira y lo de adentro patalea
      const k = 1 + 0.04 * Math.sin(T * 12), w2 = Math.round(W * k);
      g.drawImage(img, lx - Math.round((w2 - W) / 2), ly, w2, img.height);
      const al = !!(b & 32), col = al ? PALETA.bosque2 : PALETA.carmesi1, bx = Math.round(cx) + (izq ? -1 : 1), by = ly + 24;
      g.globalAlpha = 0.3 + 0.2 * Math.sin(T * 9); this.bolaPixel(bx + Math.round(Math.sin(T * 7) * 3), by + Math.round(Math.cos(T * 5)), 4, col); g.globalAlpha = 1;
      const prog = ((b >> 6) & 31) / 31, bw = 24, x0 = Math.round(cx) - (bw >> 1), y0 = Math.round(cy) + 12;   // tiempo que le queda adentro
      g.fillStyle = PALETA.tinta; g.fillRect(x0 - 1, y0 - 1, bw + 2, 5);
      g.fillStyle = PALETA.noche; g.fillRect(x0, y0, bw, 3);
      g.fillStyle = col; g.fillRect(x0, y0, Math.round(bw * (1 - prog)), 3);
      const marca = Math.round(bw * (1 - HABILIDADES.lenguaParts.temprano / HABILIDADES.lenguaParts.dur));   // desde aquí el escupitajo pega completo
      g.fillStyle = PALETA.pergamino2; g.fillRect(x0 + marca, y0 - 1, 1, 5);
      this.retratoEngullidoParts(p, cx, ly, al, prog);
    } else g.drawImage(img, lx, ly);
    if (swT === 'punoParts' && sw.t > sw.T * 0.5) {   // destello del puñetazo
      const fx = Math.round(cx) + (izq ? -22 : 22), fy = ly + 26;
      g.fillStyle = PALETA.pergamino2; for (let i = 0; i < 5; i++) { const a = i * 1.25; g.fillRect(Math.round(fx + Math.cos(a) * 4), Math.round(fy + Math.sin(a) * 3), 1, 1); }
    }
    if (b & 3) {   // escudos: verde contra básicos, morado contra habilidades
      const ex = Math.round(cx), ey = ly + 22;
      if (b & 1) { g.globalAlpha = 0.55 + 0.2 * Math.sin(T * 6); this.ring(ex, ey, 20, PALETA.bosque2, 1, 1); this.discDither(ex, ey, 19, PALETA.bosque1, 4, Math.floor(T * 3)); }
      if (b & 2) { g.globalAlpha = 0.6 + 0.2 * Math.sin(T * 6 + 2); this.ring(ex, ey, 23, PALETA.magia, 1, 1); g.fillStyle = PALETA.magia; for (let i = 0; i < 4; i++) { const a = T * 2 + i * Math.PI / 2; g.fillRect(Math.round(ex + Math.cos(a) * 23), Math.round(ey + Math.sin(a) * 23), 2, 2); } }
      g.globalAlpha = 1;
    }
  }
  // Seba (20-12, r2): el retrato del engullido como un estado sobre Parts (marco verde si es aliado, rojo si es enemigo; el borde se vacía con el tiempo)
  retratoEngullidoParts(p, cx, ly, al, prog) {
    const q = (this.vistaPj || []).find(o => o.id !== p.id && (o.par & 4096) && Math.abs(o.x - p.x) < 4 && Math.abs(o.y - p.y) < 4);
    const m = q && this.metaVista && this.metaVista.get(q.id);
    if (!m || !m.build) return;
    const c = caraHeroe(m.build.heroe, m.colorIdx || 0), g = this.g, s = 14, x = Math.round(cx) + 16, y = ly - 14, col = al ? PALETA.bosque2 : PALETA.carmesi1;
    g.fillStyle = PALETA.tinta; g.fillRect(x - 2, y - 2, s + 4, s + 4);
    g.fillStyle = PALETA.noche; g.fillRect(x - 1, y - 1, s + 2, s + 2);
    const per = (s + 1) * 4, n = Math.round(per * (1 - prog));   // borde que se vacía
    g.fillStyle = col;
    for (let i = 0; i < n; i++) { const t = i; if (t <= s) g.fillRect(x - 1 + t, y - 1, 1, 1); else if (t <= 2 * s + 1) g.fillRect(x + s, y - 1 + t - s - 1, 1, 1); else if (t <= 3 * s + 2) g.fillRect(x + s - (t - 2 * s - 2), y + s, 1, 1); else g.fillRect(x - 1, y + s - (t - 3 * s - 3), 1, 1); }
    g.drawImage(c, x, y, s, s);
  }
  zonaParts(z, cx, cy) {
    const g = this.g, T = this.time;
    if (z.kind === 'ganchoParts') {   // cadena desde la mano hasta el gancho
      const dir = Math.cos(z.a || 0) < 0 ? -1 : 1, ox = this.gx(z.ox) + dir * 19, oy = this.gy(z.oy) - 4, tx = cx, ty = cy - 8, d = Math.hypot(tx - ox, ty - oy), n = Math.floor(d / 3);
      for (let i = 0; i <= n; i++) { const k = i / Math.max(1, n); g.fillStyle = i & 1 ? PALETA.piedra3 : PALETA.piedra1; g.fillRect(Math.round(ox + (tx - ox) * k), Math.round(oy + (ty - oy) * k), 2, 2); }
      const gi = partsImg(PARTS_GANCHO, 'gancho'); g.drawImage(gi, tx - 3, ty - 3);
      return true;
    }
    if (z.kind === 'lenguaParts') {   // lengua rosada que sale de la boca
      const dir = Math.cos(z.a || 0) < 0 ? -1 : 1, ox = this.gx(z.ox) + dir * 3, oy = this.gy(z.oy) - 10, tx = cx, ty = cy - 10, d = Math.hypot(tx - ox, ty - oy), n = Math.max(1, Math.floor(d / 2));
      for (let i = 0; i <= n; i++) { const k = i / n, w = Math.sin(k * 9 + T * 20) * 1.5; g.fillStyle = PALETA.carmesi1; g.fillRect(Math.round(ox + (tx - ox) * k), Math.round(oy + (ty - oy) * k + w), 3, 2); g.fillStyle = PALETA.carmesi2; g.fillRect(Math.round(ox + (tx - ox) * k), Math.round(oy + (ty - oy) * k + w), 2, 1); }
      g.fillStyle = PALETA.carmesi2; g.fillRect(tx - 2, ty - 2, 5, 5); g.fillStyle = PALETA.pergamino2; g.fillRect(tx - 1, ty - 1, 1, 1);
      return true;
    }
    return false;
  }
  fxParts(f, t, cx, cy) {
    const g = this.g;
    switch (f.k) {
      case 'punoParts': { g.globalAlpha = 1 - t; this.ring(cx, cy - 6, 4 + Math.round(t * 10), PALETA.pergamino2, 1, 1); g.globalAlpha = 1; return true; }
      case 'escudosParts': { g.globalAlpha = 1 - t; this.ring(cx, cy - 12, 10 + Math.round(t * 12), PALETA.bosque2, 1, 1); this.ring(cx, cy - 12, 13 + Math.round(t * 14), PALETA.magia, 1, 1); g.globalAlpha = 1; return true; }
      case 'estallaEscudoParts': {   // estallan tornillos, tablas y trapos
        const R = Math.round((f.r || 95) * ESC), col = f.hab ? PALETA.magia : PALETA.bosque2;
        g.globalAlpha = Math.max(0, 0.5 - t); this.bolaPixel(cx, cy - 6, Math.round(R * (0.4 + t * 0.6)), col); g.globalAlpha = 1 - t;
        this.ring(cx, cy - 6, Math.round(R * (0.5 + t * 0.6)), col, 1, 2);
        for (let i = 0; i < 10; i++) { const a = i * 0.63 + (f.x || 0) * 0.01, d = 6 + t * R; g.fillStyle = i % 3 === 0 ? PALETA.madera1 : i % 3 === 1 ? PALETA.piedra3 : PALETA.carmesi1; g.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy - 6 + Math.sin(a) * d * 0.7 - Math.sin(t * Math.PI) * 6), 2, 2); }
        g.globalAlpha = 1; return true;
      }
      case 'engulleParts': { g.globalAlpha = 1 - t; this.ring(cx, cy - 14, 6 + Math.round(t * 10), f.al ? PALETA.bosque2 : PALETA.carmesi1, 1, 2); g.globalAlpha = 1; return true; }
      case 'escupeParts': {   // vuela en arco y salpica donde cae
        const x2 = this.gx(f.x2), y2 = this.gy(f.y2), R = Math.round((f.r || 60) * ESC);
        if (t < 0.35) { const k = t / 0.35; g.fillStyle = PALETA.carmesi1; for (let i = 0; i < 4; i++) { const q = Math.max(0, k - i * 0.08); g.fillRect(Math.round(cx + (x2 - cx) * q), Math.round(cy - 20 + (y2 - cy + 14) * q - Math.sin(q * Math.PI) * 14), 3, 3); } }
        else { const k = (t - 0.35) / 0.65; g.globalAlpha = 1 - k; this.ring(x2, y2, Math.round(R * (0.4 + k * 0.7)), PALETA.carmesi1, 1, 2); g.fillStyle = PALETA.carmesi2; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.fillRect(Math.round(x2 + Math.cos(a) * R * k), Math.round(y2 + Math.sin(a) * R * k * 0.6), 2, 2); } g.globalAlpha = 1; }
        return true;
      }
      case 'divideParts': { g.globalAlpha = 1 - t; this.bolaPixel(cx, cy - 10, 6 + Math.round(t * 14), PALETA.pergamino2); g.fillStyle = PALETA.madera1; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.fillRect(Math.round(cx + Math.cos(a) * t * 24), Math.round(cy - 10 + Math.sin(a) * t * 16), 2, 2); } g.globalAlpha = 1; return true; }
      case 'vuelveParts': { g.globalAlpha = 1 - t; this.ring(cx, cy - 12, 4 + Math.round(t * 20), PALETA.pergamino2, 1, 2); this.ring(cx, cy - 12, 2 + Math.round(t * 12), PALETA.oro2, 1, 1); g.globalAlpha = 1; return true; }
      case 'llegaParteParts': { g.globalAlpha = 1 - t; this.ring(cx, cy - 4, 3 + Math.round(t * 8), PALETA.oro2, 1, 1); g.globalAlpha = 1; return true; }
      case 'ganchoPega': { g.globalAlpha = 1 - t; g.fillStyle = PALETA.pergamino2; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.fillRect(Math.round(cx + Math.cos(a) * t * 8), Math.round(cy - 8 + Math.sin(a) * t * 8), 1, 1); } g.globalAlpha = 1; return true; }
    }
    return false;
  }
  // Partes del Rearmado (unidades): la central late; las otras caminan hacia ella
  drawParteParts(u) {
    const g = this.g, T = this.time, cx = this.gx(u.x), cy = this.gy(u.y);
    const nuc = u.kind === 'nucleoParts', img = nuc ? partsImg(PARTS_NUCLEO, 'nucleo') : partsImg(PARTS_PIEZAS[u.id % 4], 'pieza' + (u.id % 4));
    if (nuc) { const k = 0.5 + 0.5 * Math.sin(T * 6); g.globalAlpha = 0.25 + 0.25 * k; this.bolaPixel(cx, cy - 4, 9, PALETA.oro2); g.globalAlpha = 1; }
    const salta = nuc ? 0 : (Math.floor(T * 8 + u.id) & 1);
    const k = nuc ? 1.5 : 1.6, w = Math.round(img.width * k), h = Math.round(img.height * k);
    g.drawImage(img, cx - (w >> 1), cy - h + 3 - salta, w, h);
    const bw = 12, by = cy - h - 1, pct = Math.max(0, u.hp / (u.mh || 1));
    g.fillStyle = PALETA.tinta; g.fillRect(cx - bw / 2 - 1, by - 1, bw + 2, 4);
    g.fillStyle = PALETA.noche; g.fillRect(cx - bw / 2, by, bw, 2);
    g.fillStyle = nuc ? PALETA.oro2 : PALETA.pergamino0; g.fillRect(cx - bw / 2, by, Math.round(bw * pct), 2);
  }
}
for (const k of Object.getOwnPropertyNames(PartsRender.prototype)) if (k !== 'constructor') Renderer.prototype[k] = PartsRender.prototype[k];
