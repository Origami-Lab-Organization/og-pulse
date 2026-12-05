-- US-0098 — Alertas de renovação configurados pelo admin (aprovada por Victor Couto em 05/12/2026).
--
-- O prazo da renovação deixa de ser os 45 dias fixos do código (US-0043) e passa a vir de uma regra por
-- linha de serviço, com o serviço podendo ter regra própria por cima (decisão 4). O prazo decide quando o
-- projeto entra na janela da renovação: a pendência no card, o bloco na Visão Geral e a decisão no banco.
-- E sai uma notificação no sino, uma vez por projeto, pelo aviso novo "Renovação do projeto" da tabela de
-- avisos da conta (US-0073).
--
-- O QUE MUDA
--   1. `regras_de_renovacao` (tenant, linha OU serviço, ligada, dias). Sem linha gravada vale o padrão, como
--      em `alertas_da_conta`: linha marcada Projetos ligada com 45 dias, Governo e Fomento desligadas; o
--      serviço sem linha gravada segue a linha. Assim a conta de hoje e a conta nova nascem iguais a hoje
--      (cenário 1, decisão 5) sem carga de dados. RLS: lê quem é da conta (o card e a Visão Geral precisam
--      do prazo); grava só `configuracao:editar`, e só linha e serviço da própria conta.
--   2. `prazo_da_renovacao_do_servico(tenant, service_line)`: o prazo pelo catálogo, ou nulo (desligado).
--      Projeto sem serviço do catálogo, ou com a chave antiga de antes do catálogo, segue os 45 dias.
--      `prazo_da_renovacao(projeto)`: o prazo do projeto, ou nulo quando ele está fora da renovação (sem
--      cliente, contínuo, interno, produto interno, sem data de fim ou com a regra desligada). É a regra de
--      renovação, SEPARADA de `projeto_no_encerramento_com_renovacao`, que continua decidindo os
--      entregáveis e a conclusão (só linha Projetos, cenário 5). A mesma regra está no app em
--      `src/lib/renovacao.ts`.
--   3. `decidir_renovacao` passa a usar a regra nova: recusa o projeto com a regra desligada (cenário 4) e
--      antes de a janela abrir (data de fim − prazo, no fuso da conta). Recriada da produção; só a conferência
--      da regra muda, e vai para `exigir_janela_da_renovacao`.
--   4. O aviso `renovacao_do_projeto` em `alertas_da_conta` (padrão: ligado às 08:00, para o GP do projeto),
--      rodado pelo cron de 15 minutos da US-0073 (`enviar_alertas_da_conta` → `rodar_alerta` →
--      `avisar_renovacao_dos_projetos`). `renovacoes_avisadas` registra quem já foi avisado: uma vez por
--      projeto (cenário 6). Não avisa renovação decidida, concluído nem cancelado (cenário 8). O projeto que
--      entra no prazo porque o prazo aumentou é avisado na rodada seguinte (cenário 9).
--   5. Na subida, os projetos que já estão no prazo ficam marcados como avisados (`na_subida`), sem
--      notificação retroativa (cenário 10).
--
-- EXPANDIR E CONTRAIR (ADR-0026). Só acrescenta: o front de hoje continua com os 45 dias fixos, que são
-- exatamente o padrão; a RPC `alertas_efetivos_da_conta` devolve um aviso a mais, que o front de hoje
-- descarta (`emOrdem` filtra o que ele não conhece). Nada é removido.
--
-- Funções definer novas e recriadas: `search_path = ''`, capacidade conferida dentro, sem PUBLIC/anon; as
-- internas (cron, regra) sem `authenticated`.
--
-- Rollback: supabase/rollback/20261205100000_alertas_de_renovacao_rollback.sql
-- Ensaio:   supabase/tests/us-0098-alertas-de-renovacao.sql

-- 1. A regra por linha e por serviço --------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.regras_de_renovacao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  service_line_id uuid REFERENCES public.service_lines(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.services(id) ON DELETE CASCADE,
  ligada boolean NOT NULL,
  dias integer CHECK (dias BETWEEN 1 AND 365),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid(),
  CONSTRAINT regras_de_renovacao_linha_ou_servico CHECK ((service_line_id IS NULL) <> (service_id IS NULL)),
  CONSTRAINT regras_de_renovacao_ligada_com_prazo CHECK (NOT ligada OR dias IS NOT NULL),
  CONSTRAINT regras_de_renovacao_uma_por_linha UNIQUE (tenant_id, service_line_id),
  CONSTRAINT regras_de_renovacao_uma_por_servico UNIQUE (tenant_id, service_id)
);

