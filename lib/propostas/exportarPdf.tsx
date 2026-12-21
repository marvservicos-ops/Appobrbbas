// PDF A4 da proposta com @react-pdf/renderer (Archivo, capa/contracapa
// marinho em sangria total, cabeçalho e rodapé fiscal nas páginas internas).

import React from 'react'
import { Document, Page, View, Text, Image, Svg, Path, Rect, G, Font, pdf, StyleSheet } from '@react-pdf/renderer'
import { MARCA, COR, hex, SELO, PROTECAO_PRINCIPAL } from './marca'
import type { DocumentoProposta, Bloco, LinhaCampo, ItemLista } from './documento'
import { type Recursos, type Imagem, dataUri, encaixar } from './recursos'

const C = Object.fromEntries(Object.entries(COR).map(([k, v]) => [k, hex(v)])) as Record<keyof typeof COR, string>
const MX = 56 // margem lateral (pt) ≈ 20 mm
const LARG = 595.28 - MX * 2

let fontesRegistradas = ''
function registrarFontes(fontes: Recursos['fontes']) {
  const chave = fontes.map(f => f.src).join('|')
  if (fontesRegistradas === chave) return
  Font.register({ family: 'Archivo', fonts: fontes.map(f => ({ src: f.src, fontWeight: f.peso })) })
  Font.registerHyphenationCallback(palavra => [palavra])
  fontesRegistradas = chave
}

const s = StyleSheet.create({
  pagina: { fontFamily: 'Archivo', fontSize: 10, color: C.tinta, lineHeight: 1.45, paddingTop: 86, paddingBottom: 74, paddingHorizontal: MX },
  capa: { fontFamily: 'Archivo', backgroundColor: C.marinho, color: C.branco, padding: 0 },
  rotulo: { fontSize: 7.5, fontWeight: 600, letterSpacing: 1.1, textTransform: 'uppercase', color: C.aco },
  secaoTitulo: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 22, marginBottom: 10, paddingBottom: 6, borderBottomWidth: 0.75, borderBottomColor: C.concreto },
  secaoNum: { fontSize: 13, fontWeight: 700, color: C.aco, width: 26 },
  secaoTxt: { fontSize: 13, fontWeight: 700, color: C.marinho },
  par: { marginBottom: 8, textAlign: 'justify' },
  sub: { fontSize: 10.5, fontWeight: 700, color: C.marinho, marginTop: 12, marginBottom: 6 },
  itemLista: { flexDirection: 'row', marginBottom: 5 },
  marcador: { width: 4, height: 4, backgroundColor: C.aco, marginTop: 5, marginRight: 9 },
  numLista: { width: 26, fontWeight: 600, color: C.aco },
  linhaCampo: { flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: C.concreto },
  campoRotulo: { width: '32%', fontSize: 8, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: C.marinho, paddingRight: 10, paddingTop: 1.5 },
  campoValor: { width: '68%' },
  th: { fontSize: 7.5, fontWeight: 600, letterSpacing: 0.8, textTransform: 'uppercase', color: C.branco },
  linhaTabela: { flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 8, borderBottomWidth: 0.5, borderBottomColor: C.concreto },
  rodape: { position: 'absolute', left: MX, right: MX, top: 841.89 - 62, borderTopWidth: 0.5, borderTopColor: C.concreto, paddingTop: 7, flexDirection: 'row', justifyContent: 'space-between' },
  rodapeTxt: { fontSize: 6.5, color: C.grafite, lineHeight: 1.5 },
})

function Selo({ tamanho, fundo, frente }: { tamanho: number; fundo: string; frente: string }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox={SELO.viewBox}>
      <Rect x={0} y={0} width={64} height={64} rx={SELO.rx} fill={fundo} />
      <G transform={SELO.transformM} fill={frente}>
        {SELO.pathsM.map(d => <Path key={d} d={d} fill={frente} />)}
      </G>
    </Svg>
  )
}

