// Faixa marinho do topo. O conteúdo seguinte sobe por cima dela (-mt-24 no main).
export default function Cabecalho({ titulo, detalhe, acima }: { titulo: string; detalhe?: string; acima?: React.ReactNode }) {
  return (
    <header className="bg-[#0A1A2F] text-white">
      <div className="max-w-5xl mx-auto px-4 pt-5 pb-[120px]">
        <img src="/propostas/marca/MARV_assinatura-principal_negativa_justa.png" alt="MARV Engenharia de Climatização" className="h-6 w-auto mb-6" />
        {acima}
        <h1 className="text-[28px] sm:text-4xl font-bold leading-tight tracking-tight">{titulo}</h1>
        {detalhe && <p className="text-[15px] text-[#D5DAE0] mt-1.5 leading-snug">{detalhe}</p>}
      </div>
    </header>
  )
}
