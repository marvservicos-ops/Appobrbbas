// Word (.docx) editável da proposta, com a biblioteca `docx`.
// Capa e contracapa em seções próprias (fundo marinho em sangria total via
// imagem flutuante atrás do texto); páginas internas com cabeçalho MARV,
// rodapé fiscal e "página X / Y". Fonte Arial (universal).

import {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, TableLayoutType,
  BorderStyle, ShadingType, AlignmentType, Header, Footer, PageNumber, SectionType, VerticalAlign,
  LineRuleType, type IParagraphOptions, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, TextWrappingType, HeightRule,
  type ISectionOptions, type IBorderOptions, type ParagraphChild,
} from 'docx'
import { MARCA, COR } from './marca'
import type { DocumentoProposta, Bloco, LinhaCampo, ItemLista } from './documento'
import { type Recursos, type Imagem, encaixar } from './recursos'

const FONTE = 'Arial'
const A4 = { w: 11906, h: 16838 }   // dxa (twips)
const MARGEM = 1134                 // 2 cm
const LARG = A4.w - MARGEM * 2      // 9638 dxa de área útil
const PX_POR_DXA = 96 / 1440        // imagens do docx são em pixels (96 dpi)

type Run = { texto: string; cor?: string; tam?: number; negrito?: boolean; espaco?: number; maiusc?: boolean }

const run = (r: Run) => new TextRun({
  text: r.maiusc ? r.texto.toUpperCase() : r.texto,
  font: FONTE,
  color: r.cor ?? COR.tinta,
  size: Math.round((r.tam ?? 10) * 2),
  bold: r.negrito,
  characterSpacing: r.espaco,
})

// Texto com quebras de linha (\n) em runs separados
function runs(texto: string, base: Omit<Run, 'texto'> = {}): TextRun[] {
  return texto.split('\n').map((linha, i) => new TextRun({
    text: linha, font: FONTE, color: base.cor ?? COR.tinta, size: Math.round((base.tam ?? 10) * 2), bold: base.negrito, break: i > 0 ? 1 : undefined,
  }))
}

// Enquanto monta uma seção que cabe numa página, todo parágrafo (inclusive os das
// células de tabela) sai com "manter com o próximo": o Word leva a seção inteira
// para a página seguinte em vez de dividi-la.
let juntar = false
const P = (o: IParagraphOptions) => new Paragraph(juntar ? { ...o, keepNext: true, keepLines: true } : o)
// Fecha a corrente de "manter com o próximo" (parágrafo de 1 pt, invisível)
const fimDaSecao = () => new Paragraph({ children: [], spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } })

const par = (filhos: ParagraphChild[], o: { antes?: number; depois?: number; alinhar?: (typeof AlignmentType)[keyof typeof AlignmentType]; linha?: number } = {}) =>
  P({ children: filhos, spacing: { before: o.antes ?? 0, after: o.depois ?? 0, line: o.linha ?? 288 }, alignment: o.alinhar })

const SEM: IBorderOptions = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const LINHA = (cor: string = COR.concreto, tam = 4): IBorderOptions => ({ style: BorderStyle.SINGLE, size: tam, color: cor })
const bordas = (o: Partial<Record<'top' | 'bottom' | 'left' | 'right', IBorderOptions>> = {}) => ({
  top: o.top ?? SEM, bottom: o.bottom ?? SEM, left: o.left ?? SEM, right: o.right ?? SEM,
})

function celula(filhos: (Paragraph | Table)[], o: { w: number; fundo?: string; borda?: ReturnType<typeof bordas>; margem?: [number, number, number, number]; vAlign?: 'top' | 'center' | 'bottom' } ) {
  const [t, r, b, l] = o.margem ?? [90, 120, 90, 120]
  return new TableCell({
    children: filhos,
    width: { size: o.w, type: WidthType.DXA },
    shading: o.fundo ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fundo } : undefined,
    borders: o.borda ?? bordas(),
    margins: { top: t, right: r, bottom: b, left: l },
    verticalAlign: o.vAlign,
  })
}