// Assinatura principal alinhada à margem (o PNG tem área de proteção embutida)
function Assinatura({ img, altura, x, y }: { img: Imagem; altura: number; x: number; y: number }) {
  const w = altura * img.w / img.h
  return <Image src={dataUri(img)} style={{ position: 'absolute', left: x - w * PROTECAO_PRINCIPAL.x, top: y - altura * PROTECAO_PRINCIPAL.y, width: w, height: altura }} />
}

// Logo de cliente encaixado numa caixa fixa, sem crescer nem espremer o texto ao lado
function LogoCaixa({ img, maxW, maxH }: { img: Imagem; maxW: number; maxH: number }) {
  const t = encaixar(img, maxW, maxH)
  return (
    <View style={{ width: t.w, height: t.h, flexShrink: 0, flexGrow: 0 }}>
      <Image src={dataUri(img)} style={{ width: t.w, height: t.h }} />
    </View>
  )
}

function RodapeFiscal({ cor }: { cor: string }) {
  return (
    <View>
      <Text style={[s.rodapeTxt, { color: cor }]}>{MARCA.rodape1}</Text>
      <Text style={[s.rodapeTxt, { color: cor }]}>{MARCA.rodape2}</Text>
    </View>
  )
}

function Capa({ d, r }: { d: DocumentoProposta; r: Recursos }) {
  const logoCliente = r.fotos.logoCliente
  return (
    <Page size="A4" style={s.capa}>
      <Assinatura img={r.marca.principalNegativa} altura={92} x={MX} y={64} />
      <View style={{ position: 'absolute', left: MX, right: MX, top: 250 }}>
        <Text style={{ fontSize: 7.5, fontWeight: 600, letterSpacing: 1.6, color: C.concreto }}>{d.seloCapa}</Text>
        <View style={{ width: 44, height: 2, backgroundColor: C.sinal, marginTop: 16, marginBottom: 18 }} />
        <Text style={{ fontSize: 10, fontWeight: 600, letterSpacing: 2, textTransform: 'uppercase', color: C.sinal, marginBottom: 10 }}>{d.kicker}</Text>
        <Text style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.15, color: C.branco }}>{d.titulo}</Text>
        <Text style={{ fontSize: 11, color: C.concreto, marginTop: 14 }}>{MARCA.tagline}</Text>
      </View>
      <View style={{ position: 'absolute', left: MX, right: MX, bottom: 120, backgroundColor: C.marinhoCaixa, borderLeftWidth: 3, borderLeftColor: C.sinal, paddingVertical: 18, paddingHorizontal: 20, flexDirection: 'row' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 7, fontWeight: 600, letterSpacing: 1.4, color: C.sinal, marginBottom: 6 }}>PREPARADA EXCLUSIVAMENTE PARA</Text>
          <Text style={{ fontSize: 16, fontWeight: 700, color: C.branco, marginBottom: 6 }}>{d.cliente.nome || 'Cliente'}</Text>
          {d.cliente.contato ? <Text style={{ fontSize: 9, color: C.concreto }}>A/C: {d.cliente.contato}{d.cliente.cargo ? ` · ${d.cliente.cargo}` : ''}</Text> : null}
          {d.cliente.local ? <Text style={{ fontSize: 9, color: C.concreto }}>Unidade / Local: {d.cliente.local}</Text> : null}
          {d.referencia ? <Text style={{ fontSize: 9, color: C.concreto }}>{d.referencia}</Text> : null}
          <Text style={{ fontSize: 9, color: C.concreto, marginTop: 6 }}>Proposta Nº {d.numero}  ·  {d.localData.replace(/\.$/, '')}</Text>
        </View>
        {logoCliente ? (
          <View style={{ width: 92, height: 56, backgroundColor: C.branco, borderRadius: 3, padding: 6, marginLeft: 16, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
            <LogoCaixa img={logoCliente} maxW={80} maxH={44} />
          </View>
        ) : null}
      </View>
      <View style={{ position: 'absolute', left: MX, right: MX, bottom: 36 }}>
        <RodapeFiscal cor={C.concreto} />
      </View>
    </Page>
  )
}

