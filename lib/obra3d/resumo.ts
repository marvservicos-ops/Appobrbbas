// "Resumo do dia": transforma as marcações do 3D em texto para colar no RDO,
// que é feito fora do app (Diário de Obra).
import type { Historico, Interferencia, Peca } from './etapas'

export type HistoricoPeca = Historico & { peca_id: string }
type PecaResumo = Pick<Peca, 'id' | 'modelo_id' | 'servico' | 'nome' | 'etapas' | 'interferencia' | 'ativa' | 'ordem'>

const minuscula = (s: string) => (/^[A-ZÀ-Ú][a-zà-ú]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)
const dia = (d: string) => d.split('-').reverse().join('/')

// Só os nomes que a MARV usa; o que não está aqui sai como "Nome (3 peças)"
const PLURAIS: [RegExp, string][] = [
  [/^duto flexível/i, 'dutos flexíveis'], [/^difusor rotacional/i, 'difusores rotacionais'], [/^placa de piso perfurada/i, 'placas de piso perfuradas'],
  [/^caixa ventiladora/i, 'caixas ventiladoras'], [/^duto(?= )/i, 'dutos'], [/^difusor(?=[ ,]|$)/i, 'difusores'], [/^grelha(?= |$)/i, 'grelhas'],
  [/^sensor(?= |$)/i, 'sensores'], [/^damper(?= |$)/i, 'dampers'], [/^self(?= |$)/i, 'selfs'],
]
function plural(nome: string) {
  const p = PLURAIS.find(([r]) => r.test(nome))
  return p ? nome.replace(p[0], p[1]) : null
}
// "Limpa e guardada" vira "limpas e guardadas"; "Vazão ajustada" não muda, porque fala da vazão
const etapaPlural = (e: string) =>
  /^([a-zà-ú]+[ai]d|limp)[oa](?=\s|$)/i.test(e) ? e.replace(/(^|\se\s)([a-zà-ú]+[ai]d|limp)([oa])(?=\s|$)/gi, '$1$2$3s') : e

function junta(l: string[]) {
  if (l.length < 2) return l[0] ?? ''
  const fim = l[l.length - 1]
  return l.slice(0, -1).join(', ') + (/ e /.test(fim) ? ', ' : ' e ') + fim
}

function textoInterferencia(p: PecaResumo, x: Interferencia | null, motivo: string) {
  let t = `${p.nome}: ${minuscula(motivo)}`
  if (x?.motivo !== motivo) return t
  if (x.detalhe) t += `. ${x.detalhe.trim().replace(/\.$/, '')}`
  if (x.responsavel) t += `. Quem resolve: ${x.responsavel.trim()}`
  if (x.prazo) t += `${x.responsavel ? ', até' : '. Prazo:'} ${dia(x.prazo)}`
  return t
}

/**
 * `historico` são os registros do dia, do mais antigo para o mais novo.
 * `modelos` são os pavimentos: com mais de um, o texto sai separado por pavimento.
 */
export function resumoDoDia(data: string, modelos: { id: string; nome: string }[], pecas: PecaResumo[], historico: HistoricoPeca[]) {
  const porPeca = new Map<string, HistoricoPeca[]>()
  for (const h of historico) porPeca.set(h.peca_id, [...(porPeca.get(h.peca_id) ?? []), h])
  const partes: string[] = []
  let desfeitas = 0, etapas = 0, interferencias = 0

  for (const m of modelos) {
    const grupos = new Map<string, { nome: string; feitas: string[]; n: number }>(), abertas: string[] = [], resolvidas: string[] = []
    for (const p of pecas.filter(x => x.modelo_id === m.id && x.ativa).sort((a, b) => a.ordem - b.ordem)) {
      const l = porPeca.get(p.id)
      if (!l) continue
      const feitas: string[] = []
      for (const nome of p.etapas) {
        const e = l.filter(h => h.tipo === 'etapa' && h.detalhe === nome)
        if (!e.length) continue
        // marcou e desmarcou no mesmo dia = nada aconteceu
        const marcou = (h: HistoricoPeca) => (h.para ?? 0) > (h.de ?? 0)
        const antes = !marcou(e[0]), depois = marcou(e[e.length - 1])
        if (!antes && depois) feitas.push(nome)
        else if (antes && !depois) desfeitas++
      }
      if (feitas.length) {
        const k = [p.servico, p.nome, ...feitas].join('|'), g = grupos.get(k)
        etapas += feitas.length
        if (g) g.n++
        else grupos.set(k, { nome: p.nome, feitas, n: 1 })
      }
      const x = l.filter(h => h.tipo === 'interferencia').pop()?.detalhe?.match(/^(Marcada|Alterada|Resolvida): ([\s\S]*)$/)
      if (x) {
        interferencias++
        if (x[1] === 'Resolvida') resolvidas.push(`${p.nome}: ${minuscula(x[2])}`)
        else abertas.push(textoInterferencia(p, p.interferencia, x[2]))
      }
    }
    const linhas = Array.from(grupos.values()).map(({ nome, feitas, n }) => {
      const pl = n > 1 ? plural(nome) : null
      return pl ? `${n} ${pl}: ${junta(feitas.map(e => minuscula(etapaPlural(e))))}` : `${nome}${n > 1 ? ` (${n} peças)` : ''}: ${junta(feitas.map(minuscula))}`
    })
    const blocos = ([['', linhas], ['Interferências', abertas], ['Interferências resolvidas', resolvidas]] as [string, string[]][])
      .filter(b => b[1].length).map(([t, l]) => (t ? t + '\n' : '') + l.map(s => `- ${s}`).join('\n'))
    if (blocos.length) partes.push((modelos.length > 1 ? m.nome + '\n' : '') + blocos.join('\n\n'))
  }
  return { texto: partes.length ? `Atividades de ${dia(data)}\n${modelos.length > 1 ? '\n' : ''}${partes.join('\n\n')}` : '', etapas, interferencias, desfeitas }
}
