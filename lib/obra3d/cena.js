// Cena da obra em 3D (Three.js): desenho de cima, planta e caminhada em primeira pessoa.
// Não sabe nada de banco nem de uma obra específica: recebe o desenho (D) e o
// andamento de cada peça, e avisa a tela pelos callbacks de `quando`.
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { criarCasa, criarPessoa, malhaForro, maquinaGeos, naCaixa, self, selfGeos } from './predio'
import { ST, situacao } from './etapas'

export function criarCena({ box, mapa, joy, veu, D, pecas: iniciais, quando }) {
const PR = D.param, FORRO = PR.forro, LAJE = PR.laje, it = D.itens, by = Object.fromEntries(it.map(i => [i.id, i]))
let P3 = iniciais, morto = false, quadro = 0
const st = i => P3[i.id], ativa = i => !!st(i)?.ativa, feitas = i => st(i)?.feitas || 0, fases = i => st(i)?.etapas || [], status = i => st(i) ? situacao(st(i)) : 'fazer'
const reinst = i => { const k = fases(i).findIndex(f => /^reinst/i.test(f)); return k < 0 ? fases(i).length - 1 : k }
const semCobre = i => { const k = fases(i).findIndex(f => /tubula|cobre/i.test(f)); return k < 0 ? fases(i).length : k + 1 }
const origem = i => st(i)?.origem || i.o, dist = i => { const o = origem(i); return Math.hypot((o[0] + o[2] - i.d[0] - i.d[2]) / 2, (o[1] + o[3] - i.d[1] - i.d[3]) / 2) }
const ui = { sel: null, acao: '', stat: '', modo: 'final', cam: { paredes: 1, exist: 1, forro: 0, retirar: 0, moveis: 1, malha: 1, placas: 0 } }
let andando = false, miraAtual = null
const corte = new AbortController(), ouve = (q, ev, f, o) => q.addEventListener(ev, f, { ...o, signal: corte.signal })
const miraEm = id => { if (id !== miraAtual) quando.mira(miraAtual = id) }

// ---------- cena
const cv = document.createElement('canvas'); cv.tabIndex = 0; cv.className = 'o3-cv'; cv.setAttribute('aria-label', 'Vista 3D do pavimento'); box.prepend(cv)
let R
try { R = new T.WebGLRenderer({ canvas: cv, antialias: true }) } catch (e) { cv.remove(); throw e }
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setClearColor(0xf8fafc)
const sc = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, .1, 600)
const ceu = new T.HemisphereLight(0xffffff, 0xb9c3d4, 2.4); sc.add(ceu)
const sol = new T.DirectionalLight(0xffffff, 1.7); sol.position.set(-12, 26, 9); sc.add(sol)
const oc = new OrbitControls(cam, cv); oc.enableDamping = true; oc.dampingFactor = .12; oc.maxPolarAngle = Math.PI * .495; oc.minDistance = 1.5; oc.maxDistance = 90; oc.zoomToCursor = true
oc.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN }
let sujo = true; oc.addEventListener('change', () => sujo = true)
const V = (x, y, z = 0) => new T.Vector3(x, z, -y)

