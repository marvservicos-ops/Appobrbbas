import { headers } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/service'
import { notFound } from 'next/navigation'
import EtiquetaQr from '@/components/EtiquetaQr'
import { urlPublica, origemRequisicao } from '@/app/pub/qr'

// Página aberta sem login: lê no servidor com o service client e mostra só o que vai impresso.
export default async function EtiquetaPage({ params }: { params: { equipId: string } }) {
  const sb = createServiceClient()
  // '*' porque a coluna capacidade_unidade pode não existir no banco ainda
  const { data } = await sb.from('equipamentos').select('*').eq('id', params.equipId).single()
  if (!data) notFound()

  const e = data as any
  const capacidade = e.capacidade_btu != null
    ? `${Number(e.capacidade_btu).toLocaleString('pt-BR')}\u00a0${e.capacidade_unidade ?? 'BTU'}` : null

  return (
    <EtiquetaQr
      rotulo="Equipamento"
      nome={e.nome}
      detalhe={[e.tipo, capacidade].filter(Boolean).join(' · ')}
      chamada="Escaneie para ver a ficha técnica"
      url={urlPublica(`/pub/equipamento/${params.equipId}`, origemRequisicao(headers()))}
    />
  )
}
