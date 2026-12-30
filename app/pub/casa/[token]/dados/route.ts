import { carregarCasa } from '@/lib/residenciasServidor'
import { formatarData } from '@/lib/datas'
import { hojeBrasilia, nomeServico, type Aparelho, type Servico } from '@/lib/residencias'

// Cópia dos dados da casa, em planilha, incluindo aparelhos fora de uso. Só tem o que a página
// já mostra a quem tem o link; telefone, endereço e nota fiscal ficam de fora.
const COLUNAS: [string, (a: Aparelho, s?: Servico) => unknown][] = [
  ['Aparelho', a => a.nome], ['Em uso', a => a.ativo ? 'Sim' : 'Não'], ['Tipo', a => a.tipo], ['Marca', a => a.marca], ['BTU/h', a => a.capacidade_btu],
  ['Tensão', a => a.tensao], ['Fluido', a => a.refrigerante],
  ['Modelo interna', a => a.modelo_interna], ['Série interna', a => a.serie_interna],
  ['Modelo externa', a => a.modelo_externa], ['Série externa', a => a.serie_externa],
  ['Instalado em', a => formatarData(a.data_instalacao)], ['Garantia até', a => formatarData(a.garantia_ate)],
  ['Preventiva a cada (meses)', a => a.intervalo_meses],
  ['Data do serviço', (_, s) => s && formatarData(s.data)], ['Serviço', (_, s) => s && nomeServico(s.tipo)],
  ['Quem fez', (_, s) => s?.empresa], ['Descrição', (_, s) => s?.descricao],
]
// Texto que começa com = + - @ viraria fórmula ao abrir a planilha
const celula = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`

export async function GET(_req: Request, { params }: { params: { token: string } }) {
  const casa = await carregarCasa(params.token, true)
  if (!casa) return new Response('Link inválido.', { status: 404 })
  const linhas = casa.aparelhos.flatMap(a => {
    const servicos = casa.servicos.filter(s => s.aparelho_id === a.id)
    return (servicos.length ? servicos : [undefined]).map(s => COLUNAS.map(([, f]) => celula(f(a, s))).join(';'))
  })
  const csv = '\uFEFF' + [COLUNAS.map(([c]) => celula(c)).join(';'), ...linhas].join('\r\n')
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="manutencao-${hojeBrasilia()}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
