import { createServiceClient } from '@/lib/supabase/service'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import { FileText } from 'lucide-react'
import { corTipo } from '@/components/manutencao/tiposEquipamento'

function competenciaLabel(c: string) {
  const [ano, mes] = c.split('-')
  const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
  return `${meses[parseInt(mes) - 1]}/${ano}`
}

// Ficha aberta pelo QR, sem login. As tabelas de manutenção só têm policy para
// autenticados, então a leitura é feita no servidor com o service client,
// buscando só o que aparece na tela (sem custo de corretiva, nº de série etc.).
export default async function PubEquipamentoPage({ params }: { params: { equipId: string } }) {
  const sb = createServiceClient()

  const [{ data: equip }, { data: dados }, { data: historico }] = await Promise.all([
    sb.from('equipamentos').select('id, nome, tipo, foto_url, manual_url, manual_nome, contrato:contratos_manutencao(empresa:empresas(razao_social, apelido))').eq('id', params.equipId).single(),
    sb.from('equipamento_dados').select('id, valor, campo:campos_tecnicos(nome, unidade)').eq('equipamento_id', params.equipId),
    sb.from('manutencao_historico').select('id, competencia, preventiva_feita, corretiva, corretiva_descricao').eq('equipamento_id', params.equipId).order('competencia', { ascending: false }).limit(12),
  ])

  if (!equip) notFound()
  // Nº de série não aparece na ficha pública, nem o da unidade externa
  const tecnicos = ((dados ?? []) as any[]).filter(d => d.campo?.nome !== 'Série da unidade externa')

  const empresa = (equip as any).contrato?.empresa
  const nomeEmpresa = empresa?.apelido ?? empresa?.razao_social ?? ''

  const cor = corTipo((equip as any).tipo).hex

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', background: '#F8FAFC', minHeight: '100vh', padding: '0 0 40px' }}>
      {/* Header */}
      <div style={{ background: '#fff', borderBottom: '1px solid #E2E8F0', padding: '20px 24px' }}>
        <div style={{ maxWidth: 480, margin: '0 auto' }}>
          <img src="/marv-assinatura-compacta.svg" alt="MARV" style={{ height: 26, width: 'auto', display: 'block', marginBottom: 14 }} />
          <p style={{ fontSize: 11, color: '#94A3B8', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: 1 }}>
            {nomeEmpresa || 'MARV Gestão'}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
              background: cor + '20', color: cor,
            }}>{(equip as any).tipo}</span>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#0A1A2F' }}>{(equip as any).nome}</h1>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 480, margin: '0 auto', padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Foto */}
        {(equip as any).foto_url && (
          <div style={{ position: 'relative', width: '100%', height: 220, borderRadius: 16, overflow: 'hidden', boxShadow: '0 1px 4px #0001' }}>
            <Image src={(equip as any).foto_url} alt={(equip as any).nome} fill sizes="480px" style={{ objectFit: 'cover' }} />
          </div>
        )}

        {/* Manual de instruções */}
        {(equip as any).manual_url && (
          <a href={(equip as any).manual_url} target="_blank" rel="noopener noreferrer"
            style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', borderRadius: 16, padding: '14px 20px', boxShadow: '0 1px 4px #0001', color: '#2C5A8A', textDecoration: 'none', fontSize: 14, fontWeight: 600 }}>
            <FileText size={16} /> {(equip as any).manual_nome || 'Ver manual de instruções (PDF)'}
          </a>
        )}

        {/* Dados técnicos */}
        {tecnicos.length > 0 && (
          <div style={{ background: '#fff', borderRadius: 16, padding: '16px 20px', boxShadow: '0 1px 4px #0001' }}>
            <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#0A1A2F' }}>Dados Técnicos</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
              {tecnicos.map((d: any) => (
                <div key={d.id}>
                  <p style={{ margin: 0, fontSize: 11, color: '#94A3B8' }}>
                    {d.campo?.nome}{d.campo?.unidade ? ` (${d.campo.unidade})` : ''}
                  </p>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#0A1A2F' }}>{d.valor || '—'}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Histórico */}
        {historico && historico.length > 0 && (
          <div style={{ background: '#fff', borderRadius: 16, padding: '16px 20px', boxShadow: '0 1px 4px #0001' }}>
            <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#0A1A2F' }}>Histórico de Manutenções</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(historico as any[]).map((h: any) => (
                <div key={h.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', border: '1px solid #F1F5F9', borderRadius: 10 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 1 }}>
                    {h.preventiva_feita
                      ? <span style={{ color: '#10B981', fontSize: 16 }}>✓</span>
                      : <span style={{ color: '#94A3B8', fontSize: 16 }}>○</span>}
                    {h.corretiva && <span style={{ color: '#EF4444', fontSize: 13 }}>⚠</span>}
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: '#0A1A2F' }}>{competenciaLabel(h.competencia)}</p>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{
                        fontSize: 11, fontWeight: 600, padding: '2px 6px', borderRadius: 999,
                        background: h.preventiva_feita ? '#D1FAE5' : '#F1F5F9',
                        color: h.preventiva_feita ? '#059669' : '#94A3B8',
                      }}>Prev. {h.preventiva_feita ? 'feita' : 'não feita'}</span>
                      {h.corretiva && (
                        <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 6px', borderRadius: 999, background: '#FEE2E2', color: '#DC2626' }}>
                          Corretiva
                        </span>
                      )}
                    </div>
                    {h.corretiva_descricao && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748B' }}>{h.corretiva_descricao}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <p style={{ textAlign: 'center', fontSize: 11, color: '#5A6573', margin: 0 }}>MARV — Engenharia de Climatização · {new Date().getFullYear()}</p>
      </div>
    </div>
  )
}