COMMENT ON TABLE public.regras_de_renovacao IS
  'US-0098: prazo da renovação por linha de serviço ou por serviço (por cima da linha). Sem linha gravada: linha Projetos ligada com 45 dias, Governo e Fomento desligadas, serviço segue a linha.';
COMMENT ON COLUMN public.regras_de_renovacao.dias IS 'Dias antes da data de fim em que o projeto entra na janela da renovação.';

ALTER TABLE public.regras_de_renovacao ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS regras_de_renovacao_ler ON public.regras_de_renovacao;
CREATE POLICY regras_de_renovacao_ler ON public.regras_de_renovacao
  FOR SELECT TO authenticated
  USING (public.user_belongs_to_tenant(auth.uid(), tenant_id));

-- Grava só quem tem configuracao:editar, e só linha e serviço da própria conta.
DROP POLICY IF EXISTS regras_de_renovacao_gravar ON public.regras_de_renovacao;
CREATE POLICY regras_de_renovacao_gravar ON public.regras_de_renovacao
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_capability(auth.uid(), tenant_id, 'configuracao:editar')
    AND (service_line_id IS NULL OR EXISTS (
      SELECT 1 FROM public.service_lines l WHERE l.id = service_line_id AND l.tenant_id = regras_de_renovacao.tenant_id))
    AND (service_id IS NULL OR EXISTS (
      SELECT 1 FROM public.services s WHERE s.id = service_id AND s.tenant_id = regras_de_renovacao.tenant_id))
  );

DROP POLICY IF EXISTS regras_de_renovacao_alterar ON public.regras_de_renovacao;
CREATE POLICY regras_de_renovacao_alterar ON public.regras_de_renovacao
  FOR UPDATE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'))
  WITH CHECK (
    public.has_capability(auth.uid(), tenant_id, 'configuracao:editar')
    AND (service_line_id IS NULL OR EXISTS (
      SELECT 1 FROM public.service_lines l WHERE l.id = service_line_id AND l.tenant_id = regras_de_renovacao.tenant_id))
    AND (service_id IS NULL OR EXISTS (
      SELECT 1 FROM public.services s WHERE s.id = service_id AND s.tenant_id = regras_de_renovacao.tenant_id))
  );

DROP POLICY IF EXISTS regras_de_renovacao_apagar ON public.regras_de_renovacao;
CREATE POLICY regras_de_renovacao_apagar ON public.regras_de_renovacao
  FOR DELETE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

REVOKE ALL ON public.regras_de_renovacao FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.regras_de_renovacao TO authenticated;

-- 2. O prazo e a regra de renovação ---------------------------------------------------------------------

