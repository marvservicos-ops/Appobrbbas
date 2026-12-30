import { headers } from 'next/headers'
import { carregarCasa } from '@/lib/residenciasServidor'
import { gerarAgenda, hojeBrasilia, resumoAparelho, situacao } from '@/lib/residencias'
import { origemRequisicao, urlPublica } from '@/app/pub/qr'

// Arquivo de agenda com a próxima preventiva de um aparelho (?aparelho=) ou da casa toda.
// Aparelhos que vencem no mesmo dia viram um compromisso só.
export async function GET(req: Request, { params }: { params: { token: string } }) {
  const casa = await carregarCasa(params.token)
  if (!casa) return new Response('Link inválido.', { status: 404 })
  const so = new URL(req.url).searchParams.get('aparelho')
  const hoje = hojeBrasilia()
  const porDia = new Map<string, typeof casa.aparelhos>()
  for (const a of casa.aparelhos) {
    const { proxima } = situacao(a, casa.servicos, hoje)
    if ((so && a.id !== so) || !proxima || proxima < hoje) continue
    porDia.set(proxima, [...(porDia.get(proxima) ?? []), a])
  }
  if (!porDia.size) return new Response('Não há preventiva marcada para pôr na agenda.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })

  const url = urlPublica(`/pub/casa/${casa.token}${so ? `/${so}` : ''}`, origemRequisicao(headers()))
  const eventos = Array.from(porDia, ([data, aps]) => ({
    id: `${so ?? casa.id}-${data}`, data, url,
    titulo: `Preventiva do ar-condicionado: ${aps.length === 1 ? aps[0].nome : `${aps.length} aparelhos`}`,
    descricao: `${aps.map(a => `${a.nome}: ${resumoAparelho(a)}`).join('\n')}\n\nPedir atendimento: ${url}`,
  }))
  return new Response(gerarAgenda(eventos), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="manutencao-ar-condicionado.ics"', 'Cache-Control': 'no-store' },
  })
}
