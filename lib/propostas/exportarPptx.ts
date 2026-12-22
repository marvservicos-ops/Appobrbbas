// PowerPoint (.pptx) da proposta com pptxgenjs, em A4 retrato (8,27" × 11,69").
// Slides não "fluem" sozinhos: estimamos a altura de cada bloco e abrimos um
// novo slide (com cabeçalho e rodapé) quando o conteúdo não cabe.

import PptxGenJS from 'pptxgenjs'
import { MARCA, COR } from './marca'
import type { DocumentoProposta, Bloco, LinhaCampo, ItemLista } from './documento'
import { type Recursos, type Imagem, dataUri, encaixar } from './recursos'

type Slide = ReturnType<PptxGenJS['addSlide']>
type TextoRun = { text: string; options?: Record<string, unknown> }

const FONTE = 'Arial'
const PAG = { w: 8.27, h: 11.69 }
const MX = 0.75
const LARG = PAG.w - MX * 2
const TOPO = 1.12
const LIMITE = 10.62

// Altura estimada de um texto (polegadas) em Arial
function alturaTexto(texto: string, larguraIn: number, tamPt: number, negrito = false, entrelinha = 1.22) {
  const porLinha = Math.max(8, Math.floor((larguraIn * 72) / (tamPt * (negrito ? 0.56 : 0.52))))
  const linhas = (texto || ' ').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / porLinha)), 0)
  return (linhas * tamPt * entrelinha) / 72
}

const txt = (o: Record<string, unknown>) => ({ fontFace: FONTE, margin: 0, valign: 'top' as const, color: COR.tinta, fontSize: 10, lineSpacingMultiple: 1.05, ...o })

class Fluxo {
  pres: PptxGenJS
  d: DocumentoProposta
  r: Recursos
  slide!: Slide
  y = TOPO
  internos: Slide[] = []
  // modo ensaio: desenha num slide de mentira só para medir a altura de uma seção
  ensaio = false
  paginasNoEnsaio = 0

  constructor(pres: PptxGenJS, d: DocumentoProposta, r: Recursos) {
    this.pres = pres; this.d = d; this.r = r
  }

  novaPagina() {
    if (this.ensaio) { this.paginasNoEnsaio++; this.y = TOPO; return }
    const s = this.pres.addSlide()
    s.background = { color: COR.branco }
    const logo = this.r.marca.principalPositivaJusta
    const h = 0.27
    s.addImage({ data: dataUri(logo), x: MX, y: 0.5, w: (h * logo.w) / logo.h, h })
    s.addText(`Proposta Nº ${this.d.numero}`, txt({ x: PAG.w - MX - 3, y: 0.58, w: 3, h: 0.2, fontSize: 7.5, color: COR.grafite, align: 'right' }))
    s.addShape('line', { x: MX, y: 0.92, w: LARG, h: 0, line: { color: COR.concreto, width: 0.5 } })
    s.addShape('line', { x: MX, y: 10.86, w: LARG, h: 0, line: { color: COR.concreto, width: 0.5 } })
    s.addText(`${MARCA.rodape1}\n${MARCA.rodape2}`, txt({ x: MX, y: 10.93, w: LARG - 0.8, h: 0.3, fontSize: 6.5, color: COR.grafite, lineSpacingMultiple: 1.2 }))
    this.slide = s
    this.internos.push(s)
    this.y = TOPO
  }

  /** Altura da seção desenhada numa página vazia; null se ela não cabe numa página. */
  alturaSecao(sec: DocumentoProposta['secoes'][number]): number | null {
    const m = new Fluxo(this.pres, this.d, this.r)
    m.ensaio = true
    const nada = () => undefined
    m.slide = { addText: nada, addImage: nada, addShape: nada, addTable: nada } as unknown as Slide
    m.y = TOPO
    m.tituloSecao(sec.numero, sec.titulo, 0)
    for (const b of sec.blocos) m.bloco(b)
    return m.paginasNoEnsaio ? null : m.y - TOPO
  }

  garantir(h: number) {
    if (this.y + h > LIMITE && this.y > TOPO + 0.01) this.novaPagina()
  }

  espaco(h: number) { this.y += h }

