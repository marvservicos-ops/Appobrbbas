'use client'

// Relatório diário da operação para o cliente (A4). Não leva custo, consumo, carga nem diagnóstico.
import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { parseData } from '@/lib/datas'
import { FUSO, horaMs, meiaNoite, noRelatorio } from '@/lib/operacao/resumo'
import { carregarDia, type Dia } from '@/lib/operacao/resumoDados'
import { ARQUIVOS_MARCA, FONTES_PDF, MARCA } from '@/lib/propostas/marca'
import ResumoPainel from '@/components/operacao/ResumoPainel'
import { PrintCarregando, PrintNaoEncontrado } from '../../Estados'

/** Altura útil do A4 em px, com sobra para o navegador que mede diferente na impressão. */
const FOLHA = 297 * 96 / 25.4 - 18
const MENOR = 0.74

export default function OperacaoPrintPage() {
  const { plantaId } = useParams<{ plantaId: string }>(), dia = useSearchParams().get('dia') ?? ''
  const [d, setD] = useState<Dia | null>(null), [contrato, setContrato] = useState<{ numero: string | null; empresa: string | null } | null>(null), [falhou, setFalhou] = useState(false)
  // O Safari corta gráfico no meio da página. Então o relatório encolhe até caber em uma folha;
  // se ficaria pequeno demais, as temperaturas vão inteiras para a segunda.
  const [folhas, setFolhas] = useState<0 | 1 | 2>(0), pagina = useRef<HTMLElement>(null), corpo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(parseData(dia).getTime())) { setFalhou(true); return }
    const sb = createClient()
    carregarDia(sb, plantaId, dia).then(async x => {
      const { data } = await sb.from('contratos_manutencao').select('numero_contrato, empresa:empresas(razao_social, apelido)').eq('id', x.planta.contrato_id).maybeSingle()
      const e = (Array.isArray(data?.empresa) ? data?.empresa[0] : data?.empresa) as { razao_social: string | null; apelido: string | null } | undefined
      setContrato({ numero: data?.numero_contrato ?? null, empresa: e?.razao_social || e?.apelido || null }); setD(x)
    }).catch(() => setFalhou(true))
  }, [plantaId, dia])
  useEffect(() => {
    if (!d || !contrato) return
    let vivo = true
    document.title = `Operação ${d.planta.nome} ${dia.split('-').reverse().join('-')}`
    const imagens = Array.from(pagina.current?.querySelectorAll('img') ?? []).map(i => i.decode().catch(() => {}))
    // Medir antes de a letra carregar daria outra altura
    Promise.all([document.fonts.ready, ...FONTES_PDF.map(f => document.fonts.load(`${f.peso} 14px Archivo`)), ...imagens]).catch(() => {}).then(() => {
      const c = corpo.current, p = pagina.current
      if (!vivo || !c || !p) return
      const escala = (z: number) => { c.style.width = `${186 / z}mm`; c.style.setProperty('zoom', String(z)) }
      const cabe = (altura: number) => {
        for (let z = 1; z >= MENOR; z = Math.round((z - 0.02) * 100) / 100) { escala(z); if (p.offsetHeight <= altura) return true }
        return false
      }
      if (cabe(FOLHA)) { setFolhas(1); return }
      // Duas folhas: a primeira, sem as temperaturas e o rodapé, também precisa caber inteira
      const depois = Array.from(c.querySelectorAll<HTMLElement>('.agua, .agua ~ *, footer'))
      depois.forEach(x => { x.style.display = 'none' })
      if (!cabe(FOLHA - 38)) escala(1)
      depois.forEach(x => { x.style.display = '' })
      setFolhas(2)
    })
    return () => { vivo = false }
  }, [d, contrato, dia])

  if (falhou) return <PrintNaoEncontrado texto="Não foi possível abrir este relatório." voltarHref="/manutencoes" voltarTexto="Voltar às manutenções" />
  if (!d) return <PrintCarregando texto="Preparando relatório..." />
  const { resumo: r, escolhas: e } = d, oc = r.ocorrencias.filter(o => noRelatorio(e, o.id, true)), obs = r.observacoes.filter(o => noRelatorio(e, o.id, false))
  const h3 = 'font-bold text-[#0A1A2F] mb-1'
  return (
    <>
      <style>{`
        ${FONTES_PDF.map(f => `@font-face { font-family: 'Archivo'; src: url('${f.arquivo}') format('woff'); font-weight: ${f.peso}; }`).join('\n')}
        ${folhas === 2 ? '@page { size: A4; margin: 0 0 10mm; } @media print { .agua { break-before: page; page-break-before: always; padding-top: 12mm; } }' : '@page { size: A4; margin: 0; }'}
        @media print { .no-print { display: none !important; } }
        html, body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .relatorio, .relatorio * { font-family: 'Archivo', sans-serif !important; }
      `}</style>
      {folhas > 0 && <div className="no-print fixed bottom-4 right-4 z-10 flex gap-2"><button className="btn-primary" onClick={() => window.print()}>Imprimir ou salvar PDF</button></div>}
      <main ref={pagina} className="relatorio mx-auto text-[#1B2430]" style={{ width: '210mm' }}>
        <header className="bg-[#0A1A2F] text-white px-[12mm] py-[6mm] mb-3 flex items-center justify-between gap-8">
          <img src={ARQUIVOS_MARCA.principalNegativaJusta.caminho} alt={MARCA.nomeComercial} className="h-10 w-auto shrink-0" />
          <div className="border-l-2 border-[#3C8DDB] pl-4 min-w-0"><h1 className="font-bold text-xl leading-tight">Relatório diário da operação</h1>
            <p className="text-[15px] font-medium leading-snug first-letter:uppercase">{parseData(dia).toLocaleDateString('pt-BR', { weekday: 'long' })}, {parseData(dia).toLocaleDateString('pt-BR')}</p>
            <p className="text-sm leading-snug text-[#D5DAE0]">{[d.planta.nome, contrato?.empresa, contrato?.numero && `contrato ${contrato.numero}`].filter(Boolean).join(', ')}</p></div>
        </header>
        <div className="px-[12mm]"><div ref={corpo}>
        <ResumoPainel r={r} papel>
          {e.comentario && <section className="break-inside-avoid"><h3 className={h3}>Recado da MARV</h3><p className="text-sm leading-relaxed whitespace-pre-line">{e.comentario}</p></section>}
          {(oc.length > 0 || obs.length > 0) && <section className="break-inside-avoid"><h3 className={h3}>Ocorrências e observações</h3>
            <ul className="list-disc pl-5 text-sm space-y-0.5">{oc.map(o => <li key={o.id}>{o.texto}</li>)}{obs.map(o => <li key={o.id} className="whitespace-pre-line">{horaMs(new Date(o.em).getTime())}: {o.texto}</li>)}</ul></section>}
        </ResumoPainel>
        <footer className="break-inside-avoid mt-3 pt-1.5 border-t border-[#D5DAE0] text-xs text-[#5A6573]"><p>Baseado nas leituras feitas pela equipe da MARV na casa de máquinas{Date.now() < meiaNoite(dia) + 86400000 ? `. Dia em andamento${r.ultima ? `, última leitura às ${horaMs(r.ultima)}` : ''}` : ''}. Emitido em {new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: FUSO })}.</p><p className="text-[9px] leading-snug mt-1">{MARCA.rodape1}<br />{MARCA.rodape2}</p></footer>
        </div></div>
      </main>
    </>
  )
}