// fundo: cada linha da planta vira uma parede fina
function fita(k, z0, z1, cor, op, lcor, lop, soBase, menos) {
  const p = [], l = [], G = new T.Group()
  for (const a of D.bg[k] || []) for (let i = 0; i + 3 < a.length; i += 2) {
    if (menos?.some(b => naCaixa(b, a[i] / 100, a[i + 1] / 100) && naCaixa(b, a[i + 2] / 100, a[i + 3] / 100))) continue
    const [x, y, X, Y] = [a[i] / 100, -a[i + 1] / 100, a[i + 2] / 100, -a[i + 3] / 100]
    if (op) p.push(x, z0, y, X, z0, Y, X, z1, Y, x, z0, y, X, z1, Y, x, z1, y)
    l.push(x, z0, y, X, z0, Y); if (!soBase) l.push(x, z1, y, X, z1, Y)
  }
  if (op) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.add(new T.Mesh(g, new T.MeshBasicMaterial({ color: cor, transparent: true, opacity: op, side: T.DoubleSide, depthWrite: false }))) }
  const h = new T.BufferGeometry(); h.setAttribute('position', new T.Float32BufferAttribute(l, 3)); G.add(new T.LineSegments(h, new T.LineBasicMaterial({ color: lcor, transparent: true, opacity: lop, depthWrite: false })))
  sc.add(G); return G
}
const retiradas = it.filter(i => i.self).map(i => i.self), noPiso = PR.maquinasPiso || []
const cams = {
  paredes: [fita('par', 0, FORRO, 0x9fb0c8, .07, 0x64748b, .28, true), fita('pil', 0, LAJE, 0x64748b, .16, 0x475569, .4)],
  exist: [fita('edut', FORRO + .07, FORRO + .32, 0x8fa3bf, .16, 0x7d90ab, .3, false, noPiso), fita('eeq', FORRO + .07, FORRO + .39, 0x8fa3bf, .12, 0x7d90ab, .25, false, noPiso), fita('edif', FORRO, FORRO, 0, 0, 0x7d90ab, .4, true), fita('emaq', .12, 1.82, 0x8fa3bf, .16, 0x7d90ab, .4)],
  forro: [fita('forro', FORRO, FORRO, 0, 0, 0x94a3b8, .5, true)],
  retirar: [fita('ret', FORRO + .04, FORRO + .29, 0xd97706, .22, 0xc2610c, .75, false, retiradas)],
}
for (const b of noPiso) { const a = self(b, FORRO, { cor: 0x8fa3bf, escuro: 0x7d90ab, risco: 0x7d90ab, op: .22, basico: 1 }); sc.add(a); cams.exist.push(a) }
const rot = new T.Group(); sc.add(rot)
for (const [t, x, y] of D.rotulos || []) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const q = c.getContext('2d'); q.font = '500 58px "DM Sans",Arial'; q.fillStyle = '#7b8aa3'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, 256, 48)
  const m = new T.Mesh(new T.PlaneGeometry(4, .75), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.copy(V(x, y, .01)); rot.add(m)
}

const casa = criarCasa(sc, D.casa, PR); malhaForro(D.bg.forro, casa.grupos.malha, FORRO)
const eu = criarPessoa(cam, D.casa.grade, PR.inicio), lanterna = new T.PointLight(0xffffff, 0, 0, 0); sc.add(lanterna)