function Contracapa({ d }: { d: DocumentoProposta }) {
  return (
    <Page size="A4" style={s.capa}>
      <View style={{ position: 'absolute', left: MX, right: MX, top: 200, alignItems: 'center' }}>
        <Selo tamanho={72} fundo={C.branco} frente={C.marinho} />
        <Text style={{ fontSize: 16, fontWeight: 700, color: C.branco, marginTop: 22, letterSpacing: 0.4 }}>{MARCA.nomeComercial}</Text>
        <Text style={{ fontSize: 10.5, color: C.concreto, marginTop: 6 }}>{MARCA.tagline}</Text>
        <View style={{ width: 44, height: 2, backgroundColor: C.sinal, marginTop: 26, marginBottom: 26 }} />
        <Text style={{ fontSize: 24, fontWeight: 700, color: C.branco }}>Obrigado pela confiança.</Text>
        <View style={{ marginTop: 36, width: 340, backgroundColor: C.marinhoCaixa, borderTopWidth: 2, borderTopColor: C.sinal, paddingVertical: 18, paddingHorizontal: 22, alignItems: 'center' }}>
          <Text style={{ fontSize: 7, fontWeight: 600, letterSpacing: 1.4, color: C.sinal, marginBottom: 8 }}>CONTATO DIRETO DA ENGENHARIA</Text>
          {d.contatos.map(c => <Text key={c} style={{ fontSize: 9, color: C.branco, lineHeight: 1.6, textAlign: 'center' }}>{c}</Text>)}
        </View>
      </View>
      <View style={{ position: 'absolute', left: MX, right: MX, bottom: 36, alignItems: 'center' }}>
        <Text style={[s.rodapeTxt, { color: C.concreto, textAlign: 'center' }]}>{MARCA.rodape1}</Text>
        <Text style={[s.rodapeTxt, { color: C.concreto, textAlign: 'center' }]}>{MARCA.rodape2}</Text>
      </View>
    </Page>
  )
}

function Campos({ linhas }: { linhas: LinhaCampo[] }) {
  return (
    <View style={{ borderTopWidth: 0.5, borderTopColor: C.concreto }}>
      {linhas.map((l, i) => (
        <View key={i} style={s.linhaCampo} wrap={false}>
          <Text style={s.campoRotulo}>{l.rotulo}</Text>
          <Text style={s.campoValor}>{l.valor}</Text>
        </View>
      ))}
    </View>
  )
}

function Lista({ itens, numerada, inicio = 0 }: { itens: ItemLista[]; numerada?: string; inicio?: number }) {
  return (
    <View>
      {itens.map((it, i) => (
        <View key={i} style={s.itemLista} wrap={false}>
          {numerada ? <Text style={s.numLista}>{numerada}.{inicio + i + 1}</Text> : <View style={s.marcador} />}
          <Text style={{ flex: 1 }}>
            {it.titulo ? <Text style={{ fontWeight: 600, color: C.marinho }}>{it.titulo}: </Text> : null}
            {it.texto}
          </Text>
        </View>
      ))}
    </View>
  )
}

