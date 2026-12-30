import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { carregarCasa, conferirSenha } from '@/lib/residenciasServidor'
import { textoTermo, VERSAO_TERMO } from '@/lib/termoResidencias'

// Aceite do termo. A senha da casa liga o aceite ao cliente, e não a quem só tem o link.
export async function POST(req: Request, { params }: { params: { token: string } }) {
  const corpo = await req.json().catch(() => null)
  const erro = (texto: string, status = 400) => NextResponse.json({ error: texto }, { status })
  const casa = await carregarCasa(params.token)
  if (!casa) return erro('Link inválido.', 404)
  const nome = String(corpo?.nome ?? '').trim().slice(0, 120)
  if (nome.length < 3) return erro('Escreva seu nome completo.')
  // A página aberta pode ser de antes de uma mudança no texto
  if (corpo?.versao !== VERSAO_TERMO) return erro('O termo mudou. Recarregue a página e leia de novo.', 409)
  const senha = await conferirSenha(casa.id, corpo.senha)
  if (!senha.ok) return erro(senha.erro, senha.status)

  const { error } = await createServiceClient().from('residencia_aceites')
    .insert({ residencia_id: casa.id, residencia_nome: casa.nome, nome, versao: VERSAO_TERMO, texto: textoTermo() })
  if (error && error.code !== '23505') { // 23505: esta versão já tinha sido aceita
    console.error('[pub/casa/aceite]', error)
    return erro('Não foi possível registrar o aceite. Tente de novo.', 500)
  }
  return NextResponse.json({ ok: true })
}
