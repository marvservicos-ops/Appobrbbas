'use client'

// Certificados de treinamento (NR) de uma turma: uma página A4 deitada por
// participante, no visual do modelo do Canva (fundo, logo e assinatura em imagem).
// ?registro=<id> imprime só o de um funcionário (reimpressão pela pasta dele).
// /print/certificado/exemplo?tipo=<id> mostra um exemplo com nome fictício.
// Prévia antes de gerar a turma (nada é salvo): exemplo?tipo=&data=&local=&carga=&f=<ids separados por vírgula>

import { Suspense, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { hojeLocal } from '@/lib/datas'
import { dataPorExtenso } from '@/lib/documentosFuncionario'
import {
  BUCKET_DOCUMENTACAO, CERT_FUNDO, CERT_LOGO, carregarConfigCertificado,
  type ConfigCertificado, type DocTipo,
} from '@/lib/documentacao'
import { PrintCarregando, PrintNaoEncontrado } from '../../Estados'

const VINHO = '#9E3B3D'
const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

// "ARISVAM GOMES DO NASCIMENTO" → "Arisvam Gomes do Nascimento"
function nomeProprio(n: string) {
  return n.toLowerCase().split(/\s+/).filter(Boolean)
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(' ')
}

interface Dados {
  tipo: DocTipo
  data: string
  local: string
  carga: string
  nomes: { id: string; nome: string }[]
}

function CertificadoPrint() {
  const { loteId } = useParams<{ loteId: string }>()
  const sp = useSearchParams()
  const registroId = sp.get('registro')
  const tipoExemplo = sp.get('tipo')
  const previa = loteId === 'exemplo'
  const qs = sp.toString()
  const [dados, setDados] = useState<Dados | null>(null)
  const [cfg, setCfg] = useState<ConfigCertificado | null>(null)
  const [assinatura, setAssinatura] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const sb = createClient()
        const config = await carregarConfigCertificado()
        setCfg(config)
        if (config.usar_assinatura && config.assinatura_path) {
          const { data } = await sb.storage.from(BUCKET_DOCUMENTACAO).createSignedUrl(config.assinatura_path, 600)
          setAssinatura(data?.signedUrl ?? null)
        }

        if (previa) {
          const ids = (sp.get('f') ?? '').split(',').filter(Boolean)
          const [{ data: tipo }, { data: fs }] = await Promise.all([
            sb.from('doc_tipos').select('*').eq('id', tipoExemplo ?? '').single(),
            ids.length ? sb.from('funcionarios').select('id, nome').in('id', ids) : Promise.resolve({ data: [] as { id: string; nome: string }[] }),
          ])
          const nomes = ((fs ?? []) as { id: string; nome: string }[]).sort((a, b) => a.nome.localeCompare(b.nome))
          if (tipo) setDados({
            tipo: tipo as DocTipo,
            data: sp.get('data') || hojeLocal(),
            local: sp.get('local') || config.local,
            carga: sp.get('carga') || tipo.cert_carga_horaria || '',
            nomes: nomes.length ? nomes : [{ id: 'x', nome: 'NOME DO FUNCIONÁRIO' }],
          })
          return
        }

        const { data: lote } = await sb.from('doc_lotes').select('id, data_documento, valores_extras, tipo:tipo_id(*)').eq('id', loteId).single()
        let q = sb.from('doc_registros').select('id, funcionario:funcionario_id(nome)').eq('lote_id', loteId)
        if (registroId) q = q.eq('id', registroId)
        const { data: regs } = await q
        if (!lote) return
        const tipo = (lote as unknown as { tipo: DocTipo }).tipo
        const v = ((lote as { valores_extras: Record<string, string> | null }).valores_extras ?? {})
        const nomes = ((regs ?? []) as unknown as { id: string; funcionario: { nome: string } | null }[])
          .map(r => ({ id: r.id, nome: r.funcionario?.nome ?? '' }))
          .sort((a, b) => a.nome.localeCompare(b.nome))
        setDados({ tipo, data: lote.data_documento, local: v.local || config.local, carga: v.carga_horaria || tipo.cert_carga_horaria || '', nomes })
      } catch (e) {
        console.error('Erro ao carregar certificados', e)
      } finally {
        setLoading(false)
      }
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loteId, registroId, qs])

  useEffect(() => {
    if (loading || !dados?.nomes.length || previa) return
    const t = setTimeout(() => window.print(), 1200)
    return () => clearTimeout(t)
  }, [loading, dados, previa])

  if (loading) return <PrintCarregando texto="Preparando certificados..." />
  if (!dados || !cfg || dados.nomes.length === 0) {
    return <PrintNaoEncontrado texto="Certificado não encontrado." voltarHref="/funcionarios/documentacao" voltarTexto="Voltar à documentação" />
  }

  const { tipo } = dados
  const itens = (tipo.cert_conteudo ?? '').split('\n').map(s => s.trim()).filter(Boolean)
  const fonteLista = itens.length > 24 ? '8pt' : itens.length > 18 ? '9pt' : '10pt'
  // Duas colunas montadas à mão: "columns" do CSS não é respeitado na impressão do Chrome
  const metade = Math.ceil(itens.length / 2)
  const colunas = [itens.slice(0, metade), itens.slice(metade)]
  const norma = tipo.cert_norma || tipo.nome

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Serif:wght@400;700&display=swap');
        @page { size: A4 landscape; margin: 0; }
        * { box-sizing: border-box; }
        body { margin: 0; background: #E2E8F0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .cert { position: relative; width: 297mm; height: 210mm; overflow: hidden; background: white; font-family: 'Noto Serif', Georgia, serif; color: #111; margin: 16px auto; }
        .cert { break-after: page; page-break-after: always; }
        .cert:last-child { break-after: auto; page-break-after: auto; }
        .abs { position: absolute; }
        .centro { left: 0; right: 0; text-align: center; }
        .espaco { letter-spacing: 0.18em; font-weight: 700; }
        .lista { display: flex; gap: 8mm; text-transform: uppercase; line-height: 1.55; }
        .lista > div { flex: 1; }
        .lista p { margin: 0; padding-left: 4mm; text-indent: -4mm; }
        @media print {
          body { background: white; }
          .no-print { display: none !important; }
          /* o CSS global dá ao body altura mínima de uma tela (100dvh); no app instalado (Safari)
             isso vale a altura da janela e cria uma página em branco no fim */
          html, body { width: 297mm; height: auto !important; min-height: 0 !important; overflow: visible !important; }
          /* um fio abaixo de 210mm evita a página em branco no fim por arredondamento */
          .cert { margin: 0; height: 209.5mm; }
        }
        @media screen { [data-pronto="certificado"] { padding-top: 56px; } }
      `}</style>

      <div className="no-print" style={{ position: 'fixed', top: 16, right: 16, zIndex: 100, display: 'flex', gap: 8, alignItems: 'center', fontFamily: 'Arial, sans-serif' }}>
        <span style={{ fontSize: 12, color: '#64748B', background: 'white', padding: '4px 8px', borderRadius: 6 }}>
          {tipo.nome} · {dados.nomes.length} certificado{dados.nomes.length === 1 ? '' : 's'}{previa ? ' · PRÉVIA, nada foi gerado' : ''}
        </span>
        <button onClick={() => window.print()}
          style={{ background: '#4F7CFF', color: 'white', border: 'none', padding: '8px 16px', borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
          Imprimir / Salvar PDF
        </button>
      </div>

      <div data-pronto="certificado">
        {dados.nomes.map(p => (
          <div key={p.id} className="cert">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={CERT_FUNDO} alt="" className="abs" style={{ inset: 0, width: '100%', height: '100%' }} />

            <div className="abs centro" style={{ top: '8mm', fontSize: '58pt', lineHeight: 1, fontWeight: 400 }}>CERTIFICADO</div>
            <div className="abs centro espaco" style={{ top: '29mm', fontSize: '12.5pt' }}>{(tipo.cert_subtitulo || norma).toUpperCase()}</div>

            <p className="abs" style={{ top: '39mm', left: '31mm', width: '235mm', margin: 0, fontSize: '12.5pt', lineHeight: 1.5, fontWeight: 700, textAlign: 'justify' }}>
              Certificamos para os devidos fins que o(a) Sr(a). <span style={{ fontWeight: 400, padding: '0 1mm 0 3mm' }}>{nomeProprio(p.nome)}</span>, concluiu com
              aproveitamento e satisfação o treinamento da {tipo.cert_treinamento || tipo.nome}, cumprindo a carga horária de {dados.carga} e
              conteúdo programático, na {cfg.empresa_nome}, situada na {dados.local}, ministrado pelo {cfg.instrutor_qualificacao} {cfg.instrutor_nome},
              {' '}{cfg.instrutor_registro}, conforme exigências da norma regulamentadora {norma}, em acordo com o Ministério do Trabalho e Emprego.
            </p>

            {itens.length > 0 && (
              <>
                <div className="abs centro espaco" style={{ top: '89mm', fontSize: '15pt' }}>CONTEÚDO PROGRAMÁTICO</div>
                <div className="abs lista" style={{ top: '100mm', left: '52mm', width: '200mm', fontSize: fonteLista }}>
                  {colunas.map((col, c) => (
                    <div key={c}>{col.map((it, k) => <p key={k}>•&nbsp;&nbsp;{it}</p>)}</div>
                  ))}
                </div>
              </>
            )}

            <div className="abs centro" style={{ top: '162mm', fontSize: '12pt' }}>
              {cfg.cidade.toUpperCase()}, {dataPorExtenso(dados.data).toUpperCase()}
            </div>

            {/* Funcionário */}
            <div className="abs" style={{ top: '182mm', left: '15mm', width: '76mm', textAlign: 'center' }}>
              <div style={{ borderTop: `0.5mm solid ${VINHO}`, marginBottom: '2mm' }} />
              <div className="espaco" style={{ color: VINHO, fontSize: '12pt' }}>FUNCIONÁRIO</div>
              <div style={{ fontSize: p.nome.length > 30 ? '10pt' : '11pt', marginTop: '1mm' }}>{p.nome.toUpperCase()}</div>
            </div>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={CERT_LOGO} alt="" className="abs" style={{ top: '170mm', left: '124mm', width: '49mm', height: '36mm', objectFit: 'contain' }} />

            {/* Instrutor */}
            <div className="abs" style={{ top: '182mm', left: '208mm', width: '70mm', textAlign: 'center' }}>
              {assinatura && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={assinatura} alt="" className="abs" style={{ bottom: '100%', left: '5mm', width: '60mm', height: '24mm', objectFit: 'contain', marginBottom: '-5mm' }} />
              )}
              <div style={{ borderTop: `0.5mm solid ${VINHO}`, marginBottom: '2mm' }} />
              <div className="espaco" style={{ color: VINHO, fontSize: '12pt', letterSpacing: '0.12em', whiteSpace: 'nowrap' }}>Instrutor / Engenheiro</div>
              <div style={{ fontSize: '11pt', marginTop: '1mm' }}>{cfg.instrutor_registro.toUpperCase()}</div>
              <div style={{ fontSize: '11pt' }}>{cfg.instrutor_nome.toUpperCase()}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

export default function CertificadoPrintPage() {
  return <Suspense><CertificadoPrint /></Suspense>
}
