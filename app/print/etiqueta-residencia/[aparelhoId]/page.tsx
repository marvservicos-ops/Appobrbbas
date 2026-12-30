import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import EtiquetaQr from '@/components/EtiquetaQr'
import { urlPublica, origemRequisicao } from '@/app/pub/qr'
import { qrSvgDataUri } from '@/lib/qrSvg'
import { COR, hex } from '@/lib/propostas/marca'
import { resumoAparelho, type Aparelho } from '@/lib/residencias'

// Etiqueta do aparelho do cliente. Só abre com login: o QR leva a chave da casa.
export default async function EtiquetaResidenciaPage({ params }: { params: { aparelhoId: string } }) {
  const sb = await createClient()
  const { data: ap } = await sb.from('residencia_aparelhos').select('*').eq('id', params.aparelhoId).maybeSingle()
  if (!ap) notFound()
  const { data: casa } = await sb.from('residencias').select('token').eq('id', ap.residencia_id).maybeSingle()
  if (!casa) notFound()
  const url = urlPublica(`/pub/casa/${casa.token}/${ap.id}`, origemRequisicao(headers()))
  return (
    <EtiquetaQr rotulo="Ar-condicionado" nome={ap.nome} detalhe={resumoAparelho(ap as Aparelho)}
      chamada="Escaneie para ver a manutenção ou pedir atendimento" url={url} qrSrc={qrSvgDataUri(url, hex(COR.marinho))} />
  )
}
