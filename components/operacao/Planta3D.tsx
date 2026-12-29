'use client'

import { useMemo } from 'react'
import Quadro3D, { type Estados3D } from '@/components/Quadro3D'
import { nomeEstado, num1, type Equip, type Leituras } from '@/lib/operacao/regras'

/** Desenho 3D da planta com a última leitura de cada máquina. */
export default function Planta3D({ path, equips, leituras, sel, onEscolher }: { path: string; equips: Equip[]; leituras: Leituras | null; sel: string | null; onEscolher: (chave: string) => void }) {
  const estados = useMemo(() => {
    const r: Estados3D = {}
    for (const e of equips) {
      const l = leituras?.[e.chave], t = l?.valores?.saida
      r[e.chave] = { nome: e.nome, ...(l && e.ativo ? { estado: l.estado, texto: l.estado === 'ligado' && t != null ? `${num1(t)} °C` : nomeEstado(l.estado, e.grupo).toLowerCase() } : {}) }
    }
    return r
  }, [equips, leituras])
  return <Quadro3D path={path} estados={estados} sel={sel} onEscolher={chave => { if (chave) onEscolher(chave) }} />
}