// Galeria em linhas de 2 fotos (1 foto sozinha sai maior). Cada linha é
// indivisível; o título da seção acompanha a primeira linha.
function linhasGaleria(b: Extract<Bloco, { tipo: 'galeria' }>, r: Recursos): React.ReactElement[] {
  const fotos = b.fotos.map(f => ({ ...f, img: r.fotos[f.chave] })).filter(f => f.img) as { chave: string; legenda: string; img: Imagem }[]
  if (fotos.length === 1) {
    const f = fotos[0]
    const t = encaixar(f.img, LARG * 0.62, 250)
    return [(
      <View key="g0" style={{ marginBottom: 10 }} wrap={false}>
        <Image src={dataUri(f.img)} style={{ width: t.w, height: t.h }} />
        {f.legenda ? <Text style={{ fontSize: 7.5, color: C.grafite, marginTop: 4 }}>{f.legenda}</Text> : null}
      </View>
    )]
  }
  const GAP = 14
  const cw = (LARG - GAP) / 2
  const linhas: React.ReactElement[] = []
  for (let i = 0; i < fotos.length; i += 2) {
    const par = fotos.slice(i, i + 2)
    const tams = par.map(f => encaixar(f.img, cw, 175))
    const h = Math.max(...tams.map(t => t.h))
    linhas.push(
      <View key={`g${i}`} style={{ flexDirection: 'row', marginBottom: 10 }} wrap={false}>
        {par.map((f, j) => (
          <View key={f.chave} style={{ width: cw, marginLeft: j ? GAP : 0 }}>
            <View style={{ width: cw, height: h, backgroundColor: C.offWhite, alignItems: 'center', justifyContent: 'center' }}>
              <Image src={dataUri(f.img)} style={{ width: tams[j].w, height: tams[j].h }} />
            </View>
            {f.legenda ? <Text style={{ fontSize: 7.5, color: C.grafite, marginTop: 4 }}>{f.legenda}</Text> : null}
          </View>
        ))}
      </View>
    )
  }
  return linhas
}