// peças
function prisma(p, z, h) {
  const g = new T.ExtrudeGeometry(new T.Shape(p.map(q => new T.Vector2(q[0], q[1]))), { depth: h, bevelEnabled: false })
  g.rotateX(-Math.PI / 2); g.translate(0, z, 0); return g
}
// flexível: acha as duas pontas do contorno, separa os dois lados e passa um tubo pelo meio
function tubo(p0, z, w) {
  const dd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), p = p0.filter((q, k) => dd(q, p0[(k + 1) % p0.length]) > .004), n = p.length
  const at = k => p[(k + n) % n], un = (a, b) => { const d = dd(a, b); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }, cz = (a, b) => a[0] * b[0] + a[1] * b[1]
  const e = []
  for (let k = 0; k < n; k++) { const d = un(at(k), at(k + 1)), a = un(at(k - 1), at(k)), b = un(at(k + 1), at(k + 2)); const er = Math.abs(dd(at(k), at(k + 1)) - w) / w + Math.abs(cz(d, a)) + Math.abs(cz(d, b)) + Math.abs(cz(a, b) + 1); e.push([er, k]) }
  e.sort((a, b) => a[0] - b[0]); let [k1, k2] = [e[0][1], e[1][1]]
  if (n === 4) { const l = [0, 1].map(k => [Math.abs(dd(at(k), at(k + 1)) - w), k]).sort((a, b) => a[0] - b[0]); k1 = l[0][1]; k2 = k1 + 2 }
  if (k1 > k2) [k1, k2] = [k2, k1]
  const A = [], B = []; for (let k = k1 + 1; k <= k2; k++) A.push(at(k)); for (let k = k1 + n; k >= k2 + 1; k--) B.push(at(k))
  const comp = L => { const s = [0]; for (let k = 1; k < L.length; k++) s.push(s[k - 1] + dd(L[k - 1], L[k])); return s }, em = (L, s, t) => { const x = t * s[s.length - 1]; let k = 1; while (k < L.length - 1 && s[k] < x) k++; const u = (x - s[k - 1]) / (s[k] - s[k - 1] || 1); return [L[k - 1][0] + (L[k][0] - L[k - 1][0]) * u, L[k - 1][1] + (L[k][1] - L[k - 1][1]) * u] }
  let M
  if (A.length === B.length) M = A.map((a, k) => [(a[0] + B[k][0]) / 2, (a[1] + B[k][1]) / 2])
  else { const sa = comp(A), sb = comp(B); M = Array.from({ length: 25 }, (_, k) => { const a = em(A, sa, k / 24), b = em(B, sb, k / 24); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }) }
  const c = new T.CurvePath(); for (let k = 1; k < M.length; k++) c.add(new T.LineCurve3(V(...M[k - 1], z + w / 2), V(...M[k], z + w / 2)))
  return new T.TubeGeometry(c, Math.max(2, Math.ceil(c.getLength() * 22)), w / 2, 16)
}
const caixa = (cx, cy, w, l, z, h) => new T.BoxGeometry(w, h, l).translate(cx, z + h / 2, -cy)
function geosR(i, b) {
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, w = b[2] - b[0], l = b[3] - b[1]
  if (i.vent) return maquinaGeos(b, i.z, i.h)
  if (i.t === 'sensor') return [caixa(cx, cy, .2, .2, 1.45, .2)]
  if (i.t === 'difusor') return i.n.includes('rotac')
    ? [caixa(cx, cy, .62, .62, i.z, .04), new T.CylinderGeometry(.25, .25, i.h, 28).translate(cx, i.z + i.h / 2 + .04, -cy)]
    : [caixa(cx, cy, w, l, i.z, .04), caixa(cx, cy, w * .8, l * .8, i.z + .04, i.h - .04)]
  if (i.t === 'grelha') { const g = [caixa(cx, cy, w, l, i.z, .02)], n = 5; for (let k = 0; k < n; k++) g.push(l > w ? caixa(cx, b[1] + l * (k + .5) / n, w * .86, l * .09, i.z + .02, .035) : caixa(b[0] + w * (k + .5) / n, cy, w * .09, l * .86, i.z + .02, .035)); return g }
  return [caixa(cx, cy, w, l, i.z, i.h)]
}
// a ponta que desce pela parede é a que está junto do sensor
const sens = it.filter(i => i.t === 'sensor').map(i => [(i.d[0] + i.d[2]) / 2, (i.d[1] + i.d[3]) / 2])
function pontaNoSensor(l) { const d = p => Math.min(...sens.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))); return d(l[0]) <= d(l[l.length - 1]) ? l : [...l].reverse() }
function geosI(i) {
  const o = []
  for (const g of i.g) {
    if (g.p) o.push([g.rd ? tubo(g.p, g.z, g.h) : prisma(g.p, g.z, g.h), g.rd])
    if (g.l) { const c = new T.CurvePath(), P = pontaNoSensor(g.l).map(q => V(q[0], q[1], g.z)); P.unshift(P[0].clone().setY(1.5)); for (let k = 1; k < P.length; k++) c.add(new T.LineCurve3(P[k - 1], P[k])); o.push([new T.TubeGeometry(c, P.length * 14, .035, 8), 1]) }
    if (g.w) for (let k = 1; k < g.w.length; k++) { const [a, b] = [g.w[k - 1], g.w[k]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = new T.BoxGeometry(d + .05, g.h, .05); m.rotateY(Math.atan2(b[1] - a[1], b[0] - a[0])); m.translate((a[0] + b[0]) / 2, g.z + g.h / 2, -(a[1] + b[1]) / 2); o.push([m]) }
  }
  return o
}
const pecas = {}, alvos = []
function monta(i, lista) {
  const G = new T.Group(), mat = new T.MeshLambertMaterial({ transparent: true, side: T.DoubleSide }), lin = new T.LineBasicMaterial({ transparent: true })
  for (const [g, liso] of lista) { const m = new T.Mesh(g, mat); m.userData.id = i.id; G.add(m); alvos.push(m); if (!liso) G.add(new T.LineSegments(new T.EdgesGeometry(g, 25), lin)) }
  sc.add(G); return { G, mat, lin }
}
// tubos de cobre que descem até a máquina a retirar; a linha do entreforro está na camada "Instalações a retirar"
const cano = pts => { const p = new T.CurvePath(); for (let k = 1; k < pts.length; k++) p.add(new T.LineCurve3(V(...pts[k - 1]), V(...pts[k]))); return new T.Mesh(new T.TubeGeometry(p, 24, .016, 8), new T.MeshLambertMaterial({ color: 0xb45309, transparent: true })) }
const montaOrigem = i => { const o = monta(i, geosR(i, origem(i)).map(g => [g])); o.de = JSON.stringify(origem(i)); return o }
for (const i of it) {
  if (i.a === 'X') { const c = (i.tubos || []).map(cano), d = monta(i, (i.self ? selfGeos(i.self, FORRO) : geosR(i, i.d)).map(g => [g])); if (c.length) d.G.add(...c); pecas[i.id] = { d, cobre: c } }
  else if (i.a === 'I') pecas[i.id] = { d: monta(i, geosI(i)) }
  else pecas[i.id] = { d: monta(i, geosR(i, i.d).map(g => [g])), o: montaOrigem(i) }
}
const solta = G => { sc.remove(G); G.traverse(m => { m.geometry?.dispose(); for (const q of [m.material].flat()) { q?.map?.dispose(); q?.dispose() } }) }
let trajeto = null

const visivel = i => ativa(i) && (!ui.acao || i.a === ui.acao) && (!ui.stat || status(i) === ui.stat)
function pintar() {
  for (const i of it) {
    const p = pecas[i.id], c = ST[status(i)].c, on = visivel(i) || ui.sel === i.id, sel = ui.sel === i.id, fora = !ativa(i)
    const naOrigem = i.a === 'R' && ui.modo === 'hoje' && feitas(i) < 1
    const emTransito = i.a === 'R' && ui.modo === 'hoje' && feitas(i) >= 1 && feitas(i) <= reinst(i)
    const naoExiste = i.a === 'I' && ui.modo === 'hoje' && feitas(i) < 1
    const t = (q, vis, op) => { q.G.visible = vis; q.mat.color.set(c); if (fora) op = .16; op *= ui.sel && !sel && !andando ? .42 : 1; q.mat.opacity = op; q.mat.depthWrite = op > .6; q.mat.emissive.set(sel ? c : 0); q.mat.emissiveIntensity = sel ? (andando ? .45 : .22) : 0; q.lin.color.set(sel ? 0x1d4ed8 : new T.Color(c).multiplyScalar(.45)); q.lin.opacity = sel ? 1 : op < .1 ? .15 : op < .6 ? .4 : .75 }
    if (i.a === 'X') { // só aparece com a camada "Instalações a retirar" ligada
      t(p.d, on && !!ui.cam.retirar, feitas(i) >= fases(i).length ? .16 : 1); p.cobre.forEach(m => m.visible = feitas(i) < semCobre(i)); continue
    }
    t(p.d, on && (!naOrigem || sel), naOrigem || emTransito || naoExiste ? .16 : 1)
    if (p.o) t(p.o, on && (naOrigem || sel), naOrigem ? 1 : .16)
  }
  if (trajeto) { sc.remove(trajeto); trajeto.geometry.dispose(); trajeto = null }
  const s = by[ui.sel]
  if (s && s.a === 'R' && dist(s) > .15) {
    const a = V((origem(s)[0] + origem(s)[2]) / 2, (origem(s)[1] + origem(s)[3]) / 2, s.z + .1), b = V((s.d[0] + s.d[2]) / 2, (s.d[1] + s.d[3]) / 2, s.z + .1), m = a.clone().lerp(b, .5); m.y += Math.min(2.2, .4 + dist(s) * .25)
    trajeto = new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(a, m, b), 40, .028, 8), new T.MeshBasicMaterial({ color: 0x1d4ed8, depthTest: false, transparent: true, opacity: .85 })); trajeto.renderOrder = 9
    const k = new T.Mesh(new T.ConeGeometry(.1, .28, 14), trajeto.material); k.position.copy(b.clone().add(m.clone().sub(b).normalize().multiplyScalar(.14))); k.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(m).normalize()); k.renderOrder = 9; trajeto.add(k); sc.add(trajeto)
  }
  for (const k in cams) cams[k].forEach(g => g.visible = !!ui.cam[k] && (!andando || k === 'retirar'))
  casa.G.visible = andando; rot.visible = !andando
  casa.grupos.exist.visible = !!ui.cam.exist; casa.grupos.moveis.visible = eu.moveis = !!ui.cam.moveis; casa.grupos.malha.visible = !!ui.cam.malha; casa.grupos.placas.visible = !!ui.cam.placas
  sujo = true
}


