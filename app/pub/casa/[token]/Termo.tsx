'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileCheck } from 'lucide-react'
import { FRASE_ACEITE, VERSAO_TERMO } from '@/lib/termoResidencias'

// Aparece enquanto a versão atual do termo não foi aceita. Ver a página não depende disso; registrar serviço, sim.
export default function Termo({ token }: { token: string }) {
  const router = useRouter()
  const [nome, setNome] = useState('')
  const [senha, setSenha] = useState('')
  const [li, setLi] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  async function aceitar(e: React.FormEvent) {
    e.preventDefault()
    if (nome.trim().length < 3) { setErro('Escreva seu nome completo.'); return }
    if (!li) { setErro('Marque que leu e aceita o termo.'); return }
    if (senha.length !== 6) { setErro('Digite a senha de 6 números.'); return }
    setErro(''); setOcupado(true)
    const res = await fetch(`/pub/casa/${token}/aceite`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome, senha, versao: VERSAO_TERMO }) }).catch(() => null)
    const r = await res?.json().catch(() => null)
    setOcupado(false)
    if (!res?.ok) { setErro(r?.error ?? 'Sem conexão. Verifique a internet e tente de novo.'); return }
    router.refresh()
  }

  return (
    <details className="bg-white rounded-2xl mb-4 group">
      <summary className="flex items-center gap-3 p-4 min-h-14 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <FileCheck size={22} className="shrink-0 text-[#2C5A8A]" aria-hidden="true" />
        <span className="flex-1 text-[15px] leading-snug">Para registrar serviços aqui, aceite o termo de uso e privacidade.</span>
        <span className="text-sm font-semibold text-[#2C5A8A] group-open:hidden">Aceitar</span>
      </summary>
      <form onSubmit={aceitar} className="px-4 pb-5 grid gap-4 max-w-md">
        <a href={`/pub/casa/${token}/termo`} target="_blank" rel="noopener" className="text-sm font-semibold text-[#2C5A8A] underline min-h-11 inline-flex items-center">Ler o termo completo</a>
        <div>
          <label htmlFor="tm-nome" className="block text-sm font-medium mb-1.5">Seu nome completo</label>
          <input id="tm-nome" className="field" autoComplete="name" maxLength={120} value={nome} onChange={e => setNome(e.target.value)} />
        </div>
        <div>
          <label htmlFor="tm-senha" className="block text-sm font-medium mb-1.5">Senha da casa (6 números, entregue pela MARV)</label>
          <input id="tm-senha" className="field" inputMode="numeric" autoComplete="off" maxLength={6} value={senha} onChange={e => setSenha(e.target.value.replace(/\D/g, ''))} />
        </div>
        <label className="flex items-center gap-3 min-h-11 text-sm">
          <input type="checkbox" className="w-5 h-5 shrink-0 accent-[#2C5A8A]" checked={li} onChange={e => setLi(e.target.checked)} />
          {FRASE_ACEITE}
        </label>
        {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
        <button disabled={ocupado} className="min-h-12 rounded-xl bg-[#0A1A2F] hover:bg-[#11243E] text-white text-sm font-semibold disabled:opacity-50">{ocupado ? 'Registrando...' : 'Aceitar'}</button>
      </form>
    </details>
  )
}