  texto(conteudo: string | TextoRun[], o: { tam?: number; cor?: string; negrito?: boolean; x?: number; w?: number; depois?: number; alinhar?: string; maiusc?: boolean; espacoLetra?: number; alturaMin?: number } = {}) {
    const tam = o.tam ?? 10
    const w = o.w ?? LARG
    const bruto = typeof conteudo === 'string' ? conteudo : conteudo.map(c => c.text).join('')
    const h = Math.max(o.alturaMin ?? 0, alturaTexto(bruto, w, tam, o.negrito) + 0.04)
    this.garantir(h)
    const valor = typeof conteudo === 'string' ? (o.maiusc ? conteudo.toUpperCase() : conteudo) : conteudo
    this.slide.addText(valor as any, txt({ x: o.x ?? MX, y: this.y, w, h, fontSize: tam, color: o.cor ?? COR.tinta, bold: o.negrito, align: o.alinhar ?? 'left', charSpacing: o.espacoLetra }))
    this.y += h + (o.depois ?? 0.08)
  }

  rotulo(t: string, depois = 0.06) {
    this.texto(t, { tam: 7.5, cor: COR.aco, negrito: true, maiusc: true, espacoLetra: 1.2, depois })
  }

  tituloSecao(numero: string, titulo: string, reservar = 0.9) {
    this.garantir(0.5 + reservar)
    this.y += 0.22
    this.slide.addText([
      { text: `${numero.padStart(2, '0')}   `, options: { color: COR.aco, bold: true } },
      { text: titulo, options: { color: COR.marinho, bold: true } },
    ], txt({ x: MX, y: this.y, w: LARG, h: 0.3, fontSize: 13 }))
    this.y += 0.34
    this.slide.addShape('line', { x: MX, y: this.y, w: LARG, h: 0, line: { color: COR.concreto, width: 0.5 } })
    this.y += 0.14
  }

  lista(itens: ItemLista[], numerada?: string) {
    const recuo = 0.32
    itens.forEach((it, i) => {
      const corpo = (it.titulo ? `${it.titulo}: ` : '') + it.texto
      const h = alturaTexto(corpo, LARG - recuo, 10) + 0.04
      this.garantir(h)
      if (numerada) this.slide.addText(`${numerada}.${i + 1}`, txt({ x: MX, y: this.y, w: recuo, h: 0.2, fontSize: 10, bold: true, color: COR.aco }))
      else this.slide.addShape('rect', { x: MX + 0.02, y: this.y + 0.06, w: 0.055, h: 0.055, fill: { color: COR.aco }, line: { color: COR.aco, width: 0 } })
      const runs: TextoRun[] = []
      if (it.titulo) runs.push({ text: `${it.titulo}: `, options: { bold: true, color: COR.marinho } })
      runs.push({ text: it.texto })
      this.slide.addText(runs as any, txt({ x: MX + recuo, y: this.y, w: LARG - recuo, h }))
      this.y += h + 0.07
    })
  }

