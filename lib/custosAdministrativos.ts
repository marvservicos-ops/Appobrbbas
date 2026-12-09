import { createClient } from '@/lib/supabase/client'

// Comprovantes dos custos da empresa lançados por quem tem 'lancar_custos'.
// Bucket privado; a pasta é o id de quem lançou.
export const BUCKET_CUSTOS_ADM = 'custos-administrativos'

export async function abrirComprovanteCusto(path: string) {
  // Abre a aba antes do await: Safari bloqueia window.open depois de uma espera
  const aba = window.open('', '_blank')
  const { data, error } = await createClient().storage.from(BUCKET_CUSTOS_ADM).createSignedUrl(path, 300)
  if (error || !data) { aba?.close(); alert('Não foi possível abrir o comprovante.'); return }
  if (aba) aba.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}
