import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { carregarCasa, conferirSenha } from '@/lib/residenciasServidor'

// Link da nota fiscal, válido por 5 minutos, só com a senha da casa
export async function POST(req: Request, { params }: { params: { token: string } }) {
  const corpo = await req.json().catch(() => null)
  const casa = await carregarCasa(params.token)
  const ap = casa?.aparelhos.find(a => a.id === corpo?.aparelho)
  if (!casa || !ap) return NextResponse.json({ error: 'Link inválido.' }, { status: 404 })
  const senha = await conferirSenha(casa.id, corpo.senha)
  if (!senha.ok) return NextResponse.json({ error: senha.erro }, { status: senha.status })

  const sb = createServiceClient()
  const { data } = await sb.from('residencia_aparelhos').select('nota_path').eq('id', ap.id).maybeSingle()
  const { data: link, error } = data?.nota_path ? await sb.storage.from('residencias').createSignedUrl(data.nota_path, 300) : { data: null, error: null }
  if (!link) {
    if (error) console.error('[pub/casa/nota]', error)
    return NextResponse.json({ error: 'Não foi possível abrir a nota.' }, { status: 500 })
  }
  return NextResponse.json({ url: link.signedUrl })
}