  // Tabela paginada: repete o cabeçalho quando quebra de slide
  tabela(colW: number[], cab: string[] | null, linhas: { celulas: string[]; negrito?: boolean[]; cores?: string[]; fundo?: string; tamLinha?: number; juntarProximas?: number }[], o: { alinhar?: string[]; x?: number; bordaTopo?: boolean; tam?: number; tams?: number[]; reservarFim?: number } = {}) {
    const x = o.x ?? MX
    const tam = o.tam ?? 9.5
    const pad = 0.08
    const alturaLinha = (cels: string[], t: number, negrito = false) => Math.max(0.3, ...cels.map((c, i) => alturaTexto(c, colW[i] - pad * 2, o.tams?.[i] ?? t, negrito) + pad * 2))
    const desenharCab = () => {
      if (!cab) return
      const h = alturaLinha(cab, 7.5, true)
      this.slide.addTable([cab.map((t, i) => ({ text: t.toUpperCase(), options: { bold: true, color: COR.branco, fill: { color: COR.marinho }, fontSize: 7.5, charSpacing: 0.8, align: (o.alinhar?.[i] ?? 'left') as any } }))], {
        x, y: this.y, w: colW.reduce((a, b) => a + b, 0), colW, rowH: [h], fontFace: FONTE, margin: pad * 72, border: { type: 'none' }, valign: 'middle',
      })
      this.y += h
    }
    const hCab = cab ? alturaLinha(cab, 7.5, true) : 0
    const primeira = linhas[0] ? alturaLinha(linhas[0].celulas, tam) : 0
    this.garantir(hCab + primeira)
    desenharCab()
    const hDe = (i: number) => linhas[i] ? alturaLinha(linhas[i].celulas, linhas[i].tamLinha ?? tam) : 0
    linhas.forEach((l, idx) => {
      const h = hDe(idx)
      // Título de grupo não fica sozinho no pé do slide; última linha vai junto com o que vem depois (total)
      let precisa = h
      for (let k = 1; k <= (l.juntarProximas ?? 0); k++) precisa += hDe(idx + k)
      if (idx === linhas.length - 1) precisa += o.reservarFim ?? 0
      if (idx > 0 && this.y + precisa > LIMITE) { this.novaPagina(); desenharCab() }
      else if (this.y + h > LIMITE) { this.novaPagina(); desenharCab() }
      const borda = { type: 'solid' as const, color: COR.concreto, pt: 0.5 }
      const nenhuma = { type: 'none' as const }
      this.slide.addTable([l.celulas.map((c, i) => ({
        text: c,
        options: { bold: l.negrito?.[i], color: l.cores?.[i] ?? COR.tinta, fontSize: l.tamLinha ?? o.tams?.[i] ?? tam, fill: l.fundo ? { color: l.fundo } : undefined, charSpacing: o.tams?.[i] && o.tams[i] < 9 ? 0.6 : undefined, align: (o.alinhar?.[i] ?? 'left') as any, border: [o.bordaTopo && idx === 0 ? borda : nenhuma, nenhuma, borda, nenhuma] as any },
      }))], { x, y: this.y, w: colW.reduce((a, b) => a + b, 0), colW, rowH: [h], fontFace: FONTE, margin: pad * 72, valign: 'top' })
      this.y += h
    })
  }

  campos(linhas: LinhaCampo[], x = MX, largura = LARG) {
    const c1 = largura * 0.32
    this.tabela([c1, largura - c1], null, linhas.map(l => ({ celulas: [l.rotulo.toUpperCase(), l.valor], negrito: [true, false], cores: [COR.marinho, COR.tinta] })), { x, bordaTopo: true, tams: [7.5, 9.5] })
  }

