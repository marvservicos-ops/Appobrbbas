'use client'

// Relatório diário da operação para o cliente (A4). Não leva custo, consumo, carga nem diagnóstico.
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { parseData } from '@/lib/datas'
import { FUSO, horaMs, meiaNoite, noRelatorio } from '@/lib/operacao/resumo'
import { carregarDia, type Dia } from '@/lib/operacao/resumoDados'
import ResumoPainel from '@/components/operacao/ResumoPainel'
import { PrintCarregando, PrintNaoEncontrado } from '../../Estados'

export default function OperacaoPrintPage() {
  const { plantaId } = useParams<{ plantaId: string }>(), dia = useSearchParams().get('dia') ?? ''
  const [d, setD] = useState<Dia | null>(null), [contrato, setContrato] = useState<{ numero: string | null; empresa: string | null } | null>(null), [falhou, setFalhou] = useState(false)
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(parseData(dia).getTime())) { setFalhou(true); return }
    const sb = createClient()
    carregarDia(sb, plantaId, dia).then(async x => {
      const { data } = await sb.from('contratos_manutencao').select('numero_contrato, empresa:empresas(razao_social, apelido)').eq('id', x.planta.contrato_id).maybeSingle()
      const e = (Array.isArray(data?.empresa) ? data?.empresa[0] : data?.empresa) as { razao_social: string | null; apelido: string | null } | undefined
      setContrato({ numero: data?.numero_contrato ?? null, empresa: e?.razao_social || e?.apelido || null }); setD(x)
    }).catch(() => setFalhou(true))
  }, [plantaId, dia])

  if (falhou) return <PrintNaoEncontrado texto="Não foi possível abrir este relatório." voltarHref="/manutencoes" voltarTexto="Voltar às manutenções" />
  if (!d) return <PrintCarregando texto="Preparando relatório..." />
  const { resumo: r, escolhas: e } = d, oc = r.ocorrencias.filter(o => noRelatorio(e, o.id, true)), obs = r.observacoes.filter(o => noRelatorio(e, o.id, false))
  const h3 = 'font-syne font-semibold text-[#0F172A] mb-1'
  return (
    <>
      <style>{`
        @page { size: A4; margin: 12mm; }
        @media print { .no-print { display: none !important; } }
        html, body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      `}</style>
      <div className="no-print fixed top-3 right-3 z-10 flex gap-2"><button className="btn-primary" onClick={() => window.print()}>Imprimir ou salvar PDF</button></div>
      <main className="mx-auto text-[#0F172A]" style={{ width: '186mm', paddingTop: 0 }}>
        <header className="flex items-end justify-between gap-6 border-b-2 border-[#0F172A] pb-2.5 mb-3">
          <div className="flex items-end gap-5"><img src="/marv-logo.png" alt="MARV Manutenção e Serviços" className="h-9 w-auto mb-1 shrink-0" />
            <div><h1 className="font-syne font-bold text-xl">Relatório diário da operação</h1>
            <p className="text-sm text-[#475569]">{[d.planta.nome, contrato?.empresa, contrato?.numero && `contrato ${contrato.numero}`].filter(Boolean).join(', ')}</p></div></div>
          <p className="text-right shrink-0"><span className="block text-xl font-semibold">{parseData(dia).toLocaleDateString('pt-BR')}</span><span className="block text-sm text-[#475569]">{parseData(dia).toLocaleDateString('pt-BR', { weekday: 'long' })}</span></p>
        </header>
        <ResumoPainel r={r} papel>
          {e.comentario && <section className="break-inside-avoid"><h3 className={h3}>Recado da MARV</h3><p className="text-sm leading-relaxed whitespace-pre-line">{e.comentario}</p></section>}
          {(oc.length > 0 || obs.length > 0) && <section className="break-inside-avoid"><h3 className={h3}>Ocorrências e observações</h3>
            <ul className="list-disc pl-5 text-sm space-y-0.5">{oc.map(o => <li key={o.id}>{o.texto}</li>)}{obs.map(o => <li key={o.id} className="whitespace-pre-line">{horaMs(new Date(o.em).getTime())}: {o.texto}</li>)}</ul></section>}
        </ResumoPainel>
        <footer className="mt-4 pt-2 border-t border-[#CBD5E1] text-xs text-[#64748B]">Baseado nas leituras feitas pela equipe da MARV na casa de máquinas{Date.now() < meiaNoite(dia) + 86400000 ? `. Dia em andamento, com leituras até ${horaMs(Date.now())}` : ''}. Emitido em {new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: FUSO })}.</footer>
      </main>
    </>
  )
}
