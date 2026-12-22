// =====================================================================
//  LOLA — DIBUJO DE PARTS (Seba 20-12). Tanque cosido de partes: máscara
//  de calavera con un clavo, brazo de carne remendado, guantelete azul con
//  calavera en la hombrera, panza con un parche morado y estrella dorada,
//  bufanda roja y pata de palo. Todo en imágenes guardadas.
// =====================================================================

// Seba (20-12, r2): más cariño — modelo por capas (pata de palo, pierna con bota, brazo remendado, guantelete con calavera, panza con parche),
// armado en poses: caminar (solo los pies), puñetazo, agachado con la boca abierta, gordo (con alguien adentro) y brazos arriba (remiendo)
const PARTS_FILAS = {"base0":["..........................................","................m44m......................","..................3.......................","..................3.......................","...............qqk3qqq....................","..............qqqqqqq4q4..................",".............qqq4qqqqq34..................",".............q4kkk4qkkk4..................","...........34qqkyk4qkyk43.................","...........43qqkkk4qkkk434................","............34qqqqkqqq433.qqqqq...........","............RR4qqkkqq43..qqqqqq4..........","...........ReR4kqkqkqk3r.qkkqkk4..........",".....PPPPprRRrR4k4k4k3rrrqkyqky4..........","....PPPPp4krr3rRRrr3rRR3ccqqkq4Bb.........","...PPPpp44PPPpk3k3333ReRcckqkqkBb.........","...PPpp44PPpPppkkk3333RrcccBBBBBb.........","...PPpp4kPpPPpmkk3k33kr3ccBBBBBBBb........","..PPpp43PpPPppmkkk3DDDDDccBBBBBBBb........","..PPpp4k4pPppmk3k3DDIyIDDBBBBBBBBb........","..PPpp3333pmm33kkkDIyyyIDBBBBBBBbb........","..Pppp333k33k333k3DyyOyyDBBBBBBbbBb.......",".PPppp333333333kkkDIyyyID2BBBBBbbbb.......",".Ppppp2323333332kkDDyIyDDkBBBBBbbbb.......",".pkpkpk22333333kkk2DDDDD21ByOyOyOyO.......","kkkkkkkk22322222k22k111k111BcBBBBBb.......",".PkpkpkwR222222kkk221111111cBcBBcBBb......","PpppppwwRR1112112qqq11111G.BBBBBBBbb......","ppppppwrWWWWWWWWqkqkqWWWWWWcBbBbBbBb......","pwpwpwprOwwwOwwwOq4qOwwwOwwBBbBbBbBb......","PwpwpwwRrW3wRR...kqk.lGGGGGbBbBbBbbb......",".w.w.wrR.WmwR........GGGGGGGb.b.b.b.......",".......R.WmwR.........GGGGGg..............",".........Wmw.........yOoOoOy..............",".........Wmw.........WmWWWWw..............",".........Wmw.........wWWWWWww.............","........wWWWw........kwwwwwwk.............",".........................................."],"gordo0":{"8":"...........34qqkyk4qkyk434................","9":"..........443qqkkk4qkkk434333.............","10":"........444434qqqqkqqq4333qqqqq...........","11":".......44444RR4qqkkqq4333qqqqqq4..........","12":"......44444ReR4kqkqkqk3r3qkkqkk4..........","13":".....44444rRRrR4k4k4k3rrrqkyqky42.........","14":"....P444444rr3rRRrr3rRR3ccqqkq4Bb.........","15":"...P4443kk33kk33kk33kReRcckqkqkBb2........","16":"...P44kk33kk33kk33kk33RrcccBBBBBb1........","17":"...P433333333333333333r3ccBBBBBBBb........","18":"..PP334333333333DDDDDDDDccBBBBBBBb........","19":"..P3333333333333DDIIyIIDDBBBBBBBBb1.......","20":"..P33333PPp33333DIIyyyIIDBBBBBBBbb1.......","21":"..Pp3333PpP33333DyyyOyyyDBBBBBBbbBb.......","22":".PPp2223ppm33333DIIyyyIID2BBBBBbbbb.......","23":".Ppp222333333332DIyyIyyID2BBBBBbbbb.......","24":".pkpk22333333332DDDDDDDDD2ByOyOyOyO.......","25":"kkkkk2222332223232222222222BcBBBBBb.......","26":".Pkpkp222332322222222121211cBcBBcBBb......","27":"Ppppppw2212222222qqq2121111BBBBBBBbb......","30":"PwpwpwwRrW3w11111kqk1111111bBbBbBbbb......","31":".w.w.wrR.WmwR..111111111GGGGb.b.b.b......."},"base1":{"27":"PpppppwwwW1112112qqq11111G.BBBBBBBbb......","30":"PwpwpwwRrWmwRR...kqk.lGGGGGbBbBbBbbb......","35":"........wWWWw........wWWWWWww.............","36":".....................kwwwwwwk............."},"gordo1":{"8":"...........34qqkyk4qkyk434................","9":"..........443qqkkk4qkkk434333.............","10":"........444434qqqqkqqq4333qqqqq...........","11":".......44444RR4qqkkqq4333qqqqqq4..........","12":"......44444ReR4kqkqkqk3r3qkkqkk4..........","13":".....44444rRRrR4k4k4k3rrrqkyqky42.........","14":"....P444444rr3rRRrr3rRR3ccqqkq4Bb.........","15":"...P4443kk33kk33kk33kReRcckqkqkBb2........","16":"...P44kk33kk33kk33kk33RrcccBBBBBb1........","17":"...P433333333333333333r3ccBBBBBBBb........","18":"..PP334333333333DDDDDDDDccBBBBBBBb........","19":"..P3333333333333DDIIyIIDDBBBBBBBBb1.......","20":"..P33333PPp33333DIIyyyIIDBBBBBBBbb1.......","21":"..Pp3333PpP33333DyyyOyyyDBBBBBBbbBb.......","22":".PPp2223ppm33333DIIyyyIID2BBBBBbbbb.......","23":".Ppp222333333332DIyyIyyID2BBBBBbbbb.......","24":".pkpk22333333332DDDDDDDDD2ByOyOyOyO.......","25":"kkkkk2222332223232222222222BcBBBBBb.......","26":".Pkpkp222332322222222121211cBcBBcBBb......","27":"Ppppppw2212222222qqq2121111BBBBBBBbb......","30":"PwpwpwwRrWmw11111kqk1111111bBbBbBbbb......","31":".w.w.wrR.WmwR..111111111GGGGb.b.b.b.......","35":"........wWWWw........wWWWWWww.............","36":".....................kwwwwwwk............."},"base2":{"30":"PwpwpwwRrW3wRR...kqk.GGGGGGbBbBbBbbb......","31":".w.w.wrR.WmwR.........GGGGGgb.b.b.b.......","32":".......R.WmwR........yOoOoOy..............","33":".........Wmw.........WmWWWWw..............","34":".........Wmw.........wWWWWWww.............","35":".........Wmw.........kwwwwwwk.............","36":"........wWWWw............................."},"gordo2":{"8":"...........34qqkyk4qkyk434................","9":"..........443qqkkk4qkkk434333.............","10":"........444434qqqqkqqq4333qqqqq...........","11":".......44444RR4qqkkqq4333qqqqqq4..........","12":"......44444ReR4kqkqkqk3r3qkkqkk4..........","13":".....44444rRRrR4k4k4k3rrrqkyqky42.........","14":"....P444444rr3rRRrr3rRR3ccqqkq4Bb.........","15":"...P4443kk33kk33kk33kReRcckqkqkBb2........","16":"...P44kk33kk33kk33kk33RrcccBBBBBb1........","17":"...P433333333333333333r3ccBBBBBBBb........","18":"..PP334333333333DDDDDDDDccBBBBBBBb........","19":"..P3333333333333DDIIyIIDDBBBBBBBBb1.......","20":"..P33333PPp33333DIIyyyIIDBBBBBBBbb1.......","21":"..Pp3333PpP33333DyyyOyyyDBBBBBBbbBb.......","22":".PPp2223ppm33333DIIyyyIID2BBBBBbbbb.......","23":".Ppp222333333332DIyyIyyID2BBBBBbbbb.......","24":".pkpk22333333332DDDDDDDDD2ByOyOyOyO.......","25":"kkkkk2222332223232222222222BcBBBBBb.......","26":".Pkpkp222332322222222121211cBcBBcBBb......","27":"Ppppppw2212222222qqq2121111BBBBBBBbb......","30":"PwpwpwwRrW3w11111kqk1111111bBbBbBbbb......","31":".w.w.wrR.WmwR..111111111GGGgb.b.b.b.......","32":".......R.WmwR........yOoOoOy..............","33":".........Wmw.........WmWWWWw..............","34":".........Wmw.........wWWWWWww.............","35":".........Wmw.........kwwwwwwk.............","36":"........wWWWw............................."},"golpe":{"1":".................m44m.....................","2":"...................3......................","3":"...................3......................","4":"................qqk3qqq...................","5":"...............qqqqqqq4q4.................","6":"..............qqq4qqqqq34.................","7":"..............q4kkk4qkkk4.................","8":"............34qqkyk4qkyk43................","9":"............43qqkkk4qkkk434...............","10":".............34qqqqkqqq433qqqqq...........","11":"............RRR4qqkkqq43.qqqqqq4..........","12":"...........ReRR4kqkqkqk3.qkkqkk4..........","13":".....PPPPprRRrRR4k4k4k3rrqkyqky4..........","14":"....PPPPp4krr3rRRrr3rRR33cqqkq4BbcBBBBBb..","15":"...PPPpp44PPPpk3k3333ReRcckqkqkyOBcBBcBBb.","16":"...PPpp44PPpPppkkk3333RrcccBBBBOoBBBBBBbb.","17":"...PPpp4kPpPPpmkk3k33kr3ccBBBBByOBbBbBbBb.","18":"..PPpp43PpPPppmkkk3DDDDD3BBBBBBOoBbBbBbBb.","19":"..PPpp4k4pPppmk3k3DDIyIDDBBBBBBooBbBbBbbb.","20":"..PPpp3333pmm33kkkDIyyyIDk2BBbBbbbbb.b.b..","21":"..pkpk333k33k333k3DyyOyyD2211.Bbbbb.......","22":".kkkkk333333333kkkDIyyyID2111.............","23":".kpkpk2323333332kkDDyIyDDk11..............","24":"Ppppppw22333333kkk2DDDDD2111..............","25":"ppppppww22322222k22k111k111...............","26":"pwpwpwprR222222kkk221111111...............","27":"PwpwpwwrRR1112112qqq11111G................","28":".w.w.wRrWWWWWWWWqkqkqWWWWWW...............","29":".....rRrOwwwOwwwOq4qOwwwOww...............","30":"......rRrW3wRR...kqk.lGGGGGG..............","31":"......rR.WmwR........GGGGGGG.............."},"agacha":{"1":"..........................................","2":"..........................................","3":"...............m44m.......................","4":".................3........................","5":".................3........................","6":"..............qqk3qqq.....................","7":".............qqqqqqq4q4...................","8":"............qqq4qqqqq34...................","9":"............q4kkk4qkkk4...................","10":"..........34qqkyk4qkyk43..................","11":"..........43qqkkk4qkkk434.................","12":"..........324qqqqkqqq4323.................","13":".............qkqkqkqk3....................","14":".............krrrrrrrk....qqqqq...........","15":"...........4RkrrRRRrrkR3.qqqqqq4..........","16":"..........4RekrReeeRrkRr2qkkqkk4..........","17":".....PPPp4rRRkrReeeRrkrrrqkyqky4..........","18":"....PPPp44PrrpkqkqkqkRR3ccqqkq4Bb.........","19":"...PPPP44PPpP343333343eRcckqkqkBb.........","20":"...PPpP4kPpPPpmkk3k33kRrccBBBBBBBb........","21":"..PPpp44PpPPppmkkk3DDDrDcBBBBBBBBb........","22":"..PPpp3k3pPppmk3k3DDIyIDcBBBBBBbBb........","23":"..PPpp3333pmm33kkkDIyyyIDBBBBBBbBb........","24":".PPppp333k33k333k3DyyOyyDBBBBBBbbbb.......","25":".ppppp323333333kkkDIyyyID2BBBBBBbbb.......","26":".pkpkp2223333323kkDDyIyDDkByOyOyOyO.......","27":"kkkkkkk22333322kkk2DDDDD221BcBBBBBb.......","28":".Pkpkpkw22333222k22k111k111cBcBBcBBb......","29":"Ppppppww2223222kkk221111111BBBBBBBbb......","30":"ppppppwRr21122221qqq111111GcBbBbBbBb......","31":"pwpwpwpR.WWWWWWWqkqkqWWWWWWBBbBbBbBb......","32":"PwpwpwwRwwwwOwwwOq4qOwwwOwwbBbBbBbbb......","33":".w.w.w...Wmw.....kqk.yOoOoOyb.b.b.b.......","34":".........W3w.........WmWWWWw.............."},"flex":{"3":"..................3...........cBBBBBb.....","4":".Ppppp.........qqk3qqq.......cBcBBcBBb....","5":"Ppppppw.......qqqqqqq4q4.....BBBBBBBbb....","6":"ppppppw......qqq4qqqqq34.....cBbBbBbBb....","7":"pwpwpwp......q4kkk4qkkk4.....BBbBbBbBb....","8":"Pwpwpww....34qqkyk4qkyk43....bBbBbBbbb....","9":"pwpwmwm....43qqkkk4qkkk434...BbBbBbbb.....","10":"ppppmmmm....34qqqqkqqq433.qqqqqOyOyOy.....","11":"kpkpkmkpm...RR4qqkkqq43..qqqqqq4Bbbbb.....","12":"kkkkkkkppm.ReR4kqkqkqk3r.qkkqkk4bbbb......","13":".pkpkpkppprRRrR4k4k4k3rrrqkyqky4bbbb......","14":".pppppppp4krr3rRRrr3rRR3ccqqkq4bbbb.......","15":"..pppppp44PPPpk3k3333ReRcckqkqkBbbb.......","16":"..ppppp44PPpPppkkk3333RrcccBBBBBbb........","17":"..ppppp4kPpPPpmkk3k33kr3ccBBBBBbb.........","18":"...ppp43PpPPppmkkk3DDDDDcBBBBBbbb.........","19":"...Ppp4k4pPppmk3k3DDIyIDDBBBBbbb..........","20":"....pp3333pmm33kkkDIyyyIDkBBBbb...........","21":".....p333k33k333k3DyyOyyD2211.............","22":".....R333333333kkkDIyyyID2111.............","23":".....R2323333332kkDDyIyDDk11..............","24":".....RR22333333kkk2DDDDD2111..............","25":".....RRr22322222k22k111k111...............","26":".....RRrR222222kkk221111111...............","27":".....RRrRR1112112qqq11111G................","28":".....RRrWWWWWWWWqkqkqWWWWWW...............","29":".....rRrOwwwOwwwOq4qOwwwOww...............","30":"......rRrW3wRR...kqk.lGGGGGG..............","31":"......rR.WmwR........GGGGGGG.............."}};   // r3 (Seba 22-12): cada pose guarda solo las filas que cambian
const PARTS_POSES = Object.fromEntries(Object.keys(PARTS_FILAS).map(k => [k, k === 'base0' ? PARTS_FILAS.base0 : PARTS_FILAS.base0.map((r, i) => PARTS_FILAS[k][i] || r)]));
const PARTS_ANCLA = 18;   // x del centro del torso en el lienzo (para que no salte al girar)
function partsCuerpo(k) { return grandeDe('parts3' + k, 42, 38, PARTS_POSES[k]); }
// Partes sueltas del Rearmado: central (torso con la estrella), máscara, brazo de carne, guantelete y pata de palo
const PARTS_PIEZAS = [["..qqqqqqq..",".qqqqqqqqq4","qqq4qqqqqq4","q4kkk4qkkk4","qqkyk4qkyk4","qqkkk4qkkk4","4qqqqkqqq43",".4qqkkqq43.",".4kqkqkqk3.","..4k4k4k3.."],["...PPPpp....","..PPPpppp...","..PPppppm...","..PPppppm...","..PPppppm...","..Ppppppm...","..Pkpkmkm...",".kkkkkkkk...","..Pkpkpkw...",".Ppppppww...",".ppppppw....",".pwpwpwp....",".Pwpwpww....","..w.w.w....."],["...cccBB....","..ccBBBBB...","..ccBBBBB...",".ccBBBBBbb..","..cBBBBbb...","..BBBBBbb...",".yOyOyOyO...","..cBBBBBb...",".cBcBBcBBb..",".BBBBBBBbb..",".cBbBbBbBb..",".BBbBbBbBb..",".bBbBbBbbb..","..b.b.b.b..."],["...lllGG....","..lllGGGG...","..llGGGGG...","..lGGGGGG...","..lGGGGGG...","..llGGGGG...","..llGGGGG...","..lGGGGGg...","..lGGGGGg...","..yOoOoOy...","..WmWWWWw...","..wWWWWWww..","..kwwwwwwk..","............"]];
const PARTS_NUCLEO = ["........RRRRRRRRR........",".......ReRRReRRRRr.......","......rRrRRrRRrRRrr......",".....44444kkk3433333.....","....4444434k333333332....","...4PPPp34kkk333333322...","..4PPpPpp43k33333333322..","..PPpPPpm3kkk33DDDDD311..",".4PpPPppm33k33DDIyIDD211.",".43pPppm33kkk3DIyyyID211.",".333pmm3333k33DyyOyyD211.",".333333333kkk3DIyyyID211.","..333333333k22DDyIyDD11..","..32333333kkk22DDDDD111..","...22332322k2222211111...","...2223222kkk221211111...",".....112221qqq2111111....","....WWWWWWqkqkqWWWWWW....","........111q4q111........","........................."];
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
function partsImg(F, k) { return grandeDe('partsJ_' + k, F[0].length, F.length, F).der; }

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
      const fx = Math.round(cx) + (izq ? -22 : 22), fy = ly + 18;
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
      const dir = Math.cos(z.a || 0) < 0 ? -1 : 1, ox = this.gx(z.ox) + dir * 20, oy = this.gy(z.oy) - 10, tx = cx, ty = cy - 8, d = Math.hypot(tx - ox, ty - oy), n = Math.floor(d / 3);
      for (let i = 0; i <= n; i++) { const k = i / Math.max(1, n); g.fillStyle = i & 1 ? PALETA.piedra3 : PALETA.piedra1; g.fillRect(Math.round(ox + (tx - ox) * k), Math.round(oy + (ty - oy) * k), 2, 2); }
      const gi = partsImg(PARTS_GANCHO, 'gancho'); g.drawImage(gi, tx - 3, ty - 3);
      return true;
    }
    if (z.kind === 'lenguaParts') {   // lengua rosada que sale de la boca
      const dir = Math.cos(z.a || 0) < 0 ? -1 : 1, ox = this.gx(z.ox) + dir, oy = this.gy(z.oy) - 10, tx = cx, ty = cy - 10, d = Math.hypot(tx - ox, ty - oy), n = Math.max(1, Math.floor(d / 2));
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
    if (nuc) { const k = 0.5 + 0.5 * Math.sin(T * 6); g.globalAlpha = 0.25 + 0.25 * k; this.bolaPixel(cx, cy - 7, 14, PALETA.oro2); g.globalAlpha = 1; }
    const salta = nuc ? 0 : (Math.floor(T * 8 + u.id) & 1);
    const k = 1, w = Math.round(img.width * k), h = Math.round(img.height * k);
    g.drawImage(img, cx - (w >> 1), cy - h + 3 - salta, w, h);
    const bw = 12, by = cy - h - 1, pct = Math.max(0, u.hp / (u.mh || 1));
    g.fillStyle = PALETA.tinta; g.fillRect(cx - bw / 2 - 1, by - 1, bw + 2, 4);
    g.fillStyle = PALETA.noche; g.fillRect(cx - bw / 2, by, bw, 2);
    g.fillStyle = nuc ? PALETA.oro2 : PALETA.pergamino0; g.fillRect(cx - bw / 2, by, Math.round(bw * pct), 2);
  }
}
for (const k of Object.getOwnPropertyNames(PartsRender.prototype)) if (k !== 'constructor') Renderer.prototype[k] = PartsRender.prototype[k];