// câmera
let anim = null, plana = false, mexeu = false
const parado = matchMedia('(prefers-reduced-motion: reduce)').matches
function voa(pos, alvo) { if (parado) { cam.position.copy(pos); oc.target.copy(alvo); sujo = true; return } anim = { t: 0, a: cam.position.clone(), b: pos, c: oc.target.clone(), d: alvo } }
function geral() {
  const alvo = V(...(plana ? PR.centroPlanta : PR.centro), 1), asp = cam.aspect, d = Math.max(PR.mapa[2] * (plana ? 1.07 : 1.215) / asp, PR.mapa[3] * (plana ? 1.087 : 1.05)) / (2 * Math.tan(cam.fov * Math.PI / 360))
  voa(plana ? alvo.clone().add(new T.Vector3(0, d * 1.04, .02)) : alvo.clone().add(new T.Vector3(d * .14, d * .7, d * .58)), alvo)
}
function centro(i) { const b = new T.Box3().setFromObject(pecas[i.id].d.G); if (pecas[i.id].o && dist(i) > .15) b.union(new T.Box3().setFromObject(pecas[i.id].o.G)); return b }
function foca(i) {
  if (andando) return irAte(i)
  mexeu = true
  const b = centro(i), c = b.getCenter(new T.Vector3()), r = Math.max(2.2, b.getSize(new T.Vector3()).length() * .75), d = r / Math.tan(cam.fov * Math.PI / 360) / Math.min(1, cam.aspect)
  const dir = plana ? new T.Vector3(0, 1, .001) : cam.position.clone().sub(oc.target).normalize(); if (!plana) { dir.y = Math.max(dir.y, .55); dir.normalize() }
  voa(c.clone().add(dir.multiplyScalar(Math.max(5, d))), c)
}
function tam() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; if (andando) cam.fov = fovAndar(); cam.updateProjectionMatrix(); sujo = true; if (!mexeu && !andando) { geral(); if (anim) { cam.position.copy(anim.b); oc.target.copy(anim.d); anim = null } } }
const ro = new ResizeObserver(tam); ro.observe(box)

