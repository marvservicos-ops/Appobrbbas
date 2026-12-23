-- ============================================================
-- Simulação de operação: dados que melhoram a conta de consumo e de
-- aquecimento da água. Todos opcionais: sem eles o app estima ou não mostra.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- Requer 2026_12_25_operacao_planta.sql.
-- ============================================================

alter table public.operacao_equipamentos
  add column if not exists consumo numeric check (consumo > 0);        -- kW elétricos a plena carga

alter table public.operacao_plantas
  add column if not exists volume_agua numeric check (volume_agua > 0), -- m³ de água gelada no circuito
  add column if not exists tarifa numeric check (tarifa > 0);           -- R$ por kWh

-- A API do Supabase passa a enxergar as colunas novas na hora
notify pgrst, 'reload schema';
