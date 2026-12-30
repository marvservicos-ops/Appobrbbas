import { DIAS_FILTRO, diasFiltro, type Aparelho, type Servico } from '@/lib/residencias'
import { Barra, VISUAL } from './Desenho'
import { JaLimpei } from './Acoes'

const faz = (d: number) => d === 0 ? 'Limpos hoje' : d === 1 ? 'Limpos ontem' : `Limpos há ${d} dias`

// Cuidado do próprio morador: há quantos dias cada filtro foi limpo, contra 30 dias
export default function Filtros({ token, aparelhos, servicos, hoje, temSenha, umSo = false }: {
  token: string; aparelhos: Aparelho[]; servicos: Servico[]; hoje: string; temSenha: boolean; umSo?: boolean
}) {
  const linhas = aparelhos.map(a => ({ a, d: diasFiltro(a, servicos, hoje) }))
  const vencidos = linhas.filter(l => l.d === null || l.d >= DIAS_FILTRO).map(l => l.a.id)
  return (
    <section className="bg-white rounded-2xl p-5">
      <h2 className="text-lg font-bold text-[#0A1A2F]">Filtros</h2>
      <p className="text-sm text-[#5A6573] mt-0.5">Você mesmo limpa, uma vez por mês. Filtro sujo faz o ar gelar menos e gastar mais.</p>
      <ul className="mt-4 space-y-4">
        {linhas.map(({ a, d }) => {
          const limpar = d !== null && d >= DIAS_FILTRO
          return (
            <li key={a.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm mb-1.5">
                {!umSo && <span className="font-semibold text-[#0A1A2F]">{a.nome}</span>}
                <span className={limpar ? 'font-semibold text-[#8A4B06]' : 'text-[#5A6573]'}>{d === null ? 'Sem registro' : limpar ? `Hora de limpar (${d} dias)` : faz(d)}</span>
              </div>
              <Barra parte={d === null ? null : Math.min(1, d / DIAS_FILTRO)} cor={limpar ? VISUAL.perto.cor : '#2C5A8A'} rotulo={`${a.nome}: ${d === null ? 'sem registro de limpeza' : `${d} de ${DIAS_FILTRO} dias`}`} />
            </li>
          )
        })}
      </ul>
      {temSenha && <JaLimpei token={token} aparelhos={aparelhos} marcados={vencidos.length ? vencidos : aparelhos.map(a => a.id)} />}
    </section>
  )
}