function BlocoPdf({ b, r }: { b: Bloco; r: Recursos }) {
  switch (b.tipo) {
    case 'paragrafo':
      return <Text style={[s.par, b.destaque ? { color: C.grafite, fontSize: 9 } : {}]}>{b.texto}</Text>
    case 'galeria':
      return <View>{linhasGaleria(b, r)}</View>
    case 'subtitulo':
      return <Text style={s.sub} minPresenceAhead={40}>{b.texto}</Text>
    case 'lista':
      return <Lista itens={b.itens} numerada={b.numerada} />
    case 'campos':
      return <Campos linhas={b.linhas} />
    case 'foto-campos': {
      const foto = b.foto ? r.fotos[b.foto] : undefined
      return (
        <View style={{ flexDirection: 'row', marginBottom: 6 }} wrap={false}>
          {foto ? (
            <View style={{ width: 190, marginRight: 18 }}>
              <Image src={dataUri(foto)} style={{ width: 190, height: Math.min(190 * foto.h / foto.w, 210), objectFit: 'cover' }} />
              <Text style={{ fontSize: 7.5, color: C.grafite, marginTop: 4 }}>{b.legenda}</Text>
            </View>
          ) : null}
          <View style={{ flex: 1 }}><Campos linhas={b.linhas} /></View>
        </View>
      )
    }
    case 'autoridade':
      return (
        <View style={{ marginVertical: 8, borderTopWidth: 0.5, borderTopColor: C.concreto }}>
          {b.linhas.map(l => (
            <View key={l.rotulo} style={{ flexDirection: 'row', paddingVertical: 9, borderBottomWidth: 0.5, borderBottomColor: C.concreto }} wrap={false}>
              <Text style={{ width: 130, fontSize: 14, fontWeight: 700, color: C.marinho }}>{l.rotulo}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: 600, color: C.aco, fontSize: 9.5 }}>{l.titulo}</Text>
                <Text style={{ color: C.grafite, fontSize: 9.5 }}>{l.texto}</Text>
              </View>
            </View>
          ))}
        </View>
      )
    case 'faixa':
      return (
        <View style={{ backgroundColor: C.marinho, paddingVertical: 14, paddingHorizontal: 18, marginVertical: 10 }} wrap={false}>
          <Text style={{ fontSize: 7, fontWeight: 600, letterSpacing: 1.4, textTransform: 'uppercase', color: C.sinal, marginBottom: 7 }}>{b.titulo}</Text>
          {b.linhas.map(l => (
            <View key={l} style={{ flexDirection: 'row', marginBottom: 2 }}>
              <View style={{ width: 4, height: 4, backgroundColor: C.sinal, marginTop: 5, marginRight: 9 }} />
              <Text style={{ color: C.branco, fontSize: 9.5 }}>{l}</Text>
            </View>
          ))}
        </View>
      )
    case 'parque': {
      const w = ['40%', '10%', '30%', '20%']
      return (
        <View style={{ marginTop: 6 }}>
          <View fixed style={{ flexDirection: 'row', backgroundColor: C.marinho, paddingVertical: 6, paddingHorizontal: 8 }} wrap={false} minPresenceAhead={44}>
            {['Classe / equipamento', 'Qtd.', 'Capacidade / detalhe', 'Periodicidade'].map((t, i) => <Text key={t} style={[s.th, { width: w[i], textAlign: i === 1 ? 'center' : 'left' }]}>{t}</Text>)}
          </View>
          {b.itens.map((it, i) => (
            <View key={i} style={s.linhaTabela} wrap={false}>
              <Text style={{ width: w[0], fontWeight: 500 }}>{it.classe}</Text>
              <Text style={{ width: w[1], textAlign: 'center' }}>{it.quantidade || '—'}</Text>
              <Text style={{ width: w[2], color: C.grafite }}>{it.detalhe || '—'}</Text>
              <Text style={{ width: w[3] }}>{it.periodicidade || '—'}</Text>
            </View>
          ))}
        </View>
      )
    }
    case 'precos': {
      const w = ['8%', '44%', '8%', '9%', '15%', '16%']
      const al: ('left' | 'center' | 'right')[] = ['left', 'left', 'center', 'center', 'right', 'right']
      return (
        <View>
          <View fixed style={{ flexDirection: 'row', backgroundColor: C.marinho, paddingVertical: 6, paddingHorizontal: 8 }} wrap={false} minPresenceAhead={44}>
            {['Item', 'Descrição do fornecimento / serviço', 'Un.', 'Qtd.', 'Unitário', b.colunaValor].map((t, i) => <Text key={t} style={[s.th, { width: w[i], textAlign: al[i] }]}>{t}</Text>)}
          </View>
          {b.linhas.map((l, i) => {
            const linha = l.tipo === 'grupo' ? (
              <View key={i} style={[s.linhaTabela, { backgroundColor: C.offWhite, paddingVertical: 5 }]} wrap={false} minPresenceAhead={30}>
                <Text style={{ fontSize: 8, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase', color: C.aco }}>{l.descricao}</Text>
              </View>
            ) : l.tipo === 'subtotal' ? (
              <View key={i} style={[s.linhaTabela, { borderBottomColor: C.grafite }]} wrap={false}>
                <Text style={{ flex: 1, textAlign: 'right', paddingRight: 10, fontSize: 8.5, fontWeight: 600, color: C.marinho }}>{l.descricao}</Text>
                <Text style={{ width: w[5], textAlign: 'right', fontWeight: 700, color: C.marinho }}>{l.subtotal}</Text>
              </View>
            ) : (
              <View key={i} style={s.linhaTabela} wrap={false}>
                {[l.item, l.descricao, l.unidade, l.quantidade, l.unitario, l.subtotal].map((v, j) => (
                  <Text key={j} style={{ width: w[j], textAlign: al[j], paddingRight: j === 1 ? 8 : 0, fontWeight: j === 5 ? 600 : 400 }}>{v}</Text>
                ))}
              </View>
            )
            if (i < b.linhas.length - 1) return linha
            // a última linha nunca fica separada do total
            return (
              <View key={i} wrap={false}>
                {linha}
                <TotalPrecos b={b} />
              </View>
            )
          })}
          {b.linhas.length === 0 ? <TotalPrecos b={b} /> : null}
        </View>
      )
    }
    case 'aceite':
      return (
        <View>
          <Text style={s.par}>{b.texto}</Text>
          <View style={{ flexDirection: 'row', marginTop: 18 }}>
            {[{ titulo: 'Atenciosamente,', linhas: b.marv, extra: '' }, { titulo: 'De acordo:', linhas: b.cliente, extra: b.dataLinha }].map((c, i) => (
              <View key={i} style={{ width: '50%', paddingRight: i === 0 ? 18 : 0, paddingLeft: i === 1 ? 18 : 0 }}>
                <Text style={{ fontWeight: 600, color: C.marinho }}>{c.titulo}</Text>
                <Text style={{ fontSize: 9, color: C.grafite, marginTop: 4, minHeight: 12 }}>{c.extra}</Text>
                <View style={{ borderBottomWidth: 0.75, borderBottomColor: C.tinta, marginTop: 40, marginBottom: 6 }} />
                {c.linhas.map((l, j) => <Text key={j} style={{ fontSize: j === 0 ? 10 : 9, fontWeight: j === 0 ? 600 : 400, color: j === 0 ? C.tinta : C.grafite }}>{l}</Text>)}
              </View>
            ))}
          </View>
        </View>
      )
  }
}