function tabela(larguras: number[], linhas: TableRow[], o: { semBordas?: boolean } = {}) {
  return new Table({
    width: { size: larguras.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: larguras,
    layout: TableLayoutType.FIXED,
    borders: o.semBordas !== false ? { top: SEM, bottom: SEM, left: SEM, right: SEM, insideHorizontal: SEM, insideVertical: SEM } : undefined,
    rows: linhas,
  })
}

function imagem(img: Imagem, wPx: number, hPx: number) {
  return new ImageRun({ type: img.formato, data: img.dados, transformation: { width: Math.round(wPx), height: Math.round(hPx) } })
}

// Fundo marinho da página inteira, atrás do texto. Fica ancorado no cabeçalho
// da seção para não cobrir o rodapé fiscal.
function fundoPagina(fundo: Imagem) {
  return new ImageRun({
    type: 'png',
    data: fundo.dados,
    transformation: { width: 794, height: 1123 },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
      behindDocument: true,
      allowOverlap: true,
      wrap: { type: TextWrappingType.NONE },
    },
  })
}

// Traço curto azul-sinal (acento sobre fundo escuro)
function traco(cor: string = COR.sinal, antes = 240, depois = 240): (Paragraph | Table)[] {
  const barra = tabela([880], [new TableRow({
    height: { value: 40, rule: HeightRule.EXACT },
    children: [celula([P({ children: [], spacing: { before: 0, after: 0, line: 40 } })], { w: 880, fundo: cor, margem: [0, 0, 0, 0] })],
  })])
  return [par([], { antes, depois: 0, linha: 40 }), barra, par([], { antes: 0, depois, linha: 40 })]
}

function rodapeFiscal(cor: string, alinhar: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT) {
  return [
    par([run({ texto: MARCA.rodape1, cor, tam: 6.5 })], { alinhar, linha: 252 }),
    par([run({ texto: MARCA.rodape2, cor, tam: 6.5 })], { alinhar, linha: 252 }),
  ]
}

const propsPagina = (margens: { top: number; bottom: number; left?: number; right?: number }) => ({
  page: {
    size: { width: A4.w, height: A4.h },
    margin: { top: margens.top, bottom: margens.bottom, left: margens.left ?? MARGEM, right: margens.right ?? MARGEM, header: 567, footer: 454 },
  },
})

// ─── Capa e contracapa ─────────────────────────────────────────────────────