// toque
const rc = new T.Raycaster(); let dn = null
function acha(e) {
  const b = cv.getBoundingClientRect(), toque = e.pointerType !== 'mouse', pts = [[0, 0]]
  if (toque) for (const r of [8, 16]) for (let k = 0; k < 8; k++) pts.push([r * Math.cos(k * .785), r * Math.sin(k * .785)])
  const vis = alvos.filter(m => m.parent.visible)
  for (const [x, y] of pts) { rc.setFromCamera(new T.Vector2(((e.clientX + x - b.left) / b.width) * 2 - 1, -((e.clientY + y - b.top) / b.height) * 2 + 1), cam); const h = rc.intersectObjects(vis, false)[0]; if (h) return h.object.userData.id }
  return null
}
ouve(cv, 'pointerdown', e => { if (andando) return; dn = [e.clientX, e.clientY]; anim = null; mexeu = true })
ouve(cv, 'wheel', () => { mexeu = true; anim = null }, { passive: true })
ouve(cv, 'pointerup', e => { if (andando) return; if (dn && Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) < 7) quando.sel(acha(e)); dn = null })
const semDica = () => quando.dica(null)
ouve(cv, 'pointermove', e => {
  if (andando || e.pointerType !== 'mouse' || e.buttons) return semDica()
  const id = acha(e); cv.style.cursor = id ? 'pointer' : 'grab'; const b = box.getBoundingClientRect()
  quando.dica(id && { id, x: Math.min(e.clientX - b.left + 14, b.width - 240), y: e.clientY - b.top + 16 })
})
ouve(cv, 'pointerleave', semDica)

