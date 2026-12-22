// Prédio sólido e caminhada em primeira pessoa da obra em 3D. Coordenadas da planta
// em metros; plano x,y vira x,-z na cena. Os dados vêm do arquivo do desenho.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const OLHO = 1.65, V = (x, y, z = 0) => new T.Vector3(x, z, -y)
const forma = r => { const s = new T.Shape(r[0].map(p => new T.Vector2(p[0], p[1]))); for (const h of r.slice(1)) s.holes.push(new T.Path(h.map(p => new T.Vector2(p[0], p[1])))); return s }
const solido = (r, z, h) => { const g = new T.ExtrudeGeometry(forma(r), { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, z, 0); return g }
const chapa = (r, z, baixo) => { const g = new T.ShapeGeometry(forma(r)); g.rotateX(-Math.PI / 2); g.translate(0, z, 0); if (baixo) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t } const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setY(k, -1) } return g }
const bloco = (x, y, w, l, z, h, a = 0) => { const g = new T.BoxGeometry(w, h, l); g.rotateY(a); g.translate(x, z + h / 2, -y); return g }
// retângulo [4 pontos] -> centro, eixo maior, medidas e ângulo
function eixos(r) {
  const d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), A = d(r[0], r[1]), B = d(r[1], r[2]), [p, q] = A >= B ? [r[0], r[1]] : [r[1], r[2]]
  return { x: (r[0][0] + r[2][0]) / 2, y: (r[0][1] + r[2][1]) / 2, w: Math.max(A, B), l: Math.min(A, B), a: Math.atan2(q[1] - p[1], q[0] - p[0]) }
}
function textura(n, f, rx) { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, rx); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
let sem = 7; const rnd = () => (sem = sem * 16807 % 2147483647) / 2147483647

// self (self-contained): gabinete no piso, retorno sobe até o forro e o ar sai por baixo, no piso elevado
export const naCaixa = (b, x, y) => {
  return x > b[0] - .06 && x < b[2] + .06 && y > b[1] - .06 && y < b[3] + .06 }