function secaoCapa(d: DocumentoProposta, r: Recursos): ISectionOptions {
  const logo = r.marca.principalNegativaJusta
  const logoW = 250, logoH = logoW * logo.h / logo.w
  const logoCliente = r.fotos.logoCliente

  const linhasCliente: Paragraph[] = [
    par([run({ texto: 'Preparada exclusivamente para', cor: COR.sinal, tam: 7, negrito: true, espaco: 28, maiusc: true })], { depois: 80 }),
    par([run({ texto: d.cliente.nome || 'Cliente', cor: COR.branco, tam: 16, negrito: true })], { depois: 80 }),
  ]
  if (d.cliente.contato) linhasCliente.push(par([run({ texto: `A/C: ${d.cliente.contato}${d.cliente.cargo ? ` · ${d.cliente.cargo}` : ''}`, cor: COR.concreto, tam: 9 })]))
  if (d.cliente.local) linhasCliente.push(par([run({ texto: `Unidade / Local: ${d.cliente.local}`, cor: COR.concreto, tam: 9 })]))
  if (d.referencia) linhasCliente.push(par([run({ texto: d.referencia, cor: COR.concreto, tam: 9 })]))
  linhasCliente.push(par([run({ texto: `Proposta Nº ${d.numero}  ·  ${d.localData.replace(/\.$/, '')}`, cor: COR.concreto, tam: 9 })], { antes: 80 }))

  const colLogo = logoCliente ? 1800 : 0
  const caixaCliente = tabela(colLogo ? [LARG - colLogo, colLogo] : [LARG], [new TableRow({
    children: [
      celula(linhasCliente, { w: LARG - colLogo, fundo: COR.marinhoCaixa, borda: bordas({ left: LINHA(COR.sinal, 24) }), margem: [300, 340, 300, 340] }),
      ...(logoCliente ? [celula([par([imagem(logoCliente, ...Object.values(encaixar(logoCliente, 96, 56)) as [number, number])], { alinhar: AlignmentType.CENTER })], { w: colLogo, fundo: COR.marinhoCaixa, margem: [200, 200, 200, 120], vAlign: VerticalAlign.CENTER })] : []),
    ],
  })])

  return {
    properties: { ...propsPagina({ top: 1300, bottom: 1100 }), titlePage: false },
    headers: { default: new Header({ children: [par([fundoPagina(r.marca.fundoMarinho)])] }) },
    footers: { default: new Footer({ children: rodapeFiscal(COR.concreto) }) },
    children: [
      par([imagem(logo, logoW, logoH)], { depois: 0 }),
      par([run({ texto: d.seloCapa, cor: COR.concreto, tam: 7.5, negrito: true, espaco: 30 })], { antes: 3200 }),
      ...traco(COR.sinal, 280, 300),
      par([run({ texto: d.kicker, cor: COR.sinal, tam: 10, negrito: true, espaco: 40, maiusc: true })], { depois: 160 }),
      par([run({ texto: d.titulo, cor: COR.branco, tam: 28, negrito: true })], { depois: 240, linha: 276 }),
      par([run({ texto: MARCA.tagline, cor: COR.concreto, tam: 11 })], { depois: 0 }),
      par([], { antes: 3400 }),
      caixaCliente,
      par([], {}),
    ],
  }
}

function secaoContracapa(d: DocumentoProposta, r: Recursos): ISectionOptions {
  const selo = r.marca.seloNegativa
  const cartao = new Table({
    width: { size: 6200, type: WidthType.DXA },
    columnWidths: [6200],
    layout: TableLayoutType.FIXED,
    alignment: AlignmentType.CENTER,
    borders: { top: SEM, bottom: SEM, left: SEM, right: SEM, insideHorizontal: SEM, insideVertical: SEM },
    rows: [new TableRow({
      children: [celula([
        par([run({ texto: 'Contato direto da engenharia', cor: COR.sinal, tam: 7, negrito: true, espaco: 28, maiusc: true })], { alinhar: AlignmentType.CENTER, depois: 120 }),
        ...d.contatos.map(c => par([run({ texto: c, cor: COR.branco, tam: 9 })], { alinhar: AlignmentType.CENTER, linha: 300 })),
      ], { w: 6200, fundo: COR.marinhoCaixa, borda: bordas({ top: LINHA(COR.sinal, 16) }), margem: [320, 300, 320, 300] })],
    })],
  })
  return {
    properties: { type: SectionType.NEXT_PAGE, ...propsPagina({ top: 1300, bottom: 1100 }) },
    headers: { default: new Header({ children: [par([fundoPagina(r.marca.fundoMarinho)])] }) },
    footers: { default: new Footer({ children: rodapeFiscal(COR.concreto, AlignmentType.CENTER) }) },
    children: [
      par([imagem(selo, 96, 96)], { antes: 3000, alinhar: AlignmentType.CENTER }),
      par([run({ texto: MARCA.nomeComercial, cor: COR.branco, tam: 16, negrito: true })], { antes: 360, alinhar: AlignmentType.CENTER }),
      par([run({ texto: MARCA.tagline, cor: COR.concreto, tam: 10.5 })], { antes: 80, alinhar: AlignmentType.CENTER }),
      par([run({ texto: '━━━━', cor: COR.sinal, tam: 10 })], { antes: 360, depois: 360, alinhar: AlignmentType.CENTER }),
      par([run({ texto: 'Obrigado pela confiança.', cor: COR.branco, tam: 24, negrito: true })], { alinhar: AlignmentType.CENTER, depois: 600 }),
      cartao,
      par([], {}),
    ],
  }
}

