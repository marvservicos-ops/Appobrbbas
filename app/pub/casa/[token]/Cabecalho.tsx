export default function Cabecalho({ titulo, detalhe, acima }: { titulo: string; detalhe?: string; acima?: React.ReactNode }) {
  return (
    <header className="bg-[#0A1A2F] text-white">
      <div className="max-w-xl mx-auto px-4 pt-5 pb-6">
        <img src="/propostas/marca/MARV_assinatura-principal_negativa_justa.png" alt="MARV Engenharia de Climatização" className="h-6 w-auto mb-5" />
        {acima}
        <h1 className="text-2xl font-bold leading-tight">{titulo}</h1>
        {detalhe && <p className="text-sm text-[#D5DAE0] mt-1">{detalhe}</p>}
      </div>
    </header>
  )
}