function TotalPrecos({ b }: { b: Extract<Bloco, { tipo: 'precos' }> }) {
  return (
    <View>
      <View style={{ flexDirection: 'row', backgroundColor: C.marinho, borderTopWidth: 2, borderTopColor: C.sinal, paddingVertical: 9, paddingHorizontal: 8 }}>
        <Text style={{ flex: 1, fontSize: 8.5, fontWeight: 600, letterSpacing: 0.8, textTransform: 'uppercase', color: C.branco }}>{b.rotuloTotal}</Text>
        <Text style={{ fontSize: 12, fontWeight: 700, color: C.branco }}>{b.total}</Text>
      </View>
      {b.extenso ? <Text style={{ fontSize: 8.5, color: C.tinta, marginTop: 5 }}>{b.extenso}</Text> : null}
      {b.nota ? <Text style={{ fontSize: 8, color: C.grafite, marginTop: 5 }}>{b.nota}</Text> : null}
    </View>
  )
}

// Blocos que não quebram bem: o título da seção vai junto com eles para a
// página seguinte, em vez de ficar sozinho no pé da página.
function juntarComTitulo(b?: Bloco): boolean {
  if (!b) return false
  if (b.tipo === 'aceite' || b.tipo === 'foto-campos' || b.tipo === 'faixa' || b.tipo === 'autoridade') return true
  if (b.tipo === 'galeria') return false // tratado à parte (por linhas)
  if (b.tipo === 'paragrafo') return b.texto.length <= 700
  if (b.tipo === 'precos') return b.linhas.length <= 8
  if (b.tipo === 'parque') return b.itens.length <= 8
  if (b.tipo === 'campos') return b.linhas.length <= 4
  return false
}

function TituloSecao({ numero, titulo }: { numero: string; titulo: string }) {
  return (
    <View style={s.secaoTitulo} minPresenceAhead={90} wrap={false}>
      <Text style={s.secaoNum}>{numero.padStart(2, '0')}</Text>
      <Text style={s.secaoTxt}>{titulo}</Text>
    </View>
  )
}

type Secao = DocumentoProposta['secoes'][number]