  bloco(b: Bloco) {
    switch (b.tipo) {
      case 'paragrafo':
        return this.texto(b.texto, { tam: b.destaque ? 9 : 10, cor: b.destaque ? COR.grafite : COR.tinta, depois: 0.12 })
      case 'galeria': {
        const fotos = b.fotos.map(f => ({ ...f, img: this.r.fotos[f.chave] })).filter(f => f.img) as { chave: string; legenda: string; img: Imagem }[]
        if (fotos.length === 1) {
          const f = fotos[0]
          const t = encaixar(f.img, LARG * 0.62, 3.5)
          this.garantir(t.h + 0.3)
          this.slide.addImage({ data: dataUri(f.img), x: MX, y: this.y, w: t.w, h: t.h })
          if (f.legenda) this.slide.addText(f.legenda, txt({ x: MX, y: this.y + t.h + 0.05, w: LARG, h: 0.18, fontSize: 7.5, color: COR.grafite }))
          this.y += t.h + (f.legenda ? 0.3 : 0.1)
          return this.espaco(0.1)
        }
        const gap = 0.2, cw = (LARG - gap) / 2
        for (let i = 0; i < fotos.length; i += 2) {
          const par = fotos.slice(i, i + 2)
          const tams = par.map(f => encaixar(f.img, cw, 2.45))
          const h = Math.max(...tams.map(t => t.h))
          const temLegenda = par.some(f => f.legenda)
          this.garantir(h + (temLegenda ? 0.3 : 0.1))
          par.forEach((f, j) => {
            const x = MX + j * (cw + gap)
            this.slide.addShape('rect', { x, y: this.y, w: cw, h, fill: { color: COR.offWhite }, line: { color: COR.offWhite, width: 0 } })
            this.slide.addImage({ data: dataUri(f.img), x: x + (cw - tams[j].w) / 2, y: this.y + (h - tams[j].h) / 2, w: tams[j].w, h: tams[j].h })
            if (f.legenda) this.slide.addText(f.legenda, txt({ x, y: this.y + h + 0.05, w: cw, h: 0.18, fontSize: 7.5, color: COR.grafite }))
          })
          this.y += h + (temLegenda ? 0.32 : 0.14)
        }
        return this.espaco(0.04)
      }
      case 'subtitulo':
        this.garantir(0.7)
        this.espaco(0.1)
        return this.texto(b.texto, { tam: 10.5, negrito: true, cor: COR.marinho, depois: 0.06 })
      case 'lista':
        return this.lista(b.itens, b.numerada)
      case 'campos':
        this.campos(b.linhas); return this.espaco(0.1)
      case 'foto-campos': {
        const foto = b.foto ? this.r.fotos[b.foto] : undefined
        if (!foto) { this.campos(b.linhas); return this.espaco(0.12) }
        const wFoto = 2.7
        const tam = encaixar(foto, wFoto, 3)
        const hCampos = b.linhas.reduce((s, l) => s + Math.max(0.3, alturaTexto(l.valor, (LARG - wFoto - 0.25) * 0.68 - 0.16, 9.5) + 0.16), 0)
        this.garantir(Math.max(tam.h + 0.25, hCampos))
        const y0 = this.y
        this.slide.addImage({ data: dataUri(foto), x: MX, y: y0, w: tam.w, h: tam.h })
        this.slide.addText(b.legenda, txt({ x: MX, y: y0 + tam.h + 0.05, w: wFoto, h: 0.18, fontSize: 7.5, color: COR.grafite }))
        if (b.linhas.length) this.campos(b.linhas, MX + wFoto + 0.25, LARG - wFoto - 0.25)
        this.y = Math.max(this.y, y0 + tam.h + 0.3)
        return this.espaco(0.1)
      }
      case 'autoridade': {
        const c1 = 1.9
        this.garantir(0.9)
        this.slide.addShape('line', { x: MX, y: this.y, w: LARG, h: 0, line: { color: COR.concreto, width: 0.5 } })
        for (const l of b.linhas) {
          const h = alturaTexto(l.texto, LARG - c1, 9.5) + 0.2 + 0.24
          this.garantir(h)
          if (this.y === TOPO) this.slide.addShape('line', { x: MX, y: this.y, w: LARG, h: 0, line: { color: COR.concreto, width: 0.5 } })
          this.slide.addText(l.rotulo, txt({ x: MX, y: this.y + 0.12, w: c1, h: 0.3, fontSize: 14, bold: true, color: COR.marinho }))
          this.slide.addText(l.titulo, txt({ x: MX + c1, y: this.y + 0.12, w: LARG - c1, h: 0.2, fontSize: 9.5, bold: true, color: COR.aco }))
          this.slide.addText(l.texto, txt({ x: MX + c1, y: this.y + 0.34, w: LARG - c1, h: h - 0.4, fontSize: 9.5, color: COR.grafite }))
          this.y += h
          this.slide.addShape('line', { x: MX, y: this.y, w: LARG, h: 0, line: { color: COR.concreto, width: 0.5 } })
        }
        return this.espaco(0.16)
      }
      case 'faixa': {
        const h = 0.5 + b.linhas.length * 0.22
        this.garantir(h)
        this.slide.addShape('rect', { x: MX, y: this.y, w: LARG, h, fill: { color: COR.marinho }, line: { color: COR.marinho, width: 0 } })
        this.slide.addText(b.titulo.toUpperCase(), txt({ x: MX + 0.25, y: this.y + 0.18, w: LARG - 0.5, h: 0.16, fontSize: 7, bold: true, color: COR.sinal, charSpacing: 1.4 }))
        b.linhas.forEach((l, i) => {
          const yy = this.y + 0.42 + i * 0.22
          this.slide.addShape('rect', { x: MX + 0.25, y: yy + 0.055, w: 0.05, h: 0.05, fill: { color: COR.sinal }, line: { color: COR.sinal, width: 0 } })
          this.slide.addText(l, txt({ x: MX + 0.42, y: yy, w: LARG - 0.67, h: 0.2, fontSize: 9.5, color: COR.branco }))
        })
        this.y += h
        return this.espaco(0.18)
      }
      case 'parque': {
        const w = [LARG * 0.4, LARG * 0.1, LARG * 0.3, LARG * 0.2]
        this.tabela(w, ['Classe / equipamento', 'Qtd.', 'Capacidade / detalhe', 'Periodicidade'],
          b.itens.map(it => ({ celulas: [it.classe, it.quantidade || '—', it.detalhe || '—', it.periodicidade || '—'], cores: [COR.tinta, COR.tinta, COR.grafite, COR.tinta] })),
          { alinhar: ['left', 'center', 'left', 'left'] })
        return this.espaco(0.14)
      }
      case 'precos': {
        const w = [0.08, 0.44, 0.08, 0.09, 0.15, 0.16].map(f => f * LARG)
        const al = ['left', 'left', 'center', 'center', 'right', 'right']
        this.tabela(w, ['Item', 'Descrição do fornecimento / serviço', 'Un.', 'Qtd.', 'Unitário', b.colunaValor],
          b.linhas.map(l => l.tipo === 'grupo'
            ? { celulas: ['', l.descricao.toUpperCase(), '', '', '', ''], negrito: [false, true], cores: [COR.aco, COR.aco], fundo: COR.offWhite, tamLinha: 8, juntarProximas: 2 }
            : l.tipo === 'subtotal'
              ? { celulas: ['', l.descricao, '', '', '', l.subtotal], negrito: [false, true, false, false, false, true], cores: [COR.marinho, COR.marinho, COR.marinho, COR.marinho, COR.marinho, COR.marinho] }
              : { celulas: [l.item, l.descricao, l.unidade, l.quantidade, l.unitario, l.subtotal], negrito: [false, false, false, false, false, true] }),
          { alinhar: al, reservarFim: 0.48 })
        const hTotal = 0.42
        this.garantir(hTotal + 0.3)
        this.slide.addShape('rect', { x: MX, y: this.y, w: LARG, h: hTotal, fill: { color: COR.marinho }, line: { color: COR.marinho, width: 0 } })
        this.slide.addShape('rect', { x: MX, y: this.y, w: LARG, h: 0.028, fill: { color: COR.sinal }, line: { color: COR.sinal, width: 0 } })
        this.slide.addText(b.rotuloTotal.toUpperCase(), txt({ x: MX + 0.1, y: this.y, w: LARG * 0.6, h: hTotal, fontSize: 8.5, bold: true, color: COR.branco, valign: 'middle', charSpacing: 0.8 }))
        this.slide.addText(b.total, txt({ x: MX + LARG * 0.5, y: this.y, w: LARG * 0.5 - 0.1, h: hTotal, fontSize: 12, bold: true, color: COR.branco, align: 'right', valign: 'middle' }))
        this.y += hTotal + 0.06
        if (b.extenso) this.texto(b.extenso, { tam: 8.5, depois: 0.04 })
        if (b.nota) this.texto(b.nota, { tam: 8, cor: COR.grafite })
        return
      }
      case 'aceite': {
        const metade = LARG / 2
        this.texto(b.texto, { depois: 0.3 })
        this.garantir(1.9)
        const y0 = this.y
        const coluna = (x: number, titulo: string, extra: string, linhas: string[]): number => {
          this.slide.addText(titulo, txt({ x, y: y0, w: metade - 0.25, h: 0.2, bold: true, color: COR.marinho }))
          if (extra) this.slide.addText(extra, txt({ x, y: y0 + 0.24, w: metade - 0.25, h: 0.2, fontSize: 9, color: COR.grafite }))
          this.slide.addShape('line', { x, y: y0 + 0.95, w: metade - 0.25, h: 0, line: { color: COR.tinta, width: 0.75 } })
          // linhas longas (nome do cliente) quebram: empilha pela altura real de cada uma
          let yl = y0 + 1.03
          linhas.forEach((l, j) => {
            const tam = j === 0 ? 10 : 9
            const h = Math.max(0.2, alturaTexto(l, metade - 0.25, tam, j === 0) + 0.03)
            this.slide.addText(l, txt({ x, y: yl, w: metade - 0.25, h, fontSize: tam, bold: j === 0, color: j === 0 ? COR.tinta : COR.grafite }))
            yl += h
          })
          return yl
        }
        const fim = Math.max(coluna(MX, 'Atenciosamente,', '', b.marv), coluna(MX + metade + 0.25, 'De acordo:', b.dataLinha, b.cliente))
        this.y = fim + 0.2
        return
      }
    }
  }
}

