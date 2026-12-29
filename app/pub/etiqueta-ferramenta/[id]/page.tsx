import { headers } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/service'
import { notFound } from 'next/navigation'
import EtiquetaQr from '@/components/EtiquetaQr'
import { urlPublica, origemRequisicao } from '@/app/pub/qr'

// Página aberta sem login: lê no servidor com o service client e mostra só o que vai impresso.
export default async function EtiquetaFerramentaPage({ params }: { params: { id: string } }) {
  const sb = createServiceClient()
  const { data } = await sb.from('ferramentas').select('nome, codigo_interno, estoque:estoques(icone)').eq('id', params.id).single()
  if (!data) notFound()

  const f = data as any

  return (
    <EtiquetaQr
      rotulo={f.estoque?.icone === 'building2' ? 'Patrimônio' : 'Ferramenta'}
      nome={f.nome}
      detalhe={f.codigo_interno ? `Código ${f.codigo_interno}` : undefined}
      chamada="Escaneie para ver a ficha"
      url={urlPublica(`/pub/ferramenta/${params.id}`, origemRequisicao(headers()))}
    />
  )
}