function CorpoSecao({ sec, r }: { sec: Secao; r: Recursos }) {
  const b0 = sec.blocos[0]
  // Lista: o primeiro item vai junto com o título (título nunca fica sozinho no pé da página)
  if (b0?.tipo === 'lista' && b0.itens.length) {
    return (
      <View key={sec.numero}>
        <View wrap={false}>
          <TituloSecao numero={sec.numero} titulo={sec.titulo} />
          <Lista itens={b0.itens.slice(0, 1)} numerada={b0.numerada} />
        </View>
        {b0.itens.length > 1 ? <Lista itens={b0.itens.slice(1)} numerada={b0.numerada} inicio={1} /> : null}
        {sec.blocos.slice(1).map((b, i) => <BlocoPdf key={i} b={b} r={r} />)}
      </View>
    )
  }
  if (b0?.tipo === 'galeria') {
    const linhas = linhasGaleria(b0, r)
    return (
      <View key={sec.numero}>
        <View wrap={false}>
          <TituloSecao numero={sec.numero} titulo={sec.titulo} />
          {linhas[0]}
        </View>
        {linhas.slice(1)}
        {sec.blocos.slice(1).map((b, i) => <BlocoPdf key={i} b={b} r={r} />)}
      </View>
    )
  }
  return (
  <View key={sec.numero}>
    {juntarComTitulo(sec.blocos[0]) ? (
      <>
        <View wrap={false}>
          <TituloSecao numero={sec.numero} titulo={sec.titulo} />
          <BlocoPdf b={sec.blocos[0]} r={r} />
        </View>
        {sec.blocos.slice(1).map((b, i) => <BlocoPdf key={i} b={b} r={r} />)}
      </>
    ) : (
      <>
        <TituloSecao numero={sec.numero} titulo={sec.titulo} />
        {sec.blocos.map((b, i) => <BlocoPdf key={i} b={b} r={r} />)}
      </>
    )}
  </View>
  )
}

function Interior({ d, r, cabem }: { d: DocumentoProposta; r: Recursos; cabem?: Set<string> }) {
  const logoCliente = r.fotos.logoCliente
  return (
    <Page size="A4" style={s.pagina}>
      {/* Cabeçalho corrido */}
      <View fixed style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 62 }}>
        <Assinatura img={r.marca.principalPositiva} altura={46} x={MX} y={26} />
        <Text style={{ position: 'absolute', right: MX, top: 30, fontSize: 7.5, color: C.grafite, letterSpacing: 0.4 }}>Proposta Nº {d.numero}</Text>
        <View style={{ position: 'absolute', left: MX, right: MX, top: 56, borderBottomWidth: 0.5, borderBottomColor: C.concreto }} />
      </View>

      {/* Rodapé fiscal + paginação */}
      <View fixed style={s.rodape}>
        <RodapeFiscal cor={C.grafite} />
        <Text style={[s.rodapeTxt, { alignSelf: 'flex-end' }]} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </View>

      {/* Identificação */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingRight: 16 }}>
          <Text style={{ fontSize: 9, color: C.grafite, marginBottom: 10 }}>{d.localData}</Text>
          <Text style={s.rotulo}>{d.kicker} · Nº {d.numero}</Text>
          <Text style={{ fontSize: 17, fontWeight: 700, color: C.marinho, lineHeight: 1.25, marginTop: 4 }}>{d.titulo}</Text>
          {d.referencia ? <Text style={{ fontSize: 9, fontWeight: 500, color: C.grafite, marginTop: 4 }}>{d.referencia}</Text> : null}
        </View>
        {logoCliente ? <LogoCaixa img={logoCliente} maxW={110} maxH={48} /> : null}
      </View>

      <View style={{ flexDirection: 'row', marginTop: 18 }} wrap={false}>
        <View style={{ width: '50%', paddingRight: 14 }}>
          <Text style={[s.rotulo, { paddingBottom: 5, borderBottomWidth: 0.5, borderBottomColor: C.concreto, marginBottom: 6 }]}>Destinatário</Text>
          {d.destinatario.length ? d.destinatario.map((l, i) => <Text key={i} style={{ fontSize: 9.5, fontWeight: i === 0 ? 600 : 400, color: i === 0 ? C.tinta : C.grafite }}>{l}</Text>) : <Text style={{ fontSize: 9.5, color: C.grafite }}>—</Text>}
        </View>
        <View style={{ width: '50%', paddingLeft: 14 }}>
          <Text style={[s.rotulo, { paddingBottom: 5, borderBottomWidth: 0.5, borderBottomColor: C.concreto, marginBottom: 6 }]}>Elaboração técnica MARV</Text>
          {d.elaboracao.map((e, i) => (
            <View key={i} style={{ marginBottom: 4 }}>
              <Text style={{ fontSize: 9.5, fontWeight: 600 }}>{e.nome}</Text>
              <Text style={{ fontSize: 8.5, color: C.grafite }}>{e.detalhe}</Text>
            </View>
          ))}
        </View>
      </View>

      <Text style={{ marginTop: 18, marginBottom: 6 }}>Prezados Senhores,</Text>
      {d.abertura ? <Text style={s.par}>{d.abertura}</Text> : null}

      {d.localidade ? (
        <View style={{ marginTop: 8 }} wrap={false}>
          <Text style={[s.rotulo, { marginBottom: 6 }]}>Localidade · Local de prestação dos serviços</Text>
          <BlocoPdf b={d.localidade} r={r} />
        </View>
      ) : null}

      {d.secoes.map(sec => cabem?.has(sec.numero)
        // Cabe numa página: nunca é dividida — se não couber no fim desta, vai inteira para a próxima
        ? <View key={sec.numero} wrap={false}><CorpoSecao sec={sec} r={r} /></View>
        : <CorpoSecao key={sec.numero} sec={sec} r={r} />)}

    </Page>
  )
}

