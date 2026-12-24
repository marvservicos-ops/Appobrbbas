// PDF do relatório diário da operação, com a sessão de quem pediu.
import { NextRequest, NextResponse } from 'next/server'
import { exigirUsuarioAtivo } from '@/lib/apiAuth'
import { gerarPdfsDeUrls } from '@/lib/pdf'
import { ehUuid } from '@/lib/operacao/servidor'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const auth = await exigirUsuarioAtivo()
  if (!auth.ok) return auth.resposta
  const planta = req.nextUrl.searchParams.get('planta'), dia = req.nextUrl.searchParams.get('dia') ?? ''
  if (!ehUuid(planta) || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return NextResponse.json({ error: 'Escolha a planta e o dia.' }, { status: 400 })
  try {
    const [pdf] = await gerarPdfsDeUrls([`${req.nextUrl.origin}/print/operacao/${planta}?dia=${dia}`], {
      cookies: req.cookies.getAll().map(c => ({ name: c.name, value: c.value })), seletorPronto: '.no-print',
    })
    return new NextResponse(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[operacao/resumo] falha ao gerar PDF', e)
    return NextResponse.json({ error: 'Não foi possível gerar o PDF agora.' }, { status: 500 })
  }
}
