import { redirect } from 'next/navigation'
import { getCurrentProfile } from '@/lib/access'

// Propostas comerciais mostram valores de venda (receita): só administradores.
// O banco reforça com RLS (public.is_admin()) na tabela e no bucket de anexos.
export default async function PropostasLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile()
  if (!profile?.active || profile.role !== 'admin') redirect('/obras')
  return <>{children}</>
}