export function DocumentoPdf({ d, r, cabem }: { d: DocumentoProposta; r: Recursos; cabem?: Set<string> }) {
  return (
    <Document title={`Proposta ${d.numero}`} author={MARCA.razaoSocial} subject={d.titulo} creator="marv-gestão" producer="marv-gestão" language="pt-BR">
      {d.capa ? <Capa d={d} r={r} /> : null}
      <Interior d={d} r={r} cabem={cabem} />
      {d.capa ? <Contracapa d={d} /> : null}
    </Document>
  )
}

/**
 * Ensaio de paginação: monta cada seção sozinha numa folha A4 com as mesmas
 * margens do documento e conta quantas páginas ela ocupa. Devolve os números
 * das seções que cabem numa página só — essas nunca são divididas no PDF e,
 * no Word, ficam "juntas com o próximo".
 */
export async function medirSecoes(d: DocumentoProposta, r: Recursos): Promise<Set<string>> {
  registrarFontes(r.fontes)
  const paginas: Record<string, number> = {}
  const ensaio = (
    <Document>
      {d.secoes.map(sec => (
        <Page key={sec.numero} size="A4" style={s.pagina}>
          <Text fixed style={{ position: 'absolute', top: 4, left: 4, fontSize: 1 }} render={({ subPageTotalPages }) => { paginas[sec.numero] = subPageTotalPages ?? 1; return ' ' }} />
          <CorpoSecao sec={sec} r={r} />
        </Page>
      ))}
    </Document>
  )
  try {
    await pdf(ensaio).toBlob()
  } catch {
    return new Set() // se o ensaio falhar, segue sem a regra (quebra normal)
  }
  return new Set(d.secoes.filter(sec => paginas[sec.numero] === 1).map(sec => sec.numero))
}

export async function gerarPdf(d: DocumentoProposta, r: Recursos, cabem?: Set<string>): Promise<Blob> {
  registrarFontes(r.fontes)
  const juntas = cabem ?? await medirSecoes(d, r)
  return pdf(<DocumentoPdf d={d} r={r} cabem={juntas} />).toBlob()
}

export async function gerarPdfBuffer(d: DocumentoProposta, r: Recursos): Promise<Uint8Array> {
  registrarFontes(r.fontes)
  const cabem = await medirSecoes(d, r)
  const inst = pdf(<DocumentoPdf d={d} r={r} cabem={cabem} />) as any
  const buf = await inst.toBuffer()
  // toBuffer devolve um stream no Node
  if (buf && typeof buf.on === 'function') {
    const partes: Buffer[] = []
    await new Promise<void>((ok, erro) => { buf.on('data', (c: Buffer) => partes.push(c)); buf.on('end', () => ok()); buf.on('error', erro) })
    return new Uint8Array(Buffer.concat(partes))
  }
  return new Uint8Array(buf)
}