// ---------- andar dentro do prédio
const fovAndar = () => cam.aspect < 1 ? 78 : 64
let ultimo = 0, tMira = 0, aponta = null, passos = 0
function vista(v) {
  const era = andando; andando = v === 'andar'; semDica()
  eu.tecla = {}; eu.rota = null; eu.joy = [0, 0]
  if (andando) {
    anim = null; oc.enabled = false; cam.near = .04; cam.far = 90; R.setClearColor(0xdbe9f4); lanterna.intensity = .5; ceu.groundColor.set(0xf3f1ec); ceu.intensity = 2.55; sol.intensity = .9
    quando.ajuda(passos <= 3 && !ui.sel); cam.fov = fovAndar(); cam.updateProjectionMatrix(); pintar()
    if (ui.sel) irAte(by[ui.sel], true); eu.aplica(); cv.focus(); minimapa()
  } else {
    plana = v === 'planta'; oc.enabled = true; cam.near = .1; cam.far = 600; R.setClearColor(0xf8fafc); lanterna.intensity = 0; ceu.groundColor.set(0xb9c3d4); ceu.intensity = 2.4; sol.intensity = 1.7; miraEm(null)
    cam.fov = plana ? 9 : 38; cam.updateProjectionMatrix(); oc.maxDistance = plana ? 420 : 90; oc.enableRotate = !plana; oc.touches.ONE = plana ? T.TOUCH.PAN : T.TOUCH.ROTATE; oc.mouseButtons.LEFT = plana ? T.MOUSE.PAN : T.MOUSE.ROTATE
    pintar(); mexeu = false; geral(); if (era && anim) { cam.position.copy(anim.b); oc.target.copy(anim.d); anim = null }
  }
}
function teleporta(f) { const g = () => { f(); eu.aplica(); minimapa(); sujo = true }; if (parado) return g(); veu.style.opacity = 1; setTimeout(() => { if (!morto) { g(); veu.style.opacity = 0 } }, 170) }
function irAte(i, ja) {
  const g = (i.a === 'R' && ui.modo === 'hoje' && feitas(i) < 1 && pecas[i.id].o ? pecas[i.id].o : pecas[i.id].d).G; g.updateWorldMatrix(true, true)
  const c = new T.Box3().setFromObject(g).getCenter(new T.Vector3()), P = [], v = new T.Vector3()
  g.traverse(m => { if (!m.isMesh || m.userData.id !== i.id) return; const q = m.geometry.attributes.position, n = Math.max(1, Math.floor(q.count / 60)); for (let k = 0; k + 2 < q.count; k += n) { v.fromBufferAttribute(q, k); m.localToWorld(v); P.push(v.clone()) } })
  P.sort((a, b) => a.distanceTo(c) - b.distanceTo(c)); const alvo = [c, ...P.filter((_, k) => k % Math.ceil(P.length / 9 || 1) === 0)]
  const vejo = (X, Y, p) => { v.set(X, 1.65, -Y); const dir = p.clone().sub(v), L = dir.length(); rc.set(v.clone(), dir.normalize()); rc.far = L + .3; const h = rc.intersectObjects([...alvos.filter(m => m.parent.visible), ...casa.solidos.filter(vis)], false)[0]; rc.far = Infinity; return h?.object.userData.id === i.id }
  const f = () => {
    let reserva = null
    for (const p of alvo) { const L = eu.mirantes(p.x, -p.z, p.y); if (i.visao) { const [a, b, c, d] = i.visao, F = L.filter(q => q[1] > a && q[1] < c && q[2] > b && q[2] < d); if (F.length) L.splice(0, L.length, ...F) } // de frente para a máquina, com distância para vê-la inteira
      for (const k of [0, 5, 14, 30, 60]) if (L[k]) { reserva ||= [L[k], p]; if (vejo(L[k][1], L[k][2], p)) { reserva = [L[k], p, 1]; break } } if (reserva?.[2]) break }
    if (reserva) { const [[, X, Y], p] = reserva; eu.poe(X, Y); eu.olha(p.x, -p.z, p.y) }
    eu.vira = 1
  }
  if (ja) f(); else teleporta(f)
}
const aberto = a => { rc.set(new T.Vector3(eu.x, 1.65, -eu.y), new T.Vector3(Math.cos(a), 0, -Math.sin(a))); rc.far = 9; const h = rc.intersectObjects(casa.G.children.flatMap(g => g.visible ? g.children.filter(m => m.isMesh) : []), false)[0]; rc.far = Infinity; return h ? h.distance : 9 }
const vis = o => { for (; o; o = o.parent) if (!o.visible) return false; return true }
function olhaPara(px, py) {
  rc.setFromCamera(new T.Vector2(px, py), cam); rc.far = 30
  const h = rc.intersectObjects([...alvos.filter(m => m.parent.visible), ...casa.solidos.filter(vis)], false)[0]; rc.far = Infinity
  return h && { id: h.object.userData.id, chao: h.object.userData.chao, p: h.point, d: h.distance }
}
let ar = null
ouve(cv, 'pointerdown', e => { if (!andando || ar) return; cv.setPointerCapture(e.pointerId); ar = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0 }; cv.style.cursor = 'grabbing' })
ouve(cv, 'pointermove', e => {
  if (!andando || !ar || e.pointerId !== ar.id) return
  const k = cam.fov * Math.PI / 180 / box.clientHeight * (e.pointerType === 'mouse' ? 1.25 : 1.5), dx = e.clientX - ar.x, dy = e.clientY - ar.y
  ar.m += Math.abs(dx) + Math.abs(dy); ar.x = e.clientX; ar.y = e.clientY; if (ar.m < 6) return
  eu.yaw += dx * k; eu.pitch = Math.max(-1.35, Math.min(1.5, eu.pitch + dy * k)); eu.vira = 1
})
ouve(cv, 'pointercancel', () => ar = null)
ouve(cv, 'pointerup', e => {
  if (!andando || !ar || e.pointerId !== ar.id) return; const clique = ar.m < 7; ar = null; cv.style.cursor = 'grab'; if (!clique) return
  const b = cv.getBoundingClientRect(), n = (x, y) => olhaPara(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1), h = n(e.clientX, e.clientY)
  if (h?.id) return quando.sel(h.id)
  if (h?.chao) { eu.irPara(h.p.x, -h.p.z); passos++; return }
  if (ui.sel) quando.sel(null)
})
ouve(cv, 'wheel', e => { if (andando) { const a = eu.yaw, v = -Math.sign(e.deltaY) * .22; eu.rota = null; eu.passo(Math.cos(a) * v, Math.sin(a) * v); eu.vira = 1 } }, { passive: true })
const TEC = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/
ouve(window, 'keydown', e => { if (!andando || !TEC.test(e.code) || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; eu.tecla[e.code] = 1; passos++; if (e.code.startsWith('Arrow')) e.preventDefault() })
ouve(window, 'keyup', e => delete eu.tecla[e.code]); ouve(window, 'blur', () => eu.tecla = {})
{ const j = joy, b = j.firstElementChild; let id = null
  const mv = e => { if (e.pointerId !== id) return; const q = j.getBoundingClientRect(), r = q.width / 2; let x = (e.clientX - q.left - r) / r, y = (e.clientY - q.top - r) / r; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d } eu.joy = [x, y]; b.style.transform = `translate(${x * r * .6}px,${y * r * .6}px)`; passos++ }
  const fim = e => { if (e.pointerId !== id) return; id = null; eu.joy = [0, 0]; b.style.transform = '' }
  ouve(j, 'pointerdown', e => { id = e.pointerId; j.setPointerCapture(id); mv(e) }); ouve(j, 'pointermove', mv); ouve(j, 'pointerup', fim); ouve(j, 'pointercancel', fim) }