// Quanto do primeiro bloco precisa caber junto com o título da seção
function alturaBloco(b: Bloco, r: Recursos): number {
  switch (b.tipo) {
    case 'aceite': return alturaTexto(b.texto, LARG, 10) + 0.3 + 1.9
    case 'foto-campos': {
      const foto = b.foto ? r.fotos[b.foto] : undefined
      return foto ? encaixar(foto, 2.7, 3).h + 0.35 : 0.4 * b.linhas.length + 0.2
    }
    case 'galeria': {
      const fotos = b.fotos.map(f => r.fotos[f.chave]).filter(Boolean) as Imagem[]
      if (fotos.length === 1) return encaixar(fotos[0], LARG * 0.62, 3.5).h + 0.35
      return Math.max(0.5, ...fotos.slice(0, 2).map(img => encaixar(img, (LARG - 0.2) / 2, 2.45).h)) + 0.35
    }
    case 'precos': return b.linhas.length <= 8 ? 0.4 * (b.linhas.length + 1) + 0.75 : 1.2
    case 'faixa': return 0.7 + b.linhas.length * 0.22
    case 'paragrafo': return b.texto.length <= 700 ? alturaTexto(b.texto, LARG, 10) + 0.2 : 0.9
    case 'autoridade': return 1.4
    default: return 0.9
  }
}

