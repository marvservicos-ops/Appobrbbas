import { NextResponse } from 'next/server'
import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { exigirUsuarioAtivo } from '@/lib/apiAuth'
import { createServiceClient } from '@/lib/supabase/service'

// Gera a senha com que o cliente registra serviço. Só o hash fica guardado.
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const auth = await exigirUsuarioAtivo()
  if (!auth.ok) return auth.resposta
  const senha = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
  const { error } = await createServiceClient().from('residencia_acessos').upsert({
    residencia_id: params.id, senha_hash: await bcrypt.hash(senha, 10), falhas: 0, bloqueado_ate: null, updated_at: new Date().toISOString(),
  })
  if (error) {
    console.error('[residencias/senha]', error)
    return NextResponse.json({ error: 'Não foi possível gerar a senha. Tente de novo.' }, { status: 500 })
  }
  return NextResponse.json({ senha })
}