-- O prazo pelo catálogo: o serviço com regra própria, senão a linha (gravada ou o padrão pela marca). Sem
-- serviço do catálogo (nulo ou chave antiga), os 45 dias de hoje (decisão 5). Nulo = desligado.
CREATE OR REPLACE FUNCTION public.prazo_da_renovacao_do_servico(p_tenant_id uuid, p_service_line text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
           WHEN s.id IS NULL THEN 45
           WHEN rs.id IS NOT NULL THEN CASE WHEN rs.ligada THEN rs.dias END
           WHEN rl.id IS NOT NULL THEN CASE WHEN rl.ligada THEN rl.dias END
           WHEN coalesce(l.portfolio, 'projetos') = 'projetos' THEN 45
           ELSE NULL
         END
    FROM (SELECT 1) AS um
    LEFT JOIN public.services s ON s.id::text = p_service_line AND s.tenant_id = p_tenant_id
    LEFT JOIN public.service_lines l ON l.id = s.service_line_id
    LEFT JOIN public.regras_de_renovacao rs ON rs.tenant_id = p_tenant_id AND rs.service_id = s.id
    LEFT JOIN public.regras_de_renovacao rl ON rl.tenant_id = p_tenant_id AND rl.service_line_id = l.id
$$;

COMMENT ON FUNCTION public.prazo_da_renovacao_do_servico(uuid, text) IS
  'US-0098: dias antes do fim em que a renovação abre, pelo catálogo (serviço por cima da linha; sem serviço do catálogo, 45). Nulo = desligada. Espelho: src/lib/renovacao.ts.';

-- A regra de renovação: o prazo do projeto de cliente com data de fim, ou nulo (fora da renovação).
-- Separada de `projeto_no_encerramento_com_renovacao`, que segue valendo para os entregáveis e a conclusão.
CREATE OR REPLACE FUNCTION public.prazo_da_renovacao(p_project_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.prazo_da_renovacao_do_servico(p.tenant_id, p.service_line)
    FROM public.projects p
   WHERE p.id = p_project_id
     AND p.is_billable
     AND NOT p.is_internal_product
     AND p.client_id IS NOT NULL
     AND NOT p.is_continuous
     AND p.end_date IS NOT NULL
$$;

COMMENT ON FUNCTION public.prazo_da_renovacao(uuid) IS
  'US-0098: o prazo da renovação do projeto (dias antes do fim), ou nulo quando ele está fora da renovação. Os entregáveis seguem em projeto_no_encerramento_com_renovacao.';

REVOKE ALL ON FUNCTION public.prazo_da_renovacao_do_servico(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prazo_da_renovacao(uuid) FROM PUBLIC, anon, authenticated;

-- Os projetos da conta no prazo da renovação hoje: em Entrega de Valor ou Encerramento, em andamento
-- (nem concluído nem cancelado) e com a janela aberta. `decidida`: com decisão que vale (não desfeita).
CREATE OR REPLACE FUNCTION public.projetos_no_prazo_da_renovacao(p_tenant_id uuid, p_hoje date)
RETURNS TABLE (id uuid, name text, end_date date, manager_id uuid, decidida boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.id, p.name, p.end_date, p.manager_id,
         EXISTS (SELECT 1 FROM public.project_renovacoes r WHERE r.project_id = p.id AND r.desfeita_em IS NULL)
    FROM public.projects p
   WHERE p.tenant_id = p_tenant_id
     AND p.portfolio_stage IN ('value_delivery', 'results_presentation', 'learning_case')
     AND public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at)
     AND p.end_date - public.prazo_da_renovacao(p.id) <= p_hoje
$$;

REVOKE ALL ON FUNCTION public.projetos_no_prazo_da_renovacao(uuid, date) FROM PUBLIC, anon, authenticated;

-- 3. A decisão no banco usa a regra nova ------------------------------------------------------------------

-- Recusa decidir fora da renovação (regra desligada, cenário 4), fora do andamento e antes de a janela
-- abrir. Chamada só por `decidir_renovacao` (definer), com o projeto já travado.
CREATE OR REPLACE FUNCTION public.exigir_janela_da_renovacao(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_prazo integer := public.prazo_da_renovacao(p_project_id);
  v_fase text;
  v_cancelado timestamptz;
  v_abre date;
  v_hoje date;
BEGIN
  IF v_prazo IS NULL THEN
    RAISE EXCEPTION 'A renovação não vale para este projeto: ela é de projeto de cliente com data de fim e com a renovação ligada para o serviço em Configurações › Alertas.'
      USING ERRCODE = 'PU001';
  END IF;
  SELECT p.portfolio_stage, p.cancelled_at, p.end_date - v_prazo,
         (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date
    INTO v_fase, v_cancelado, v_abre, v_hoje
    FROM public.projects p
    JOIN public.tenants t ON t.id = p.tenant_id
   WHERE p.id = p_project_id;
  -- US-0095: em andamento (nem concluído nem cancelado) e fora do Planejamento.
  IF v_fase = 'planning' OR NOT public.projeto_em_andamento(v_fase, v_cancelado) THEN
    RAISE EXCEPTION 'A renovação se decide com o projeto em andamento.' USING ERRCODE = 'PU001';
  END IF;
  IF v_abre > v_hoje THEN
    RAISE EXCEPTION 'A renovação deste projeto se decide a partir de %.', to_char(v_abre, 'DD/MM/YYYY') USING ERRCODE = 'PU001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.exigir_janela_da_renovacao(uuid) FROM PUBLIC, anon, authenticated;

-- Recriada da produção (20261204120000): a conferência da regra e do andamento vai para
-- `exigir_janela_da_renovacao`; o resto igual.
CREATE OR REPLACE FUNCTION public.decidir_renovacao(p_project_id uuid, p_decisao text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  p public.projects%ROWTYPE;
  v_quem uuid;
  v_prospect uuid;
BEGIN
  -- Trava o projeto: duas decisões ao mesmo tempo esperam uma pela outra (cenário 6 da US-0043).
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p_decisao IS NULL OR p_decisao NOT IN ('renovacao', 'encerra') THEN
    RAISE EXCEPTION 'Escolha abrir a Oportunidade de renovação ou confirmar que encerra.' USING ERRCODE = 'PU001';
  END IF;
  -- US-0098: a regra de renovação (prazo da linha ou do serviço) e a janela aberta.
  PERFORM public.exigir_janela_da_renovacao(p.id);
  IF EXISTS (SELECT 1 FROM public.project_renovacoes WHERE project_id = p.id AND desfeita_em IS NULL) THEN
    RAISE EXCEPTION 'A renovação deste projeto já foi decidida. Recarregue a página.' USING ERRCODE = 'PU001';
  END IF;

  v_quem := public.employee_id_for(auth.uid(), p.tenant_id);
  IF p_decisao = 'renovacao' THEN
    v_prospect := public.abrir_oportunidade_de_renovacao(p.id, v_quem);
  END IF;

  INSERT INTO public.project_renovacoes (tenant_id, project_id, decisao, prospect_id, decidida_por)
  VALUES (p.tenant_id, p.id, p_decisao, v_prospect, v_quem);
  RETURN v_prospect;
END;
$$;

REVOKE ALL ON FUNCTION public.decidir_renovacao(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decidir_renovacao(uuid, text) TO authenticated;

-- 4. O aviso "Renovação do projeto" ----------------------------------------------------------------------

-- Quem já foi avisado: uma vez por projeto. `na_subida`: já estava no prazo quando a história entrou no ar.
CREATE TABLE IF NOT EXISTS public.renovacoes_avisadas (
  project_id uuid PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  avisada_em timestamptz NOT NULL DEFAULT now(),
  data_de_fim date,
  na_subida boolean NOT NULL DEFAULT false
);

COMMENT ON TABLE public.renovacoes_avisadas IS
  'US-0098: projetos já avisados da renovação (uma vez por projeto). Sem policy: só as funções do aviso leem e gravam.';

ALTER TABLE public.renovacoes_avisadas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.renovacoes_avisadas FROM PUBLIC, anon, authenticated;

ALTER TABLE public.alertas_da_conta DROP CONSTRAINT IF EXISTS alertas_da_conta_aviso_check;
ALTER TABLE public.alertas_da_conta ADD CONSTRAINT alertas_da_conta_aviso_check CHECK (aviso IN (
  'nf_a_emitir', 'pagamento_previsto', 'fechamento_do_ponto', 'ajuste_de_ponto_parado',
  'empresa_para_retomar', 'empresa_acompanhada', 'renovacao_do_projeto'
));

-- Recriada da produção (20261202100000) com o aviso novo: às 08:00, só o responsável (o GP do projeto).
CREATE OR REPLACE FUNCTION public.alerta_padrao(_aviso text)
RETURNS TABLE (horario time, capacidade text)
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT p.horario, p.capacidade
  FROM (VALUES
    ('nf_a_emitir', time '05:00', 'configuracao:editar'),
    ('pagamento_previsto', time '05:00', NULL),
    ('fechamento_do_ponto', time '06:00', 'ponto:ler-terceiro'),
    ('ajuste_de_ponto_parado', time '06:00', 'ponto:aprovar'),
    ('empresa_para_retomar', time '08:00', NULL),
    ('empresa_acompanhada', NULL::time, NULL),
    ('renovacao_do_projeto', time '08:00', NULL)
  ) AS p(aviso, horario, capacidade)
  WHERE p.aviso = _aviso
$$;

-- Recriada da produção (20261202100000) com o aviso novo na lista.
CREATE OR REPLACE FUNCTION public.alertas_efetivos_da_conta(p_tenant_id uuid)
RETURNS TABLE (aviso text, ligado boolean, horario time, responsavel boolean, perfis uuid[], padrao boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_tenant_access(p_tenant_id);
  IF NOT public.has_capability(auth.uid(), p_tenant_id, 'configuracao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para ver os alertas da conta.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT a.aviso, c.ligado, c.horario, c.responsavel, c.perfis, c.padrao
  FROM unnest(ARRAY['nf_a_emitir', 'pagamento_previsto', 'fechamento_do_ponto', 'ajuste_de_ponto_parado',
                    'empresa_para_retomar', 'empresa_acompanhada', 'renovacao_do_projeto']) AS a(aviso)
  CROSS JOIN LATERAL public.alerta_efetivo(p_tenant_id, a.aviso) c;
END;
$$;

REVOKE ALL ON FUNCTION public.alertas_efetivos_da_conta(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alertas_efetivos_da_conta(uuid) TO authenticated;

-- O aviso: cada projeto no prazo, sem decisão e ainda não avisado, é marcado e avisa o GP (se ligado) e os
-- perfis a mais, com o projeto e a data de fim; a notificação abre o projeto.
CREATE OR REPLACE FUNCTION public.avisar_renovacao_dos_projetos(_tenant_id uuid, _hoje date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _total integer;
BEGIN
  WITH devidos AS (
    SELECT p.id, p.name, p.end_date, p.manager_id
      FROM public.projetos_no_prazo_da_renovacao(_tenant_id, _hoje) p
     WHERE NOT p.decidida
       AND NOT EXISTS (SELECT 1 FROM public.renovacoes_avisadas a WHERE a.project_id = p.id)
  ),
  marcados AS (
    INSERT INTO public.renovacoes_avisadas (project_id, tenant_id, data_de_fim)
    SELECT d.id, _tenant_id, d.end_date FROM devidos d
    ON CONFLICT (project_id) DO NOTHING
    RETURNING project_id
  ),
  novas AS (
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, priority, title, message,
                                      reference_id, action_type, action_url, metadata)
    SELECT _tenant_id, dest, 'renovacao_do_projeto', 'projeto', 'normal',
           'Decidir a renovação — ' || d.name,
           format('O projeto %s termina em %s.', d.name, to_char(d.end_date, 'DD/MM/YYYY')),
           d.id, 'navigate', '/projects/' || d.id,
           jsonb_build_object('project_name', d.name, 'end_date', d.end_date)
      FROM devidos d
      JOIN marcados m ON m.project_id = d.id
     CROSS JOIN LATERAL public.destinatarios_do_alerta(_tenant_id, 'renovacao_do_projeto', d.manager_id) AS dest
    RETURNING 1
  )
  SELECT count(*) INTO _total FROM novas;
  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.avisar_renovacao_dos_projetos(uuid, date) FROM PUBLIC, anon, authenticated;

-- Recriada da produção (20261202100000) com o aviso novo.
CREATE OR REPLACE FUNCTION public.rodar_alerta(_tenant_id uuid, _aviso text, _agora timestamp, _fuso text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN CASE _aviso
    WHEN 'fechamento_do_ponto' THEN public.avisar_fechamento_do_ponto(_tenant_id, _agora::date)
    WHEN 'ajuste_de_ponto_parado' THEN public.avisar_ajuste_de_ponto_parado(_tenant_id)
    WHEN 'empresa_para_retomar' THEN public.avisar_empresas_para_retomar_da_conta(_tenant_id, _agora::date)
    WHEN 'renovacao_do_projeto' THEN public.avisar_renovacao_dos_projetos(_tenant_id, _agora::date)
    ELSE public.avisar_parcelas_da_conta(_tenant_id, _aviso, _agora::date, _fuso)
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.rodar_alerta(uuid, text, timestamp, text) FROM PUBLIC, anon, authenticated;

-- Recriada da produção (20261202100000) com o aviso novo na lista do cron.
CREATE OR REPLACE FUNCTION public.enviar_alertas_da_conta()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _t record;
  _a record;
  _agora timestamp;
  _total integer := 0;
BEGIN
  FOR _t IN SELECT id, coalesce(fuso_horario, 'America/Sao_Paulo') AS fuso FROM public.tenants WHERE public.tenant_is_active(id) LOOP
    _agora := now() AT TIME ZONE _t.fuso;
    FOR _a IN
      SELECT a.aviso
      FROM unnest(ARRAY['nf_a_emitir', 'pagamento_previsto', 'fechamento_do_ponto', 'ajuste_de_ponto_parado',
                        'empresa_para_retomar', 'renovacao_do_projeto']) AS a(aviso)
      CROSS JOIN LATERAL public.alerta_efetivo(_t.id, a.aviso) c
      WHERE c.ligado AND c.horario <= _agora::time
    LOOP
      BEGIN
        INSERT INTO public.alertas_rodados (tenant_id, aviso, dia) VALUES (_t.id, _a.aviso, _agora::date)
        ON CONFLICT DO NOTHING;
        CONTINUE WHEN NOT FOUND;
        _total := _total + public.rodar_alerta(_t.id, _a.aviso, _agora, _t.fuso);
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'alerta % da conta % falhou: %', _a.aviso, _t.id, SQLERRM;
      END;
    END LOOP;
  END LOOP;
  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.enviar_alertas_da_conta() FROM PUBLIC, anon, authenticated;

-- 5. Na subida, sem enxurrada (cenário 10) ---------------------------------------------------------------

-- Todo projeto que já está no prazo hoje, decidido ou não, conta como avisado: continua com a pendência e
-- o bloco, sem notificação retroativa.
INSERT INTO public.renovacoes_avisadas (project_id, tenant_id, data_de_fim, na_subida)
SELECT p.id, t.id, p.end_date, true
  FROM public.tenants t
 CROSS JOIN LATERAL public.projetos_no_prazo_da_renovacao(
         t.id, (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date) p
ON CONFLICT (project_id) DO NOTHING;
