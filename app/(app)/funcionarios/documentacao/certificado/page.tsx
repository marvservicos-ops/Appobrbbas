'use client'

// Configuração dos certificados de treinamento (NR): instrutor, CREA, empresa,
// local e a imagem da assinatura. O fundo e a logo ficam em /public/certificado.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { ArrowLeft, Loader2, Save, Trash2 } from 'lucide-react'
import Topbar from '@/components/Topbar'
import { createClient } from '@/lib/supabase/client'
import { useAccess } from '@/lib/useAccess'
import { mensagemErro } from '@/lib/erros'
import { BotoesAnexarEscanear } from '@/components/DocumentoAssinado'
import {
  BUCKET_DOCUMENTACAO, CERT_LOGO, CERT_PADRAO, carregarConfigCertificado, removerArquivoDocumentacao,
  salvarConfigCertificado, subirArquivoDocumentacao, type ConfigCertificado,
} from '@/lib/documentacao'

const CAMPOS: { k: keyof ConfigCertificado; rotulo: string; dica?: string }[] = [
  { k: 'instrutor_nome', rotulo: 'Instrutor (nome completo)' },
  { k: 'instrutor_qualificacao', rotulo: 'Qualificação', dica: 'Sai no texto: "ministrado pelo engenheiro de segurança do trabalho..."' },
  { k: 'instrutor_registro', rotulo: 'Registro profissional', dica: 'Ex.: CREA 2021108801' },
  { k: 'empresa_nome', rotulo: 'Nome da empresa no certificado' },
  { k: 'local', rotulo: 'Local padrão do treinamento', dica: 'Dá para trocar em cada turma.' },
  { k: 'cidade', rotulo: 'Cidade (linha da data)' },
]

export default function ConfigCertificadoPage() {
  const router = useRouter()
  const { isAdmin, loading: accessLoading } = useAccess()
  const [cfg, setCfg] = useState<ConfigCertificado | null>(null)
  const [assinaturaUrl, setAssinaturaUrl] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)

  useEffect(() => {
    if (!accessLoading && !isAdmin) router.replace('/obras')
  }, [isAdmin, accessLoading, router])

  useEffect(() => { carregarConfigCertificado().then(setCfg).catch(() => setCfg(CERT_PADRAO)) }, [])

  useEffect(() => {
    if (!cfg?.assinatura_path) { setAssinaturaUrl(null); return }
    createClient().storage.from(BUCKET_DOCUMENTACAO).createSignedUrl(cfg.assinatura_path, 600)
      .then(({ data }) => setAssinaturaUrl(data?.signedUrl ?? null))
  }, [cfg?.assinatura_path])

  async function enviarAssinatura(arquivos: File[]) {
    if (!cfg) return
    setEnviando(true); setErro('')
    try {
      const { path } = await subirArquivoDocumentacao('config', arquivos[0])
      const antigo = cfg.assinatura_path
      const novo = { ...cfg, assinatura_path: path }
      await salvarConfigCertificado(novo)
      setCfg(novo)
      await removerArquivoDocumentacao(antigo)
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Falha ao enviar a assinatura'))
    }
    setEnviando(false)
  }

  async function tirarAssinatura() {
    if (!cfg?.assinatura_path || !confirm('Remover a imagem da assinatura?')) return
    const antigo = cfg.assinatura_path
    const novo = { ...cfg, assinatura_path: null }
    try {
      await salvarConfigCertificado(novo)
      setCfg(novo)
      await removerArquivoDocumentacao(antigo)
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Falha ao remover'))
    }
  }

  async function salvar() {
    if (!cfg) return
    setSalvando(true); setErro(''); setOk(false)
    try { await salvarConfigCertificado(cfg); setOk(true) }
    catch (e) { setErro(mensagemErro(e as Error, 'Falha ao salvar')) }
    setSalvando(false)
  }

  return (
    <div>
      <Topbar />
      <div className="p-4 md:p-6 max-w-3xl">
        <Link href="/funcionarios/documentacao/tipos" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#0F172A] mb-3">
          <ArrowLeft size={15} /> Tipos de documento
        </Link>
        <h1 className="font-syne text-xl md:text-2xl font-bold text-[#0F172A]">Certificados de treinamento</h1>
        <p className="text-xs md:text-sm text-[#64748B] mt-0.5 mb-5">Dados do instrutor e assinatura usados em todos os certificados de NR. O texto de cada NR fica no tipo de documento.</p>

        {erro && <p className="text-sm text-[#EF4444] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2 mb-4">{erro}</p>}

        {!cfg ? (
          <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#4F7CFF]" /></div>
        ) : (
          <div className="space-y-4">
            <div className="card grid sm:grid-cols-2 gap-3">
              {CAMPOS.map(c => (
                <div key={c.k}>
                  <label className="text-xs font-medium text-[#64748B]">{c.rotulo}</label>
                  <input className="field mt-1" value={String(cfg[c.k] ?? '')} onChange={e => { setCfg({ ...cfg, [c.k]: e.target.value }); setOk(false) }} />
                  {c.dica && <p className="text-[11px] text-[#94A3B8] mt-1">{c.dica}</p>}
                </div>
              ))}
            </div>

            <div className="card space-y-3">
              <p className="text-sm font-semibold text-[#0F172A]">Assinatura do instrutor</p>
              <label className="flex items-center gap-2 text-sm text-[#374151]">
                <input type="checkbox" checked={cfg.usar_assinatura} onChange={e => { setCfg({ ...cfg, usar_assinatura: e.target.checked }); setOk(false) }} />
                Imprimir a assinatura no certificado (desmarque para assinar à caneta)
              </label>
              {assinaturaUrl ? (
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assinaturaUrl} alt="Assinatura" className="h-16 border border-[#E2E8F0] rounded-lg px-3 bg-white" />
                  <button onClick={tirarAssinatura} className="inline-flex items-center gap-1 text-xs text-[#EF4444] hover:underline"><Trash2 size={13} /> Remover</button>
                </div>
              ) : (
                <p className="text-xs text-[#94A3B8]">Nenhuma imagem. Envie um PNG com fundo transparente.</p>
              )}
              <BotoesAnexarEscanear tamanho="pequeno" aceita="image/png,image/*" enviando={enviando} onArquivos={enviarAssinatura} tituloScanner="Assinatura" />
            </div>

            <div className="card flex items-center gap-4">
              <Image src={CERT_LOGO} alt="Logo" width={64} height={64} />
              <p className="text-xs text-[#64748B]">O fundo e a logo do certificado vêm do modelo do Canva (pasta public/certificado do app).</p>
            </div>

            <div className="flex items-center justify-end gap-3">
              {ok && <span className="text-sm text-emerald-600">Salvo</span>}
              <button onClick={salvar} disabled={salvando} className="btn-primary">
                {salvando ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Salvar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