// ─── Páginas internas ──────────────────────────────────────────────────────

const rotulo = (texto: string, antes = 0, depois = 100) =>
  par([run({ texto, cor: COR.aco, tam: 7.5, negrito: true, espaco: 22, maiusc: true })], { antes, depois })

function campos(linhas: LinhaCampo[], largura = LARG) {
  const c1 = Math.round(largura * 0.32), c2 = largura - c1
  return tabela([c1, c2], linhas.map((l, i) => new TableRow({
    cantSplit: true,
    children: [
      celula([par([run({ texto: l.rotulo, cor: COR.marinho, tam: 7.5, negrito: true, espaco: 12, maiusc: true })])], { w: c1, borda: bordas({ bottom: LINHA(), top: i === 0 ? LINHA() : SEM }), margem: [110, 120, 110, 0] }),
      celula([par(runs(l.valor))], { w: c2, borda: bordas({ bottom: LINHA(), top: i === 0 ? LINHA() : SEM }), margem: [110, 0, 110, 120] }),
    ],
  })))
}

function lista(itens: ItemLista[], numerada?: string) {
  return itens.map((it, i) => P({
    children: [
      run({ texto: numerada ? `${numerada}.${i + 1}\t` : '▪\t', cor: COR.aco, tam: numerada ? 10 : 9, negrito: Boolean(numerada) }),
      ...(it.titulo ? [run({ texto: `${it.titulo}: `, cor: COR.marinho, negrito: true })] : []),
      ...runs(it.texto),
    ],
    indent: { left: 454, hanging: 454 },
    tabStops: [{ type: 'left' as any, position: 454 }],
    spacing: { before: 0, after: 100, line: 288 },
  }))
}

function tituloSecao(numero: string, titulo: string) {
  return P({
    children: [run({ texto: `${numero.padStart(2, '0')}   `, cor: COR.aco, tam: 13, negrito: true }), run({ texto: titulo, cor: COR.marinho, tam: 13, negrito: true })],
    spacing: { before: 440, after: 200 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: COR.concreto, space: 6 } },
    keepNext: true,
    keepLines: true,
  })
}