export function selfGeos(b, FORRO) {
  const [x0, y0, x1, y1] = b, x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = x1 - x0, l = y1 - y0
  return [bloco(x, y, w, l, .08, 1.87), bloco(x, y, 1.11, .35, 1.95, FORRO - 1.93), bloco(x, y, w - .08, l - .08, 0, .08), bloco(x + w * .28, y0 - .006, .26, .012, 1.42, .14), ...[-.167, .167].map(k => bloco(x + w * k, y0 - .004, .012, .01, .12, 1.79))]
}
export function self(b, FORRO, { cor, escuro, risco, op = 1, basico }) {
  const [x0, y0, x1, y1] = b, x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = x1 - x0, l = y1 - y0, G = new T.Group(), H = 1.95
  const mat = c => { const o = { color: c, transparent: op < 1, opacity: op, depthWrite: op === 1 }; return basico ? new T.MeshBasicMaterial(o) : new T.MeshLambertMaterial(o) }
  const poe = (gs, c, r = 1) => { const g = mergeGeometries(gs.map(q => q.toNonIndexed())); const m = new T.Mesh(g, mat(c)); G.add(m); if (r) G.add(new T.LineSegments(new T.EdgesGeometry(g, 35), new T.LineBasicMaterial({ color: risco, transparent: true, opacity: .85 }))) }
  poe([bloco(x, y, w, l, .08, H - .08), bloco(x, y, 1.11, .35, H, FORRO - H + .02)], cor)
  poe([bloco(x, y, w - .08, l - .08, 0, .08), bloco(x + w * .28, y0 - .006, .26, .012, 1.42, .14), bloco(x, y, 1.02, .27, FORRO - .004, .03)], escuro)
  const p = []; for (const k of [-.167, .167]) p.push(bloco(x + w * k, y0 - .002, .008, .006, .12, H - .16)); poe(p, risco, 0)
  return G
}
// máquina de piso com ventilador em cima (condensadora de cobertura)
export function maquinaGeos([x0, y0, x1, y1], z, h) {
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = x1 - x0, l = y1 - y0, n = Math.max(1, Math.round(Math.max(w, l) / 1.05)), r = Math.min(w, l, Math.max(w, l) / n) * .4, g = [bloco(x, y, w, l, z, h)]
  for (let k = 0; k < n; k++) { const d = (k + .5) / n; g.push(new T.CylinderGeometry(r, r, .05, 28).translate(w >= l ? x0 + w * d : x, z + h + .025, -(w >= l ? y : y0 + l * d))) }
  return g
}
export function criarCasa(sc, C, { forro: FORRO, laje: LAJE, peitoril: PEIT, maquinasPiso = [], aberto }) {
  const dentro = r => maquinasPiso.some(b => r.every(p => naCaixa(b, ...p)))
  const G = new T.Group(); G.visible = false; sc.add(G)
  const grupos = { exist: new T.Group(), moveis: new T.Group(), placas: new T.Group(), malha: new T.Group(), fixo: new T.Group() }
  Object.values(grupos).forEach(g => G.add(g))
  const solidos = []
  function poe(onde, geos, cor, o = {}) {
    if (!geos.length) return
    const g = mergeGeometries(geos.map(x => { x = x.index ? x.toNonIndexed() : x; if (!o.map) x.deleteAttribute('uv'); return x }))
    const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: cor, side: o.dois ? T.DoubleSide : T.FrontSide, transparent: !!o.op, opacity: o.op || 1, depthWrite: !o.op, map: o.map || null }))
    grupos[onde].add(m); if (!o.livre) solidos.push(m)
    if (o.risco) { const l = new T.LineSegments(new T.EdgesGeometry(g, 35), new T.LineBasicMaterial({ color: o.risco, transparent: true, opacity: o.rop || .6 })); grupos[onde].add(l) }
    return m
  }
  // prédio
  poe('fixo', C.par.map(r => solido(r, 0, LAJE)), 0xf2f3f5, { risco: 0xb4bcc8 })
  poe('fixo', C.jan.map(r => solido([r], 0, PEIT)), 0xe9ebee, { risco: 0xb4bcc8 })
  poe('fixo', C.jan.map(r => solido([r], FORRO, LAJE - FORRO)), 0xe9ebee, { risco: 0xb4bcc8 })
  const mont = [], vidro = []
  for (const r of C.jan) { const e = eixos(r), n = Math.max(1, Math.round(e.w)); vidro.push(bloco(e.x, e.y, e.w, .02, PEIT, FORRO - PEIT, e.a)); for (let k = 0; k <= n; k++) { const t = (k / n - .5) * (e.w - .06); mont.push(bloco(e.x + Math.cos(e.a) * t, e.y + Math.sin(e.a) * t, .06, .1, PEIT, FORRO - PEIT, e.a)) } }
  poe('fixo', mont, 0x59636f); poe('fixo', vidro, 0xa9d3ee, { op: .32, dois: 1 })
  poe('fixo', C.vid.map(r => solido(r, .1, FORRO - .1)), 0x9fc9dd, { op: .26, dois: 1, risco: 0x5d6f7e, rop: .9 })
  poe('fixo', C.vid.map(r => solido(r, 0, .1)), 0x59636f)
  poe('fixo', C.fol.map(r => solido([r], .01, 2.1)), 0xc9a57c, { risco: 0x8c6a45, livre: 1 })
  poe('fixo', C.elev.map(r => solido([r], 0, LAJE)), 0xa9b1ba, { risco: 0x59636f })
  poe('fixo', C.rack.map(r => solido([r], 0, 2)), 0x2b3038, { risco: 0x69727e })
  // escada: degraus subindo
  poe('fixo', C.esc.map((r, k) => solido([r], 0, .1 + .09 * k)), 0xd3d6da, { risco: 0x99a2ad })
  const piso = textura(256, (q, n) => { q.fillStyle = '#8d949e'; q.fillRect(0, 0, n, n); for (let k = 0; k < 5200; k++) { const v = 118 + rnd() * 54 | 0; q.fillStyle = `rgba(${v},${v + 5},${v + 13},.5)`; q.fillRect(rnd() * n, rnd() * n, 2, 2) } q.strokeStyle = '#6f7681'; q.lineWidth = 2; q.strokeRect(0, 0, n, n) }, 1 / .6)
  const chao = poe('fixo', [chapa([C.pe], 0)], 0xffffff, { map: piso }); chao.userData.chao = 1
  if (!aberto) { const conc = textura(512, (q, n) => { q.fillStyle = '#c3c6c9'; q.fillRect(0, 0, n, n); for (let k = 0; k < 9000; k++) { const v = 170 + rnd() * 50 | 0; q.fillStyle = `rgba(${v},${v},${v},.35)`; const s = 1 + rnd() * 4; q.fillRect(rnd() * n, rnd() * n, s, s) } q.strokeStyle = 'rgba(120,125,130,.45)'; q.lineWidth = 2; q.strokeRect(0, 0, n, n) }, 1 / 2.4)
  poe('fixo', [chapa([C.pe], LAJE, 1)], 0xffffff, { map: conc }) }
  // instalação existente
  const alt = { INS: [FORRO + .07, .25], AE: [FORRO + .11, .16], EX: [FORRO + .14, .15], RET: [FORRO + .04, .35] }
  poe('exist', C.dut.filter(([k, r]) => !(k === 'RET' && dentro(r))).map(([k, ...r]) => solido(r, ...alt[k])), 0xe6e8ea, { risco: 0x8c96a3, rop: .8 })
  poe('exist', C.flex.map(([w, c]) => { const p = new T.CurvePath(); for (let k = 1; k < c.length; k++) p.add(new T.LineCurve3(V(...c[k - 1], FORRO + .195), V(...c[k], FORRO + .195))); return new T.TubeGeometry(p, Math.max(2, Math.ceil(p.getLength() * 14)), w / 2, 12) }), 0xdadde0, { dois: 1 })
  poe('exist', C.eq.filter(r => !dentro(r)).map(r => solido([r], FORRO + .06, .32)), 0xd2d8dc, { risco: 0x6d7985 })
  poe('exist', (C.maq || []).flatMap(([b, h]) => maquinaGeos(b, .12, h)), 0xdfe3e6, { risco: 0x6d7985 }); poe('exist', (C.maq || []).map(([b]) => bloco((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0] - .1, b[3] - b[1] - .1, 0, .12)), 0x59636f)
  for (const b of maquinasPiso) { const m = self(b, FORRO, { cor: 0xe3e6e8, escuro: 0x4b5563, risco: 0x7b8794 }); grupos.exist.add(m); m.children.forEach(q => q.isMesh && solidos.push(q)) }
  const dp = [], dc = [], dd = []
  for (const [n, r] of C.dif) { const e = eixos(r)
    if (/^DP|j\d/i.test(n)) { dd.push(solido([r], FORRO + .06, .28)); continue }
    dp.push(solido([r], FORRO - .02, .025)); if (/^\d\dt\d|vdw/i.test(n)) dc.push(bloco(e.x, e.y, e.w * .8, e.l * .8, FORRO + .005, .2, e.a))
    for (let k = 1; k < 4; k++) dd.push(bloco(e.x, e.y, e.w * (1 - k * .24), e.l * (1 - k * .24), FORRO - .024 - k * .002, .004, e.a))
  }
  poe('exist', dp, 0xf4f5f7, { risco: 0x8c96a3 }); poe('exist', dc, 0xc4cad2, { risco: 0x8c96a3 }); poe('exist', dd, 0x9aa4b0, { risco: 0x5c6672 })
  // móveis
  const mz = C.mesa.map(eixos), tampo = [], pe = [], mon = [], cadA = [], cadB = []
  for (const e of mz) {
    tampo.push(bloco(e.x, e.y, e.w - .02, e.l - .02, .71, .03, e.a))
    for (const s of [-1, 1]) pe.push(bloco(e.x + Math.cos(e.a) * s * (e.w / 2 - .06), e.y + Math.sin(e.a) * s * (e.w / 2 - .06), .04, e.l * .8, 0, .71, e.a))
    let c = null, d = 9; for (const q of C.cad) { const k = Math.hypot(q[0] - e.x, q[1] - e.y); if (k < d) { d = k; c = q } }
    if (e.w < 1.5 && d < 1.3) { let nx = -Math.sin(e.a), ny = Math.cos(e.a); if ((c[0] - e.x) * nx + (c[1] - e.y) * ny > 0) { nx = -nx; ny = -ny } const x = e.x + nx * e.l * .2, y = e.y + ny * e.l * .2; mon.push(bloco(x, y, .54, .03, .86, .32, e.a), bloco(x, y, .05, .05, .74, .14, e.a), bloco(x, y, .22, .16, .74, .012, e.a)) }
  }
  for (const c of C.cad) {
    let m = null, d = 9; for (const e of mz) { const u = [Math.cos(e.a), Math.sin(e.a)], t = Math.max(-e.w / 2, Math.min(e.w / 2, (c[0] - e.x) * u[0] + (c[1] - e.y) * u[1])), px = e.x + u[0] * t, py = e.y + u[1] * t, k = Math.hypot(c[0] - px, c[1] - py); if (k < d) { d = k; m = [px, py] } }
    const a = m ? Math.atan2(m[1] - c[1], m[0] - c[0]) : 0
    cadA.push(bloco(c[0], c[1], .46, .46, .42, .08, a), bloco(c[0] - Math.cos(a) * .23, c[1] - Math.sin(a) * .23, .05, .42, .56, .42, a)); cadB.push(new T.CylinderGeometry(.03, .03, .42, 8).translate(c[0], .21, -c[1]), new T.CylinderGeometry(.24, .26, .04, 12).translate(c[0], .04, -c[1]))
  }
  poe('moveis', tampo, 0xe3d9ca, { risco: 0xa89a86, livre: 1 }); poe('moveis', pe, 0x9aa1aa, { livre: 1 }); poe('moveis', mon, 0x2c323b, { livre: 1 }); poe('moveis', cadA, 0x4a5464, { livre: 1 }); poe('moveis', cadB, 0x7b838e, { livre: 1 })
  poe('moveis', C.cx.filter(c => c[1] > .1).map(([r, h]) => solido([r], 0, h)), 0xdcdfe3, { risco: 0xa3abb5, livre: 1 }); poe('moveis', C.cx.filter(c => c[1] <= .1).map(([r]) => solido([r], .002, .01)), 0x6d7f96, { livre: 1 })
  poe('moveis', C.tv.map(([r, m]) => { const e = eixos(r); return bloco(e.x, e.y, e.w, .06, m ? .95 : 1.15, .64, e.a) }), 0x1e232a, { risco: 0x59636f, livre: 1 })
  // forro
  poe('placas', C.placa.map(r => chapa([r], FORRO, 1)), 0xffffff, { livre: 1 })
  return { G, grupos, solidos }
}
export function malhaForro(bg, onde, FORRO) {
  const p = [], h = .009
  for (const a of bg) for (let i = 0; i + 3 < a.length; i += 2) {
    const x = a[i] / 100, y = a[i + 1] / 100, X = a[i + 2] / 100, Y = a[i + 3] / 100, d = Math.hypot(X - x, Y - y); if (d < .02) continue
    const nx = -(Y - y) / d * h, ny = (X - x) / d * h, q = [[x + nx, y + ny], [X + nx, Y + ny], [X - nx, Y - ny], [x - nx, y - ny]]
    for (const k of [0, 1, 2, 0, 2, 3]) p.push(q[k][0], FORRO, -q[k][1])
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  onde.add(new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xeceff2, side: T.DoubleSide })))
}