function capa(pres: PptxGenJS, d: DocumentoProposta, r: Recursos) {
  const s = pres.addSlide()
  s.background = { color: COR.marinho }
  const logo = r.marca.principalNegativaJusta
  const lw = 3.3
  s.addImage({ data: dataUri(logo), x: MX, y: 0.9, w: lw, h: (lw * logo.h) / logo.w })
  s.addText(d.seloCapa, txt({ x: MX, y: 3.45, w: LARG, h: 0.2, fontSize: 7.5, bold: true, color: COR.concreto, charSpacing: 1.6 }))
  s.addShape('rect', { x: MX, y: 3.82, w: 0.6, h: 0.028, fill: { color: COR.sinal }, line: { color: COR.sinal, width: 0 } })
  s.addText(d.kicker.toUpperCase(), txt({ x: MX, y: 4.08, w: LARG, h: 0.22, fontSize: 10, bold: true, color: COR.sinal, charSpacing: 2 }))
  const hTitulo = alturaTexto(d.titulo, LARG, 30, true, 1.15) + 0.1
  s.addText(d.titulo, txt({ x: MX, y: 4.42, w: LARG, h: hTitulo, fontSize: 30, bold: true, color: COR.branco, lineSpacingMultiple: 1.0 }))
  s.addText(MARCA.tagline, txt({ x: MX, y: 4.42 + hTitulo + 0.15, w: LARG, h: 0.25, fontSize: 11, color: COR.concreto }))

  const logoCliente = r.fotos.logoCliente
  const linhas: string[] = []
  if (d.cliente.contato) linhas.push(`A/C: ${d.cliente.contato}${d.cliente.cargo ? ` · ${d.cliente.cargo}` : ''}`)
  if (d.cliente.local) linhas.push(`Unidade / Local: ${d.cliente.local}`)
  if (d.referencia) linhas.push(d.referencia)
  const wTexto = LARG - 0.6 - (logoCliente ? 1.5 : 0)
  const hLinhas = linhas.reduce((t, l) => t + alturaTexto(l, wTexto, 9), 0)
  const hCaixa = 1.15 + hLinhas
  const yCaixa = 10.35 - hCaixa
  s.addShape('rect', { x: MX, y: yCaixa, w: LARG, h: hCaixa, fill: { color: COR.marinhoCaixa }, line: { color: COR.marinhoCaixa, width: 0 } })
  s.addShape('rect', { x: MX, y: yCaixa, w: 0.042, h: hCaixa, fill: { color: COR.sinal }, line: { color: COR.sinal, width: 0 } })
  s.addText('PREPARADA EXCLUSIVAMENTE PARA', txt({ x: MX + 0.3, y: yCaixa + 0.25, w: wTexto, h: 0.16, fontSize: 7, bold: true, color: COR.sinal, charSpacing: 1.4 }))
  s.addText(d.cliente.nome || 'Cliente', txt({ x: MX + 0.3, y: yCaixa + 0.45, w: wTexto, h: 0.3, fontSize: 16, bold: true, color: COR.branco }))
  s.addText([...linhas, `Proposta Nº ${d.numero}  ·  ${d.localData.replace(/\.$/, '')}`].join('\n'), txt({ x: MX + 0.3, y: yCaixa + 0.82, w: wTexto, h: hLinhas + 0.25, fontSize: 9, color: COR.concreto, lineSpacingMultiple: 1.15 }))
  if (logoCliente) {
    const t = encaixar(logoCliente, 1.05, 0.62)
    const xTile = MX + LARG - 1.45, yTile = yCaixa + (hCaixa - 0.82) / 2
    s.addShape('rect', { x: xTile, y: yTile, w: 1.25, h: 0.82, fill: { color: COR.branco }, line: { color: COR.branco, width: 0 } })
    s.addImage({ data: dataUri(logoCliente), x: xTile + (1.25 - t.w) / 2, y: yTile + (0.82 - t.h) / 2, w: t.w, h: t.h })
  }
  s.addText(`${MARCA.rodape1}\n${MARCA.rodape2}`, txt({ x: MX, y: 10.95, w: LARG, h: 0.3, fontSize: 6.5, color: COR.concreto, lineSpacingMultiple: 1.2 }))
}

