import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { carregarCasa, conferirSenha } from '@/lib/residenciasServidor'
import { conferirServico, hojeBrasilia } from '@/lib/residencias'

// O cliente registra, corrige ou exclui serviço, sempre com a senha da casa.
// Ele só mexe no que ele mesmo registrou; o que a MARV lançou fica como está.
export async function POST(req: Request, { params }: { params: { token: string } }) {
  const corpo = await req.json().catch(() => null)
  const erro = (texto: string, status = 400) => NextResponse.json({ error: texto }, { status })
  if (!corpo || typeof corpo !== 'object') return erro('Pedido inválido.')

  const casa = await carregarCasa(params.token)
  if (!casa) return erro('Link inválido.', 404)
  const senha = await conferirSenha(casa.id, corpo.senha)
  if (!senha.ok) return erro(senha.erro, senha.status)

  // Excluir o que registrou continua livre; para criar ou corrigir, precisa do termo
  if (casa.faltaTermo && corpo.acao !== 'excluir') return erro('Antes de registrar, aceite o termo de uso e privacidade no topo da página.', 403)

  const tabela = createServiceClient().from('residencia_servicos')
  const servico = casa.servicos.find(s => s.id === corpo.id && s.registrado_por === 'cliente')
  if (corpo.acao !== 'criar' && !servico) return erro('Este serviço não pode ser alterado por aqui.', 403)

  let resultado
  if (corpo.acao === 'excluir') {
    resultado = await tabela.delete().eq('id', servico!.id)
  } else if (corpo.acao === 'criar' || corpo.acao === 'editar') {
    const r = conferirServico(corpo, hojeBrasilia())
    if ('erro' in r) return erro(r.erro)
    if (corpo.acao === 'editar') {
      resultado = await tabela.update(r.dados).eq('id', servico!.id)
    } else {
      const pedidos = Array.isArray(corpo.aparelhos) ? corpo.aparelhos : []
      const ids = casa.aparelhos.filter(a => pedidos.includes(a.id)).map(a => a.id)
      if (!ids.length) return erro('Marque pelo menos um aparelho.')
      resultado = await tabela.insert(ids.map(aparelho_id => ({ ...r.dados, aparelho_id, registrado_por: 'cliente' })))
    }
  } else return erro('Pedido inválido.')

  if (resultado.error) {
    console.error('[pub/casa/servicos]', resultado.error)
    return erro('Não foi possível salvar. Tente de novo.', 500)
  }
  return NextResponse.json({ ok: true })
}