function bloco(b: Bloco, r: Recursos): (Paragraph | Table)[] {
  switch (b.tipo) {
    case 'paragrafo':
      return [par(runs(b.texto, b.destaque ? { cor: COR.grafite, tam: 9 } : {}), { depois: 160, alinhar: AlignmentType.JUSTIFIED })]
    case 'galeria': {
      const fotos = b.fotos.map(f => ({ ...f, img: r.fotos[f.chave] })).filter(f => f.img) as { chave: string; legenda: string; img: Imagem }[]
      if (!fotos.length) return []
      const legenda = (t: string) => t ? [par([run({ texto: t, cor: COR.grafite, tam: 7.5 })], { antes: 60 })] : []
      if (fotos.length === 1) {
        const t = encaixar(fotos[0].img, LARG * 0.62 * PX_POR_DXA, 330)
        return [P({ children: [imagem(fotos[0].img, t.w, t.h)], keepNext: Boolean(fotos[0].legenda), spacing: { before: 60, after: 0 } }), ...legenda(fotos[0].legenda), par([], { depois: 120 })]
      }
      const GAP = 240, cw = (LARG - GAP) / 2
      const linhas: TableRow[] = []
      for (let i = 0; i < fotos.length; i += 2) {
        const par2 = fotos.slice(i, i + 2)
        linhas.push(new TableRow({
          cantSplit: true,
          children: [0, 1].map(j => {
            const f = par2[j]
            const conteudo = f
              ? [par([imagem(f.img, ...Object.values(encaixar(f.img, cw * PX_POR_DXA - 4, 230)) as [number, number])], { alinhar: AlignmentType.CENTER }), ...legenda(f.legenda)]
              : [par([])]
            return celula(conteudo, { w: cw, margem: [0, j === 0 ? GAP / 2 : 0, 200, j === 1 ? GAP / 2 : 0] })
          }),
        }))
      }
      return [tabela([cw, cw], linhas), par([], { depois: 80 })]
    }
    case 'subtitulo':
      return [P({ children: [run({ texto: b.texto, cor: COR.marinho, tam: 10.5, negrito: true })], spacing: { before: 240, after: 120 }, keepNext: true })]
    case 'lista':
      return lista(b.itens, b.numerada)
    case 'campos':
      return [campos(b.linhas)]
    case 'foto-campos': {
      const foto = b.foto ? r.fotos[b.foto] : undefined
      if (!foto) return [campos(b.linhas)]
      const cFoto = 3800, cCampos = LARG - cFoto
      const tam = encaixar(foto, cFoto * PX_POR_DXA - 16, 280)
      return [tabela([cFoto, cCampos], [new TableRow({
        cantSplit: true,
        children: [
          celula([par([imagem(foto, tam.w, tam.h)]), par([run({ texto: b.legenda, cor: COR.grafite, tam: 7.5 })], { antes: 60 })], { w: cFoto, margem: [0, 240, 0, 0] }),
          celula(b.linhas.length ? [campos(b.linhas, cCampos - 120)] : [par([])], { w: cCampos, margem: [0, 0, 0, 120] }),
        ],
      })]), par([], { depois: 120 })]
    }
    case 'autoridade': {
      const c1 = 2600, c2 = LARG - c1
      return [tabela([c1, c2], b.linhas.map((l, i) => new TableRow({
        cantSplit: true,
        children: [
          celula([par([run({ texto: l.rotulo, cor: COR.marinho, tam: 14, negrito: true })])], { w: c1, borda: bordas({ bottom: LINHA(), top: i === 0 ? LINHA() : SEM }), margem: [160, 120, 160, 0] }),
          celula([
            par([run({ texto: l.titulo, cor: COR.aco, tam: 9.5, negrito: true })]),
            par([run({ texto: l.texto, cor: COR.grafite, tam: 9.5 })]),
          ], { w: c2, borda: bordas({ bottom: LINHA(), top: i === 0 ? LINHA() : SEM }), margem: [160, 0, 160, 120] }),
        ],
      }))), par([], { depois: 120 })]
    }
    case 'faixa':
      return [tabela([LARG], [new TableRow({
        cantSplit: true,
        children: [celula([
          par([run({ texto: b.titulo, cor: COR.sinal, tam: 7, negrito: true, espaco: 28, maiusc: true })], { depois: 120 }),
          ...b.linhas.map(l => P({
            children: [run({ texto: '▪\t', cor: COR.sinal, tam: 9 }), run({ texto: l, cor: COR.branco, tam: 9.5 })],
            indent: { left: 340, hanging: 340 }, tabStops: [{ type: 'left' as any, position: 340 }], spacing: { after: 40 },
          })),
        ], { w: LARG, fundo: COR.marinho, margem: [260, 340, 260, 340] })],
      })]), par([], { depois: 120 })]
    case 'parque': {
      const w = [3855, 964, 2892, 1927]
      const cab = ['Classe / equipamento', 'Qtd.', 'Capacidade / detalhe', 'Periodicidade']
      return [tabela(w, [
        new TableRow({ tableHeader: true, cantSplit: true, children: cab.map((t, i) => celula([par([run({ texto: t, cor: COR.branco, tam: 7.5, negrito: true, espaco: 14, maiusc: true })], { alinhar: i === 1 ? AlignmentType.CENTER : AlignmentType.LEFT })], { w: w[i], fundo: COR.marinho })) }),
        ...b.itens.map(it => new TableRow({
          cantSplit: true,
          children: [it.classe, it.quantidade || '—', it.detalhe || '—', it.periodicidade || '—'].map((v, i) =>
            celula([par([run({ texto: v, cor: i === 2 ? COR.grafite : COR.tinta, tam: 9.5 })], { alinhar: i === 1 ? AlignmentType.CENTER : AlignmentType.LEFT })], { w: w[i], borda: bordas({ bottom: LINHA() }) })),
        })),
      ]), par([], { depois: 120 })]
    }
    case 'precos': {
      const w = [771, 4241, 771, 867, 1446, 1542]
      const al = [AlignmentType.LEFT, AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.RIGHT, AlignmentType.RIGHT]
      const cab = ['Item', 'Descrição do fornecimento / serviço', 'Un.', 'Qtd.', 'Unitário', b.colunaValor]
      return [
        tabela(w, [
          new TableRow({ tableHeader: true, cantSplit: true, children: cab.map((t, i) => celula([par([run({ texto: t, cor: COR.branco, tam: 7.5, negrito: true, espaco: 14, maiusc: true })], { alinhar: al[i] })], { w: w[i], fundo: COR.marinho })) }),
          ...b.linhas.map(l => l.tipo === 'grupo'
            ? new TableRow({
                cantSplit: true,
                children: [new TableCell({
                  columnSpan: 6,
                  children: [P({ children: [run({ texto: l.descricao, cor: COR.aco, tam: 8, negrito: true, espaco: 14, maiusc: true })], keepNext: true })],
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: COR.offWhite },
                  borders: bordas({ bottom: LINHA() }),
                  margins: { top: 80, bottom: 80, left: 120, right: 120 },
                })],
              })
            : l.tipo === 'subtotal'
              ? new TableRow({
                  cantSplit: true,
                  children: [
                    new TableCell({
                      columnSpan: 5,
                      children: [par([run({ texto: l.descricao, cor: COR.marinho, tam: 8.5, negrito: true })], { alinhar: AlignmentType.RIGHT })],
                      borders: bordas({ bottom: LINHA(COR.grafite) }),
                      margins: { top: 90, bottom: 90, left: 120, right: 120 },
                    }),
                    celula([par([run({ texto: l.subtotal, cor: COR.marinho, tam: 9.5, negrito: true })], { alinhar: AlignmentType.RIGHT })], { w: w[5], borda: bordas({ bottom: LINHA(COR.grafite) }) }),
                  ],
                })
              : new TableRow({
                  cantSplit: true,
                  children: [l.item, l.descricao, l.unidade, l.quantidade, l.unitario, l.subtotal].map((v, i) =>
                    celula([par([run({ texto: v, tam: 9.5, negrito: i === 5 })], { alinhar: al[i] })], { w: w[i], borda: bordas({ bottom: LINHA() }) })),
                })),
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                columnSpan: 5,
                children: [par([run({ texto: b.rotuloTotal, cor: COR.branco, tam: 8.5, negrito: true, espaco: 14, maiusc: true })])],
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: COR.marinho },
                borders: bordas({ top: LINHA(COR.sinal, 16) }),
                margins: { top: 140, bottom: 140, left: 120, right: 120 },
                verticalAlign: VerticalAlign.CENTER,
              }),
              celula([par([run({ texto: b.total, cor: COR.branco, tam: 11, negrito: true })], { alinhar: AlignmentType.RIGHT })], { w: w[5], fundo: COR.marinho, borda: bordas({ top: LINHA(COR.sinal, 16) }), margem: [140, 120, 140, 60], vAlign: VerticalAlign.CENTER }),
            ],
          }),
        ]),
        ...(b.extenso ? [par([run({ texto: b.extenso, tam: 8.5 })], { antes: 80 })] : []),
        ...(b.nota ? [par([run({ texto: b.nota, cor: COR.grafite, tam: 8 })], { antes: b.extenso ? 40 : 80 })] : []),
      ]
    }
    case 'aceite': {
      const metade = LARG / 2
      const coluna = (titulo: string, extra: string, linhas: string[], ladoEsq: boolean) => celula([
        par([run({ texto: titulo, cor: COR.marinho, negrito: true })]),
        par([run({ texto: extra || ' ', cor: COR.grafite, tam: 9 })], { antes: 60 }),
        P({ children: [], spacing: { before: 760, after: 100 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: COR.tinta, space: 1 } } }),
        ...linhas.map((l, j) => par([run({ texto: l, tam: j === 0 ? 10 : 9, negrito: j === 0, cor: j === 0 ? COR.tinta : COR.grafite })])),
      ], { w: metade, margem: [0, ladoEsq ? 360 : 0, 0, ladoEsq ? 0 : 360] })
      return [
        P({ children: runs(b.texto), spacing: { after: 360, line: 288 }, alignment: AlignmentType.JUSTIFIED, keepNext: true }),
        tabela([metade, metade], [new TableRow({ cantSplit: true, children: [coluna('Atenciosamente,', '', b.marv, true), coluna('De acordo:', b.dataLinha, b.cliente, false)] })]),
      ]
    }
  }
}

