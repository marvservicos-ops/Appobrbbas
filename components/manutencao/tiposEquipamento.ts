// Categorias de equipamento: sugestões do formulário e cor da etiqueta. O campo aceita texto livre;
// categoria nova entra aqui em vez de cair em "Outro". Fica em components/ porque o Tailwind não lê lib/.
export const TIPOS_EQUIP = [
  'Split', 'Cassete', 'Piso-teto', 'Built-in', 'Janela',
  'VRF', 'Hi-wall VRF', 'Cassete VRF', 'Piso-teto VRF', 'Built-in VRF', 'Condensadora VRF',
  'Chiller', 'Fan Coil', 'Condensadora', 'Câmara de resfriados', 'Câmara de congelados', 'Outro',
]

const CORES: Record<string, { classe: string; hex: string }> = {
  Split: { classe: 'bg-[#EEF2FF] text-[#4F7CFF]', hex: '#4F7CFF' },
  Cassete: { classe: 'bg-[#D1FAE5] text-[#059669]', hex: '#059669' },
  VRF: { classe: 'bg-[#FEF3C7] text-[#D97706]', hex: '#D97706' },
  Janela: { classe: 'bg-[#FCE7F3] text-[#DB2777]', hex: '#DB2777' },
  'Piso-teto': { classe: 'bg-[#E0E7FF] text-[#4338CA]', hex: '#4338CA' },
  'Built-in': { classe: 'bg-[#FAE8FF] text-[#A21CAF]', hex: '#A21CAF' },
  Câmara: { classe: 'bg-[#E0F2FE] text-[#0369A1]', hex: '#0369A1' },
  Outro: { classe: 'bg-[#F1F5F9] text-[#64748B]', hex: '#64748B' },
}

/** Tudo que é do VRF tem a mesma cor, e as câmaras também. */
export function corTipo(tipo: string | null | undefined) {
  const t = tipo ?? ''
  return CORES[t] ?? (/\bVRF$/.test(t) ? CORES.VRF : t.startsWith('Câmara') ? CORES.Câmara : CORES.Outro)
}