function contracapa(pres: PptxGenJS, d: DocumentoProposta, r: Recursos) {
  const s = pres.addSlide()
  s.background = { color: COR.marinho }
  const tSelo = 1.0
  s.addImage({ data: dataUri(r.marca.seloNegativa), x: (PAG.w - tSelo) / 2, y: 2.75, w: tSelo, h: tSelo })
  s.addText(MARCA.nomeComercial, txt({ x: MX, y: 4.05, w: LARG, h: 0.32, fontSize: 16, bold: true, color: COR.branco, align: 'center' }))
  s.addText(MARCA.tagline, txt({ x: MX, y: 4.42, w: LARG, h: 0.22, fontSize: 10.5, color: COR.concreto, align: 'center' }))
  s.addShape('rect', { x: (PAG.w - 0.6) / 2, y: 4.95, w: 0.6, h: 0.028, fill: { color: COR.sinal }, line: { color: COR.sinal, width: 0 } })
  s.addText('Obrigado pela confiança.', txt({ x: MX, y: 5.25, w: LARG, h: 0.45, fontSize: 24, bold: true, color: COR.branco, align: 'center' }))
  const wc = 4.8, hc = 0.65 + d.contatos.length * 0.21
  const xc = (PAG.w - wc) / 2, yc = 6.15
  s.addShape('rect', { x: xc, y: yc, w: wc, h: hc, fill: { color: COR.marinhoCaixa }, line: { color: COR.marinhoCaixa, width: 0 } })
  s.addShape('rect', { x: xc, y: yc, w: wc, h: 0.028, fill: { color: COR.sinal }, line: { color: COR.sinal, width: 0 } })
  s.addText('CONTATO DIRETO DA ENGENHARIA', txt({ x: xc, y: yc + 0.22, w: wc, h: 0.16, fontSize: 7, bold: true, color: COR.sinal, align: 'center', charSpacing: 1.4 }))
  s.addText(d.contatos.join('\n'), txt({ x: xc + 0.2, y: yc + 0.46, w: wc - 0.4, h: d.contatos.length * 0.21, fontSize: 9, color: COR.branco, align: 'center', lineSpacingMultiple: 1.25 }))
  s.addText(`${MARCA.rodape1}\n${MARCA.rodape2}`, txt({ x: MX, y: 10.95, w: LARG, h: 0.3, fontSize: 6.5, color: COR.concreto, align: 'center', lineSpacingMultiple: 1.2 }))
  void r
}