function secaoInterior(d: DocumentoProposta, r: Recursos, novaPagina: boolean, cabem?: Set<string>): ISectionOptions {
  const logo = r.marca.principalPositivaJusta
  const logoH = 26, logoW = logoH * logo.w / logo.h
  const metade = LARG / 2
  const logoCliente = r.fotos.logoCliente

  const cabecalho = tabela([metade, metade], [new TableRow({
    children: [
      celula([par([imagem(logo, logoW, logoH)])], { w: metade, borda: bordas({ bottom: LINHA() }), margem: [0, 0, 140, 0], vAlign: VerticalAlign.BOTTOM }),
      celula([par([run({ texto: `Proposta Nº ${d.numero}`, cor: COR.grafite, tam: 7.5 })], { alinhar: AlignmentType.RIGHT })], { w: metade, borda: bordas({ bottom: LINHA() }), margem: [0, 0, 140, 0], vAlign: VerticalAlign.BOTTOM }),
    ],
  })])

  const rodape = tabela([LARG - 1100, 1100], [new TableRow({
    children: [
      celula(rodapeFiscal(COR.grafite), { w: LARG - 1100, borda: bordas({ top: LINHA() }), margem: [100, 0, 0, 0] }),
      celula([P({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ children: [PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES], font: FONTE, size: 13, color: COR.grafite })],
      })], { w: 1100, borda: bordas({ top: LINHA() }), margem: [100, 0, 0, 0], vAlign: VerticalAlign.BOTTOM }),
    ],
  })])

  const destinatario = d.destinatario.length ? d.destinatario : ['—']
  const identificacao = tabela([metade, metade], [new TableRow({
    cantSplit: true,
    children: [
      celula([
        rotulo('Destinatário', 0, 60),
        ...destinatario.map((l, i) => par([run({ texto: l, tam: 9.5, negrito: i === 0, cor: i === 0 ? COR.tinta : COR.grafite })])),
      ], { w: metade, borda: bordas({ top: LINHA() }), margem: [100, 280, 0, 0] }),
      celula([
        rotulo('Elaboração técnica MARV', 0, 60),
        ...d.elaboracao.flatMap(e => [par([run({ texto: e.nome, tam: 9.5, negrito: true })]), par([run({ texto: e.detalhe, tam: 8.5, cor: COR.grafite })], { depois: 80 })]),
      ], { w: metade, borda: bordas({ top: LINHA() }), margem: [100, 0, 0, 280] }),
    ],
  })])

  const topo: (Paragraph | Table)[] = logoCliente
    ? [tabela([LARG - 2200, 2200], [new TableRow({ children: [
        celula([
          par([run({ texto: d.localData, cor: COR.grafite, tam: 9 })], { depois: 200 }),
          rotulo(`${d.kicker} · Nº ${d.numero}`, 0, 60),
          par([run({ texto: d.titulo, cor: COR.marinho, tam: 16, negrito: true })], { linha: 276 }),
          ...(d.referencia ? [par([run({ texto: d.referencia, cor: COR.grafite, tam: 9 })], { antes: 60 })] : []),
        ], { w: LARG - 2200, margem: [0, 0, 0, 0] }),
        celula([par([imagem(logoCliente, ...Object.values(encaixar(logoCliente, 140, 64)) as [number, number])], { alinhar: AlignmentType.RIGHT })], { w: 2200, margem: [0, 0, 0, 0] }),
      ] })])]
    : [
        par([run({ texto: d.localData, cor: COR.grafite, tam: 9 })], { depois: 200 }),
        rotulo(`${d.kicker} · Nº ${d.numero}`, 0, 60),
        par([run({ texto: d.titulo, cor: COR.marinho, tam: 16, negrito: true })], { linha: 276 }),
          ...(d.referencia ? [par([run({ texto: d.referencia, cor: COR.grafite, tam: 9 })], { antes: 60 })] : []),
      ]

  const filhos: (Paragraph | Table)[] = [
    ...topo,
    par([], { depois: 280 }),
    identificacao,
    par([run({ texto: 'Prezados Senhores,' })], { antes: 360, depois: 120 }),
    ...(d.abertura ? [par(runs(d.abertura), { depois: 160, alinhar: AlignmentType.JUSTIFIED })] : []),
  ]
  if (d.localidade) {
    filhos.push(rotulo('Localidade · Local de prestação dos serviços', 200, 120))
    filhos.push(...bloco(d.localidade, r))
  }
  for (const s of d.secoes) {
    juntar = Boolean(cabem?.has(s.numero))
    try {
      filhos.push(tituloSecao(s.numero, s.titulo))
      for (const b of s.blocos) filhos.push(...bloco(b, r))
    } finally { juntar = false }
    if (cabem?.has(s.numero)) filhos.push(fimDaSecao())
  }

  return {
    properties: { ...(novaPagina ? { type: SectionType.NEXT_PAGE } : {}), ...propsPagina({ top: 1500, bottom: 1300 }) },
    headers: { default: new Header({ children: [cabecalho] }) },
    footers: { default: new Footer({ children: [rodape] }) },
    children: filhos,
  }
}

export function montarDocx(d: DocumentoProposta, r: Recursos, cabem?: Set<string>) {
  const secoes: ISectionOptions[] = []
  if (d.capa) secoes.push(secaoCapa(d, r))
  secoes.push(secaoInterior(d, r, d.capa, cabem))
  if (d.capa) secoes.push(secaoContracapa(d, r))
  return new Document({
    creator: MARCA.razaoSocial,
    title: `Proposta ${d.numero}`,
    subject: d.titulo,
    description: 'Gerado pelo marv-gestão',
    styles: {
      default: {
        document: { run: { font: FONTE, size: 20, color: COR.tinta }, paragraph: { spacing: { line: 288 } } },
      },
    },
    sections: secoes,
  })
}

export const gerarDocx = (d: DocumentoProposta, r: Recursos, cabem?: Set<string>): Promise<Blob> => Packer.toBlob(montarDocx(d, r, cabem))
export const gerarDocxBuffer = async (d: DocumentoProposta, r: Recursos, cabem?: Set<string>): Promise<Uint8Array> => new Uint8Array(await Packer.toBuffer(montarDocx(d, r, cabem)))
