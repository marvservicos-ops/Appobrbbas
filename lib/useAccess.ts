'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { AppProfile } from '@/lib/access'

// Um único carregamento do perfil para a página inteira: vários componentes
// (cards, modais) chamam useAccess e não devem disparar uma consulta cada.
let perfilCache: Promise<AppProfile | null> | null = null
let ouvindoAuth = false

function carregarPerfil(): Promise<AppProfile | null> {
  if (perfilCache) return perfilCache
  const supabase = createClient()
  if (!ouvindoAuth) {
    ouvindoAuth = true
    // Trocou de usuário (login/logout): esquece o perfil guardado
    supabase.auth.onAuthStateChange(evento => {
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') perfilCache = null
    })
  }
  perfilCache = (async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return null
    const { data } = await supabase
      .from('app_profiles')
      .select('id,email,nome,cargo,role,permissions,active')
      .eq('id', user.id)
      .maybeSingle()
    return data as AppProfile | null
  })()
  // Em caso de erro, não guarda a falha: a próxima chamada tenta de novo
  perfilCache.catch(() => { perfilCache = null })
  return perfilCache
}

export function useAccess() {
  const [profile, setProfile] = useState<AppProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    carregarPerfil()
      .then(p => { if (active) setProfile(p) })
      .catch(() => { if (active) setProfile(null) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const isAdmin = profile?.active === true && profile.role === 'admin'
  const can = (permission: string) => Boolean(profile?.active && (isAdmin || profile.permissions?.includes(permission)))
  // Valores de receita (contrato, medições, faturado, preço de venda, receita
  // mensal de manutenção) são só para administradores.
  const veReceita = isAdmin
  return { profile, loading, isAdmin, can, veReceita }
}