export function montarPptx(d: DocumentoProposta, r: Recursos): PptxGenJS {
  const pres = new PptxGenJS()
  pres.defineLayout({ name: 'A4_RETRATO', width: PAG.w, height: PAG.h })
  pres.layout = 'A4_RETRATO'
  pres.author = MARCA.razaoSocial
  pres.company = MARCA.razaoSocial
  pres.title = `Proposta ${d.numero}`
  pres.subject = d.titulo
  pres.theme = { headFontFace: FONTE, bodyFontFace: FONTE }

  if (d.capa) capa(pres, d, r)

  const f = new Fluxo(pres, d, r)
  f.novaPagina()

  // Identificação
  const logoCliente = r.fotos.logoCliente
  const wTopo = logoCliente ? LARG - 1.7 : LARG
  if (logoCliente) {
    const t = encaixar(logoCliente, 1.5, 0.65)
    f.slide.addImage({ data: dataUri(logoCliente), x: MX + LARG - t.w, y: TOPO, w: t.w, h: t.h })
  }
  f.texto(d.localData, { tam: 9, cor: COR.grafite, depois: 0.16, w: wTopo })
  f.texto(`${d.kicker} · Nº ${d.numero}`, { tam: 7.5, cor: COR.aco, negrito: true, maiusc: true, espacoLetra: 1.2, depois: 0.04, w: wTopo })
  f.texto(d.titulo, { tam: 17, negrito: true, cor: COR.marinho, depois: d.referencia ? 0.04 : 0.22, w: wTopo })
  if (d.referencia) f.texto(d.referencia, { tam: 9, cor: COR.grafite, depois: 0.22, w: wTopo })

  const metade = LARG / 2
  const destinatario = d.destinatario.length ? d.destinatario : ['—']
  const hDest = destinatario.reduce((t, l) => t + alturaTexto(l, metade - 0.2, 9.5), 0)
  const hElab = d.elaboracao.reduce((t, e) => t + alturaTexto(e.nome, metade - 0.2, 9.5, true) + alturaTexto(e.detalhe, metade - 0.2, 8.5) + 0.06, 0)
  const y0 = f.y
  ;['Destinatário', 'Elaboração técnica MARV'].forEach((titulo, i) => {
    const x = MX + i * (metade + 0.1)
    f.slide.addShape('line', { x, y: y0, w: metade - 0.2, h: 0, line: { color: COR.concreto, width: 0.5 } })
    f.slide.addText(titulo.toUpperCase(), txt({ x, y: y0 + 0.08, w: metade - 0.2, h: 0.16, fontSize: 7.5, bold: true, color: COR.aco, charSpacing: 1.2 }))
  })
  f.slide.addText(destinatario.map((l, i) => ({ text: l, options: { bold: i === 0, color: i === 0 ? COR.tinta : COR.grafite, breakLine: i < destinatario.length - 1 } })) as any,
    txt({ x: MX, y: y0 + 0.32, w: metade - 0.2, h: hDest + 0.05, fontSize: 9.5 }))
  const elab: TextoRun[] = []
  d.elaboracao.forEach((e, i) => {
    elab.push({ text: e.nome, options: { bold: true, fontSize: 9.5, breakLine: true } })
    elab.push({ text: e.detalhe, options: { fontSize: 8.5, color: COR.grafite, breakLine: i < d.elaboracao.length - 1 } })
  })
  f.slide.addText(elab as any, txt({ x: MX + metade + 0.1, y: y0 + 0.32, w: metade - 0.2, h: hElab + 0.05, fontSize: 9.5, paraSpaceAfter: 2 }))
  f.y = y0 + 0.32 + Math.max(hDest, hElab) + 0.3

  f.texto('Prezados Senhores,', { depois: 0.08 })
  if (d.abertura) f.texto(d.abertura, { depois: 0.16 })
  if (d.localidade) {
    f.garantir(alturaBloco(d.localidade, r) + 0.3)
    f.rotulo('Localidade · Local de prestação dos serviços', 0.08)
    f.bloco(d.localidade)
  }

  for (const s of d.secoes) {
    // seção que cabe numa página nunca é dividida: se não couber no resto desta, vai inteira para a próxima
    const h = f.alturaSecao(s)
    if (h !== null) f.garantir(h)
    f.tituloSecao(s.numero, s.titulo, s.blocos[0] ? Math.min(alturaBloco(s.blocos[0], r), 4.2) : 0.5)
    for (const b of s.blocos) f.bloco(b)
  }

  // "página X / Y" nos slides internos (conta capa e contracapa)
  const total = f.internos.length + (d.capa ? 2 : 0)
  f.internos.forEach((s, i) => {
    s.addText(`${i + 1 + (d.capa ? 1 : 0)} / ${total}`, txt({ x: PAG.w - MX - 0.8, y: 11.06, w: 0.8, h: 0.16, fontSize: 6.5, color: COR.grafite, align: 'right' }))
  })

  if (d.capa) contracapa(pres, d, r)
  return pres
}

export async function gerarPptx(d: DocumentoProposta, r: Recursos): Promise<Blob> {
  return (await montarPptx(d, r).write({ outputType: 'blob' })) as Blob
}

export async function gerarPptxBuffer(d: DocumentoProposta, r: Recursos): Promise<Uint8Array> {
  return new Uint8Array((await montarPptx(d, r).write({ outputType: 'nodebuffer' })) as Buffer)
}