// minimapa
const [MX0, MY1, ML, MA] = PR.mapa, planta = D.casa; let fundo = null
function minimapa() {
  const w = mapa.clientWidth, dpr = Math.min(2, devicePixelRatio); if (!w) return; const W = Math.round(w * dpr), k = W / ML, H = Math.round(MA * k), P = (x, y) => [(x - MX0) * k, (MY1 - y) * k]
  if (!fundo || fundo.width !== W) {
    mapa.width = W; mapa.height = H; fundo = document.createElement('canvas'); fundo.width = W; fundo.height = H; const q = fundo.getContext('2d')
    const area = (rs, c) => { q.fillStyle = c; q.beginPath(); for (const r of rs) for (const a of r) { a.forEach((p, n) => n ? q.lineTo(...P(...p)) : q.moveTo(...P(...p))); q.closePath() } q.fill('evenodd') }
    area([[planta.pe]], '#fff'); area(planta.par, '#64748b'); area(planta.jan.map(r => [r]), '#a9d3ee'); area(planta.vid, '#7fb6d3'); for (const m of planta.mesa) area([[m]], '#e6ebf2')
  }
  const q = mapa.getContext('2d'); q.clearRect(0, 0, W, H); q.drawImage(fundo, 0, 0)
  for (const i of it) { const o = pecas[i.id]; if (!visivel(i) || !o.d.G.visible) continue; if (!o.c) { const b = new T.Box3().setFromObject(o.d.G).getCenter(new T.Vector3()); o.c = [b.x, -b.z] } q.fillStyle = '#' + ST[status(i)].c.toString(16).padStart(6, '0'); const [x, y] = P(...o.c), r = (ui.sel === i.id ? 3.4 : 1.7) * dpr; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill() }
  if (eu.rota) { q.strokeStyle = '#2f5fe8'; q.lineWidth = 1.5 * dpr; q.beginPath(); q.moveTo(...P(eu.x, eu.y)); eu.rota.forEach(p => q.lineTo(...P(...p))); q.stroke() }
  const [x, y] = P(eu.x, eu.y), a = -eu.yaw, f = cam.fov * cam.aspect * .5 * Math.PI / 180; q.fillStyle = '#2f5fe838'; q.beginPath(); q.moveTo(x, y); q.arc(x, y, 24 * dpr, a - Math.min(f, .9), a + Math.min(f, .9)); q.fill()
  q.fillStyle = '#2f5fe8'; q.strokeStyle = '#fff'; q.lineWidth = 2 * dpr; q.beginPath(); q.arc(x, y, 5 * dpr, 0, 7); q.fill(); q.stroke()
}
ouve(mapa, 'click', e => { const b = mapa.getBoundingClientRect(), x = MX0 + (e.clientX - b.left) / b.width * ML, y = MY1 - (e.clientY - b.top) / b.height * MA; teleporta(() => eu.poe(x, y)) })
function quadroAndar(t) {
  let dt = Math.min(.3, (t - ultimo) / 1000 || 0), mov = eu.vira; eu.vira = 0
  for (; dt > 0; dt -= .04) mov = eu.tick(Math.min(dt, .04)) || mov // velocidade igual em aparelho lento
  if (mov) { sujo = true; if (passos > 3 || eu.dist > 6) quando.ajuda(false) }
  if (sujo) { eu.aplica(!parado); lanterna.position.copy(cam.position); minimapa() }
  if (t - tMira > 160 && (sujo || !tMira)) { tMira = t; const h = olhaPara(0, 0); aponta = h?.id || null; miraEm(aponta === ui.sel ? null : aponta) }
}
function loop(t = 0) {
  if (morto) return
  quadro = requestAnimationFrame(loop)
  if (andando) { quadroAndar(t); ultimo = t; if (sujo) { sujo = false; R.render(sc, cam) } return }
  ultimo = t
  if (anim) { anim.t = Math.min(1, anim.t + .035); const k = 1 - Math.pow(1 - anim.t, 3); cam.position.lerpVectors(anim.a, anim.b, k); oc.target.lerpVectors(anim.c, anim.d, k); if (anim.t === 1) anim = null; sujo = true }
  oc.update(); if (sujo) { sujo = false; R.render(sc, cam) }
}
tam(); pintar(); geral(); if (anim) { cam.position.copy(anim.b); oc.target.copy(anim.d); anim = null } loop()