// ---------- caminhada
const bits = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
export function criarPessoa(cam, Q, inicio) { const gp = bits(Q.p), gm = bits(Q.m)
class Pessoa {
  constructor() { this.cam = cam; [this.x, this.y, this.yaw, this.pitch] = inicio; this.dist = 0; this.rota = null; this.moveis = true; this.tecla = {}; this.joy = [0, 0] }
  livre(x, y) { const i = Math.floor((x - Q.x) / Q.s), j = Math.floor((y - Q.y) / Q.s); if (i < 0 || j < 0 || i >= Q.nx || j >= Q.ny) return false; const k = j * Q.nx + i; return !!((this.moveis ? gm : gp)[k >> 3] & (128 >> (k & 7))) }
  perto(x, y, max = 3) { if (this.livre(x, y)) return [x, y]; for (let r = .05; r < max; r += .05) for (let k = 0, n = Math.ceil(r * 60); k < n; k++) { const a = k / n * 6.2832, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (this.livre(X, Y)) return [X, Y] } return null }
  // anda deslizando na parede
  passo(dx, dy) {
    const d = Math.hypot(dx, dy); if (!d) return 0; const a = Math.atan2(dy, dx)
    for (const o of [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.35, -1.35]) { const m = d * Math.cos(o), X = this.x + Math.cos(a + o) * m, Y = this.y + Math.sin(a + o) * m; if (this.livre(X, Y)) { this.x = X; this.y = Y; this.dist += m; return m } }
    return 0
  }
  caminho(tx, ty) { // busca em grade de 10 cm e depois estica a rota
    const t = this.perto(tx, ty); if (!t) return null
    const s = Q.s * 2, nx = Q.nx >> 1, ny = Q.ny >> 1, cel = (x, y) => [Math.floor((x - Q.x) / s), Math.floor((y - Q.y) / s)], pos = (i, j) => [Q.x + (i + .5) * s, Q.y + (j + .5) * s]
    const ok = (i, j) => { const [x, y] = pos(i, j); return i >= 0 && j >= 0 && i < nx && j < ny && this.livre(x, y) }
    const prox = (x, y) => { const [i, j] = cel(x, y); for (let r = 0; r < 5; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (ok(i + a, j + b)) return [i + a, j + b]; return null }
    const A = prox(this.x, this.y), B = prox(...t); if (!A || !B) return null
    const de = new Int32Array(nx * ny).fill(-2), g = new Float32Array(nx * ny).fill(1e9), id = (i, j) => j * nx + i, bal = [], alvo = id(...B); de[id(...A)] = -1; g[id(...A)] = 0; (bal[0] = []).push(id(...A))
    const viz = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]
    for (let n = 0; n < bal.length; n++) for (const c of bal[n] || []) { if (c === alvo) { n = 1e9; break } if (g[c] < n) continue; const i = c % nx, j = c / nx | 0; for (const [a, b, w] of viz) { if (!ok(i + a, j + b)) continue; const k = id(i + a, j + b), v = g[c] + w; if (v < g[k] - .001) { g[k] = v; de[k] = c; (bal[Math.floor(v)] ||= []).push(k) } } }
    if (de[alvo] === -2) return null
    const p = []; for (let c = alvo; c !== -1; c = de[c]) p.unshift(pos(c % nx, c / nx | 0)); p.push(t)
    const reta = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .04); for (let k = 0; k <= n; k++) if (!this.livre(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) return false; return true }
    const r = []; let a = [this.x, this.y], k = 0; while (k < p.length) { let m = k; for (let q = Math.min(p.length - 1, k + 120); q > k; q--) if (reta(a, p[q])) { m = q; break } r.push(p[m]); a = p[m]; k = m + 1 }
    return r
  }
  irPara(x, y) { this.rota = this.caminho(x, y); return !!this.rota }
  poe(x, y) { const p = this.perto(x, y); if (p) { [this.x, this.y] = p; this.rota = null } return !!p }
  olha(x, y, z) { this.yaw = Math.atan2(y - this.y, x - this.x); this.pitch = Math.atan2(z - OLHO, Math.max(.3, Math.hypot(x - this.x, y - this.y))) }
  // vira para o lado mais aberto do ambiente
  olhaAberto(livreAte) {
    const N = 48, d = []; for (let k = 0; k < N; k++) d.push(Math.min(9, livreAte(k / N * 6.2832)))
    let m = -1; for (let k = 0; k < N; k++) { let v = 0; for (let q = -4; q <= 4; q++) v += d[(k + q + N) % N] * (5 - Math.abs(q)); if (v > m) { m = v; this.yaw = k / N * 6.2832 } }
    this.pitch = .24
  }
  // lugar livre mais confortável para ver um ponto, de preferência sem parede no meio
  mirantes(x, y, z) {
    const bom = Math.abs(z - OLHO) < .4 ? 1.3 : 1.7, L = []
    for (let r = .3; r < 4.5; r += .2) for (let k = 0; k < 28; k++) { const a = k * .2244, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (!this.livre(X, Y)) continue; let b = 0; const n = Math.ceil(r / .08); for (let q = 0; q < n; q++) { const i = Math.floor((X + (x - X) * q / n - Q.x) / Q.s), j = Math.floor((Y + (y - Y) * q / n - Q.y) / Q.s), c = j * Q.nx + i; if (!(gp[c >> 3] & (128 >> (c & 7)))) b++ } L.push([Math.abs(r - bom) + b * .12, X, Y]) }
    return L.sort((a, b) => a[0] - b[0])
  }
  tick(dt) {
    const k = this.tecla, on = (...c) => c.some(q => k[q]) ? 1 : 0
    const gira = on('ArrowLeft') - on('ArrowRight'); if (gira) this.yaw += gira * 1.9 * dt
    const f = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - this.joy[1], l = on('KeyD') - on('KeyA') + this.joy[0], m = Math.min(1, Math.hypot(f, l)); let andou = 0
    if (m > .08) { this.rota = null; const v = (on('ShiftLeft', 'ShiftRight') ? 3.8 : 2) * m * dt, a = this.yaw + Math.atan2(-l, f); andou = this.passo(Math.cos(a) * v, Math.sin(a) * v) }
    else if (this.rota) { const p = this.rota[0], d = Math.hypot(p[0] - this.x, p[1] - this.y), v = 2.3 * dt; if (d <= v) { this.x = p[0]; this.y = p[1]; this.rota.shift(); if (!this.rota.length) this.rota = null; andou = d } else { andou = this.passo((p[0] - this.x) / d * v, (p[1] - this.y) / d * v); if (andou < v * .1) this.rota = null } if (!andou && d > v) this.dist += 0; else if (d <= v) this.dist += d }
    return !!(gira || andou || this.rota)
  }
  aplica(balanco) { const c = this.cam, z = OLHO + (balanco ? Math.sin(this.dist * 8.4) * .016 : 0); c.position.set(this.x, z, -this.y); c.rotation.set(this.pitch, this.yaw - Math.PI / 2, 0, 'YXZ') }
}
return new Pessoa()
}
