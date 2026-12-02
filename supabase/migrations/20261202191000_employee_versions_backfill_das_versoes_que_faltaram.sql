-- US-0074 etapa B: cria as versões de funcionário que deixaram de ser gravadas e
-- recalcula o custo/hora dos projetos dessas pessoas.
--
-- Aplicação decidida pelo Victor em 02/12/2026, sem a conta Pulse Demo Consultoria
-- (50fe361a-0423-44aa-b95d-2603a5b4e80e). Muda custo de projeto de meses passados
-- (project_member_months, project_role_allocations, project_timesheets).
-- Depende de 20261202190000 (colunas de employee_versions).
--
-- De 15/07/2026 até 20261202190000 todo INSERT em employee_versions falhou (colunas
-- inexistentes). createVersion() fechava a versão vigente ANTES do INSERT, então cada
-- edição com marco financeiro deixou a linha do tempo sem versão vigente a partir da
-- data escolhida na tela — e calculate_employee_hourly_cost_for_month devolve 0 para
-- mês sem versão. Três situações, cada uma com a data mais fiel que o dado permite:
--
--   linha_do_tempo_fechada  a última versão tem effective_until e nada começa nele.
--                           Só createVersion() fecha versão, e ela sempre insere a
--                           seguinte: o effective_until é a data de vigência que a
--                           pessoa escolheu na tela. A nova versão começa nele.
--   sem_versao              cadastrada depois de 15/07 sem versão de abertura
--                           (createInitialVersion falhou). Começa na admissão.
--   ficha_divergente        versão aberta com custo/vínculo/jornada diferentes da
--                           ficha, sem data registrada da mudança (employees.updated_at
--                           é sobrescrito por updates em lote; não há log de edição de
--                           employees). Começa em 02/12/2026, sem reescrever o passado.
--                           Versões agendadas (effective_from > data de criação) ficam
--                           de fora: nelas quem está defasada é a ficha, não a versão.
--
-- Valores: os da ficha atual (employees), o melhor retrato disponível do estado que a
-- tela tentou gravar. total_benefits_cost/total_tools_cost ficam nulos, como em toda
-- versão aberta (soma ao vivo). Idempotente: rodar de novo não acha mais ninguém.

CREATE TEMP TABLE us0074_versoes_que_faltaram ON COMMIT DROP AS
WITH ultima AS (
  SELECT DISTINCT ON (ev.employee_id)
    ev.employee_id, ev.id, ev.effective_from, ev.effective_until, ev.created_at,
    ev.tipo_contratacao, ev.salario_mensal, ev.total_monthly_cost_estimated,
    ev.jornada_diaria, ev.jornada_mensal, ev.pro_labore, ev.bolsa_auxilio,
    ev.valor_contrato_pj, ev.dividendos
  FROM public.employee_versions ev
  ORDER BY ev.employee_id, ev.effective_from DESC, ev.created_at DESC
),
classificado AS (
  SELECT
    e.id AS employee_id,
    e.tenant_id,
    u.id AS versao_anterior_id,
    CASE
      WHEN u.id IS NULL THEN 'sem_versao'
      WHEN u.effective_until IS NOT NULL THEN 'linha_do_tempo_fechada'
      ELSE 'ficha_divergente'
    END AS motivo,
    CASE
      WHEN u.id IS NULL THEN e.data_admissao
      WHEN u.effective_until IS NOT NULL THEN u.effective_until
      ELSE DATE '2026-12-02'
    END AS effective_from,
    (u.id IS NULL AND e.created_at >= TIMESTAMPTZ '2026-07-15 00:00:00-03') AS sem_versao_pelo_bug,
    (u.effective_until IS NULL
      AND u.effective_from < DATE '2026-12-02'
      AND u.effective_from <= (u.created_at AT TIME ZONE 'America/Sao_Paulo')::date
      AND (e.tipo_contratacao IS DISTINCT FROM u.tipo_contratacao
        OR e.salario_mensal IS DISTINCT FROM u.salario_mensal
        OR e.total_monthly_cost_estimated IS DISTINCT FROM u.total_monthly_cost_estimated
        OR e.jornada_diaria IS DISTINCT FROM u.jornada_diaria
        OR e.jornada_mensal IS DISTINCT FROM u.jornada_mensal
        OR e.pro_labore IS DISTINCT FROM u.pro_labore
        OR e.bolsa_auxilio IS DISTINCT FROM COALESCE(u.bolsa_auxilio, e.bolsa_auxilio)
        OR e.valor_contrato_pj IS DISTINCT FROM COALESCE(u.valor_contrato_pj, e.valor_contrato_pj)
        OR e.dividendos IS DISTINCT FROM COALESCE(u.dividendos, e.dividendos))
    ) AS divergente
  FROM public.employees e
  LEFT JOIN ultima u ON u.employee_id = e.id
  -- Pulse Demo Consultoria fica de fora por decisão do Victor (02/12/2026).
  WHERE e.tenant_id <> '50fe361a-0423-44aa-b95d-2603a5b4e80e'
)
SELECT employee_id, tenant_id, versao_anterior_id, motivo, effective_from
FROM classificado
WHERE (motivo = 'sem_versao' AND sem_versao_pelo_bug)
   OR motivo = 'linha_do_tempo_fechada'
   OR (motivo = 'ficha_divergente' AND divergente);