return {
  /** andamento novo (do próprio usuário ou de outra pessoa) */
  atualiza(p) {
    P3 = p
    for (const i of it) if (i.a === 'R' && pecas[i.id].o.de !== JSON.stringify(origem(i))) {
      const v = pecas[i.id].o; for (const m of v.G.children) { const k = alvos.indexOf(m); if (k >= 0) alvos.splice(k, 1) } solta(v.G); pecas[i.id].o = montaOrigem(i)
    }
    pintar()
  },
  seleciona(id, voar) { ui.sel = by[id] ? id : null; if (andando && ui.sel) { passos = 9; quando.ajuda(false) } pintar(); if (ui.sel && voar) foca(by[ui.sel]) },
  foca: id => by[id] && foca(by[id]),
  filtra(acao, stat) { ui.acao = acao; ui.stat = stat; pintar() },
  momento(m) { ui.modo = m; pintar() },
  camada(k, liga) { ui.cam[k] = liga; pintar(); if (andando) eu.poe(eu.x, eu.y) },
  vista,
  verTudo() { mexeu = false; geral() },
  irPara(x, y) { teleporta(() => { eu.poe(x, y); eu.olhaAberto(aberto) }); cv.focus() },
  distancia: id => by[id]?.a === 'R' ? dist(by[id]) : 0,
  /** posição da peça na tela e desenho forçado, para testes */
  teste: { eu, cam, oc, R, desenha() { eu.aplica(); lanterna.position.copy(cam.position); minimapa(); R.render(sc, cam) }, tela(id) { const v = centro(by[id]).getCenter(new T.Vector3()).project(cam), b = cv.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height] }, olhaPara },
  destroi() { morto = true; cancelAnimationFrame(quadro); corte.abort(); ro.disconnect(); oc.dispose(); solta(sc); R.dispose(); R.forceContextLoss(); cv.remove() },
}
}