-- ficha_divergente: fecha a versão aberta onde a nova começa.
UPDATE public.employee_versions ev
SET effective_until = f.effective_from
FROM us0074_versoes_que_faltaram f
WHERE f.motivo = 'ficha_divergente'
  AND ev.id = f.versao_anterior_id
  AND ev.effective_until IS NULL;

INSERT INTO public.employee_versions (
  employee_id, effective_from, effective_until,
  salario_mensal, salario_liquido, beneficios, encargos, fgts, inss_empresa,
  decimo_terceiro, ferias, pro_labore, jornada_mensal, jornada_diaria,
  tipo_contratacao, cargo, total_monthly_cost_estimated, bolsa_auxilio,
  total_benefits_cost, total_tools_cost,
  nome, telefone, cpf, data_nascimento, data_admissao, foto_url, system_role,
  is_gerente, pix_key_type, pix_key, bank_name, bank_account_type, bank_agency,
  bank_account, valor_contrato_pj, dividendos, total_annual_cost_estimated,
  breakdown_json
)
SELECT
  e.id, f.effective_from, NULL,
  COALESCE(e.salario_mensal, 0), COALESCE(e.salario_liquido, 0), COALESCE(e.beneficios, 0),
  COALESCE(e.encargos, 0), COALESCE(e.fgts, 0), COALESCE(e.inss_empresa, 0),
  COALESCE(e.decimo_terceiro, 0), COALESCE(e.ferias, 0), COALESCE(e.pro_labore, 0),
  COALESCE(e.jornada_mensal, 176), COALESCE(e.jornada_diaria, 8),
  COALESCE(e.tipo_contratacao, 'CLT'), e.cargo, e.total_monthly_cost_estimated, e.bolsa_auxilio,
  NULL, NULL,
  e.nome, e.telefone, e.cpf, e.data_nascimento, e.data_admissao, e.foto_url, e.system_role,
  e.is_gerente, e.pix_key_type, e.pix_key, e.bank_name, e.bank_account_type, e.bank_agency,
  e.bank_account, e.valor_contrato_pj, e.dividendos, e.total_annual_cost_estimated,
  e.breakdown_json
FROM us0074_versoes_que_faltaram f
JOIN public.employees e ON e.id = f.employee_id
-- Só onde nada cobre a data (versão de duração zero, [d, d), não cobre).
WHERE NOT EXISTS (
  SELECT 1 FROM public.employee_versions ev
  WHERE ev.employee_id = f.employee_id
    AND ev.effective_from <= f.effective_from
    AND (ev.effective_until IS NULL OR ev.effective_until > f.effective_from)
);

-- Custo/hora congelado nos projetos (mão de obra, alocação, horas lançadas).
SELECT public.recalculate_employee_cost_snapshots(f.employee_id)
FROM us0074_versoes_que_faltaram f;
