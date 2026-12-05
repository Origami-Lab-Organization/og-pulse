-- US-0098 — alertas de renovação configurados pelo admin, provados contra o banco real (ensaio da migration
-- 20261205100000, colada abaixo entre os marcadores "migration: início" e "migration: fim", e do rollback,
-- colado entre "rollback: início" e "rollback: fim").
--
-- O QUE PROVA (as tentativas rodam pelo papel `authenticated`, como pelo PostgREST, com a pessoa em
-- `request.jwt.claims`; pessoas, cliente e centro de custo são escolhidos por consulta; as linhas, os
-- serviços e os projetos "Ensaio US-0098" são criados aqui e somem no ROLLBACK):
--   Cenário 1 — a conta nasce igual a hoje
--     t01 todo projeto, de todas as contas, abre a janela no mesmo dia que pela regra dos 45 dias
--     t02 os projetos no prazo hoje são os mesmos da regra de hoje, em todas as contas
--     t03 sem regra gravada: linha Projetos 45, Governo e Fomento desligadas, sem serviço e chave antiga 45
--     t04 o aviso "Renovação do projeto" nasce ligado às 08:00, para o GP, sem perfil a mais
--   Cenário 10 — na subida, sem enxurrada
--     t05 quem está no prazo na subida fica marcado (na_subida) e rodar o aviso agora não notifica ninguém
--   Cenários 2 a 5 — o prazo da regra (como o admin, pela API)
--     t06 o admin grava a linha Projetos com 60 dias; P1 (fim em 60 dias) entra no prazo hoje
--     t07 linha 45 e serviço S1 com 90: P1 (S1, fim em 60) no prazo; P2 (S2, fim em 60) fora
--     t08 decidir P2 antes da janela .................................. recusa PU001
--     t09 S2 desligado: sem prazo; decidir P2 ........................... recusa PU001
--     t10 Fomento desligado (padrão): decidir P3 ........................ recusa PU001
--     t11 Fomento ligado com 30 dias: decide P3, sem entregáveis (regra antiga falsa, confirmar recusa)
--     t12 com a janela aberta pelo serviço (S1, 90 dias), o GP decide P10 .. grava
--   Cenários 6 e 8 — a notificação
--     t13 rodar o aviso: P1, P4 (sem serviço) e P5 (chave antiga), uma vez cada, só para o GP, com o projeto,
--         a data de fim e o link; nada para decidido (P6, P10, P3), concluído (P7), cancelado (P8),
--         desligado (P2) nem projeto de fora do ensaio
--     t14 rodar de novo ................................................ nada novo
--   Cenário 7 — quem recebe e desligar
--     t15 GP desligado e um perfil ligado: vai às pessoas ativas do perfil, não ao GP
--     t16 aviso desligado, pelo cron: ninguém recebe e o projeto não fica marcado
--     t17 religado, pelo cron: o GP recebe
--   Cenário 9 — prazo maior no meio do caminho
--     t18 linha 45: P2 (de volta à linha, fim em 60) não é avisado; linha 90: é avisado; P1 não de novo
--   Cenário 11 e acesso
--     t19 sem configuracao:editar: lê a regra (o card precisa do prazo), não grava, não altera, não apaga
--     t20 sem configuracao:editar: a RPC dos alertas recusa 42501
--     t21 o admin grava regra de outra conta, ou com linha de outra conta ... recusa 42501
--     t22 pessoa de outra conta lê a regra da Origami ......................... 0 linhas
--     t23 anon lê a regra .................................................... recusa 42501
--     t24 funções internas e o registro de avisados pela API ................... recusa 42501
--   Rollback
--     t25 sai tudo; as funções recriadas voltam ao corpo de produção; o aviso sai de alertas_da_conta
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica a migration dentro
-- dela, faz as provas, aplica o rollback e termina num único SELECT com o resultado. NÃO há COMMIT.
--   npx supabase db query --linked -f supabase/tests/us-0098-alertas-de-renovacao.sql
-- Depois, restaure `supabase/.temp/cli-latest` (git checkout --) e confira que nada ficou: a última
-- migration continua 20261204130000 e `to_regclass('public.regras_de_renovacao')` é nulo.

BEGIN;

CREATE TEMP TABLE us0098_ensaio (ordem serial, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us0098_ensaio TO authenticated, anon;
GRANT USAGE ON SEQUENCE us0098_ensaio_ordem_seq TO authenticated, anon;
CREATE TEMP TABLE us0098_antes (chave text PRIMARY KEY, valor text) ON COMMIT DROP;
GRANT ALL ON us0098_antes TO authenticated;

-- Executa e devolve 'ok <linhas>' ou 'recusa <SQLSTATE>' (o que deu errado é desfeito).
CREATE OR REPLACE FUNCTION pg_temp.us0098_tenta(p_sql text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_n bigint;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN 'ok ' || v_n;
EXCEPTION WHEN OTHERS THEN
  RETURN 'recusa ' || SQLSTATE;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.us0098_erro(p_sql text)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.us0098_antes(p_chave text) RETURNS text LANGUAGE sql AS $$
  SELECT valor FROM us0098_antes WHERE chave = p_chave
$$;

CREATE OR REPLACE FUNCTION pg_temp.us0098_prova(p_prova text, p_esperado text, p_resultado text, p_detalhe text DEFAULT NULL)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO us0098_ensaio (prova, esperado, resultado, detalhe) VALUES (p_prova, p_esperado, coalesce(p_resultado, '(nulo)'), p_detalhe)
$$;

-- ---------- escolhas por consulta (como postgres) ----------
SELECT set_config('us0098.tenant', (SELECT t.id::text FROM public.tenants t
   ORDER BY (SELECT count(*) FROM public.projects p WHERE p.tenant_id = t.id) DESC LIMIT 1), true);
SELECT set_config('us0098.hoje', (SELECT (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date::text
   FROM public.tenants t WHERE t.id::text = current_setting('us0098.tenant')), true);

-- O admin: edita configurações e projetos (é o GP dos projetos do ensaio).
SELECT set_config('us0098.adm_uid', x.auth_id::text, true), set_config('us0098.adm', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0098.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND public.has_capability(e.auth_id, e.tenant_id, 'configuracao:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
         ORDER BY e.nome LIMIT 1) x;

-- Uma pessoa sem configuracao:editar.
SELECT set_config('us0098.col_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0098.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND NOT public.has_capability(e.auth_id, e.tenant_id, 'configuracao:editar')
         ORDER BY e.nome LIMIT 1) x;

-- Uma pessoa de outra conta, e uma linha de serviço de outra conta (se houver).
SELECT set_config('us0098.out_uid', coalesce((SELECT e.auth_id::text FROM public.employees e
   WHERE e.tenant_id::text <> current_setting('us0098.tenant') AND e.status = 'ativo' AND e.auth_id IS NOT NULL
     AND NOT public.user_belongs_to_tenant(e.auth_id, current_setting('us0098.tenant')::uuid)
   ORDER BY e.nome LIMIT 1), ''), true);
SELECT set_config('us0098.out_linha', coalesce((SELECT l.id::text FROM public.service_lines l
   WHERE l.tenant_id::text <> current_setting('us0098.tenant') ORDER BY l.created_at LIMIT 1), ''), true);
SELECT set_config('us0098.out_tenant', coalesce(
   (SELECT l.tenant_id::text FROM public.service_lines l WHERE l.id::text = current_setting('us0098.out_linha')),
   (SELECT t.id::text FROM public.tenants t WHERE t.id::text <> current_setting('us0098.tenant') ORDER BY t.created_at LIMIT 1), ''), true);

-- Um perfil da conta com gente ativa e sem o admin (o "perfil a mais" do cenário 7).
SELECT set_config('us0098.perfil', x.id::text, true), set_config('us0098.perfil_nome', x.name, true)
  FROM (SELECT r.id, r.name FROM public.tenant_roles r
         WHERE r.tenant_id = current_setting('us0098.tenant')::uuid
           AND EXISTS (SELECT 1 FROM public.user_tenant_roles u JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id = u.tenant_id
                        WHERE u.role_id = r.id AND e.status = 'ativo')
           AND NOT EXISTS (SELECT 1 FROM public.user_tenant_roles u
                            WHERE u.role_id = r.id AND u.user_id::text = current_setting('us0098.adm_uid'))
         ORDER BY r.name LIMIT 1) x;

SELECT set_config('us0098.cliente', (SELECT c.id::text FROM public.clients c
   WHERE c.tenant_id::text = current_setting('us0098.tenant') ORDER BY c.created_at LIMIT 1), true);
SELECT set_config('us0098.centro', (SELECT c.id::text FROM public.cost_centers c
   WHERE c.tenant_id::text = current_setting('us0098.tenant') ORDER BY c.created_at LIMIT 1), true);

-- ---------- o antes: o corpo de produção das funções que a migration recria ----------
INSERT INTO us0098_antes
SELECT p.proname, md5(pg_get_functiondef(p.oid))
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public'
   AND p.proname IN ('decidir_renovacao', 'alerta_padrao', 'alertas_efetivos_da_conta', 'rodar_alerta', 'enviar_alertas_da_conta');
INSERT INTO us0098_antes VALUES
  ('check_aviso', (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c WHERE c.conname = 'alertas_da_conta_aviso_check')),
  ('alertas_da_conta', (SELECT count(*)::text FROM public.alertas_da_conta));

-- A regra de hoje (US-0043), para comparar depois da migration: o dia em que a janela abre, por projeto.
CREATE TEMP TABLE us0098_regra_de_hoje ON COMMIT DROP AS
SELECT p.id, p.tenant_id,
       CASE WHEN public.projeto_no_encerramento_com_renovacao(p.id) THEN p.end_date - 45 END AS abre_em,
       p.portfolio_stage IN ('value_delivery', 'results_presentation', 'learning_case')
         AND public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at)
         AND public.projeto_no_encerramento_com_renovacao(p.id)
         AND p.end_date - 45 <= (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date AS no_prazo_hoje
  FROM public.projects p
  JOIN public.tenants t ON t.id = p.tenant_id;

-- ════════════ migration: início — 20261205100000_alertas_de_renovacao.sql ════════════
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
-- ════════════ migration: fim ════════════

-- ════════════ provas (depois da migration) ════════════

-- ---------- Cenário 1: igual a hoje ----------
SELECT pg_temp.us0098_prova(
  't01 todo projeto abre a janela no mesmo dia que pela regra de hoje (todas as contas)',
  '0 diferenças',
  (SELECT count(*) FILTER (WHERE h.abre_em IS DISTINCT FROM p.end_date - public.prazo_da_renovacao(p.id)) || ' diferenças'
     FROM us0098_regra_de_hoje h JOIN public.projects p ON p.id = h.id),
  (SELECT count(*) FILTER (WHERE h.abre_em IS NOT NULL) || ' projetos na renovação, ' || count(*) || ' projetos' FROM us0098_regra_de_hoje h));

SELECT pg_temp.us0098_prova(
  't02 os projetos no prazo hoje são os mesmos da regra de hoje (todas as contas)',
  'mesmos',
  CASE WHEN NOT EXISTS (
         (SELECT h.id FROM us0098_regra_de_hoje h WHERE h.no_prazo_hoje
          EXCEPT
          SELECT x.id FROM public.tenants t
           CROSS JOIN LATERAL public.projetos_no_prazo_da_renovacao(t.id, (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date) x)
         UNION ALL
         (SELECT x.id FROM public.tenants t
           CROSS JOIN LATERAL public.projetos_no_prazo_da_renovacao(t.id, (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date) x
          EXCEPT
          SELECT h.id FROM us0098_regra_de_hoje h WHERE h.no_prazo_hoje))
       THEN 'mesmos' ELSE 'DIFERENTES' END,
  (SELECT string_agg(x.name || ' (fim ' || to_char(x.end_date, 'DD/MM/YYYY') || CASE WHEN x.decidida THEN ', decidida' ELSE '' END || ')', '; ' ORDER BY x.end_date)
     FROM public.projetos_no_prazo_da_renovacao(current_setting('us0098.tenant')::uuid, current_setting('us0098.hoje')::date) x));

-- As linhas e os serviços do ensaio (como postgres): Projetos com S1 e S2, Fomento com S3.
INSERT INTO public.service_lines (tenant_id, name, portfolio, icone)
VALUES (current_setting('us0098.tenant')::uuid, 'Ensaio US-0098 Projetos', 'projetos', 'camadas'),
       (current_setting('us0098.tenant')::uuid, 'Ensaio US-0098 Fomento', 'fomento', 'moedas');
SELECT set_config('us0098.lp', (SELECT id::text FROM public.service_lines WHERE name = 'Ensaio US-0098 Projetos' AND tenant_id::text = current_setting('us0098.tenant')), true);
SELECT set_config('us0098.lf', (SELECT id::text FROM public.service_lines WHERE name = 'Ensaio US-0098 Fomento' AND tenant_id::text = current_setting('us0098.tenant')), true);
INSERT INTO public.services (tenant_id, name, project_type, service_line_id, cost_center_id)
VALUES (current_setting('us0098.tenant')::uuid, 'Ensaio US-0098 S1', 'fixed_scope', current_setting('us0098.lp')::uuid, current_setting('us0098.centro')::uuid),
       (current_setting('us0098.tenant')::uuid, 'Ensaio US-0098 S2', 'fixed_scope', current_setting('us0098.lp')::uuid, current_setting('us0098.centro')::uuid),
       (current_setting('us0098.tenant')::uuid, 'Ensaio US-0098 S3', 'fixed_scope', current_setting('us0098.lf')::uuid, current_setting('us0098.centro')::uuid);
SELECT set_config('us0098.s' || right(name, 1), id::text, true) FROM public.services
 WHERE tenant_id::text = current_setting('us0098.tenant') AND name LIKE 'Ensaio US-0098 S_';

SELECT pg_temp.us0098_prova(
  't03 sem regra gravada: Projetos 45, Fomento desligada, sem serviço 45, chave antiga 45; nenhuma regra gravada',
  '45 · desligada · 45 · 45 · 0 regras',
  coalesce(public.prazo_da_renovacao_do_servico(current_setting('us0098.tenant')::uuid, current_setting('us0098.s1'))::text, 'desligada')
  || ' · ' || coalesce(public.prazo_da_renovacao_do_servico(current_setting('us0098.tenant')::uuid, current_setting('us0098.s3'))::text, 'desligada')
  || ' · ' || coalesce(public.prazo_da_renovacao_do_servico(current_setting('us0098.tenant')::uuid, NULL)::text, 'desligada')
  || ' · ' || coalesce(public.prazo_da_renovacao_do_servico(current_setting('us0098.tenant')::uuid, 'consultoria')::text, 'desligada')
  || ' · ' || (SELECT count(*) FROM public.regras_de_renovacao) || ' regras');

-- ---------- Cenário 10: na subida ----------
SELECT pg_temp.us0098_prova(
  't05 na subida, quem já está no prazo fica marcado e rodar o aviso agora não notifica ninguém (todas as contas)',
  'marcados = no prazo · 0 notificações',
  CASE WHEN (SELECT count(*) FROM public.renovacoes_avisadas WHERE na_subida) = (SELECT count(*) FROM us0098_regra_de_hoje WHERE no_prazo_hoje)
            AND NOT EXISTS (SELECT 1 FROM public.renovacoes_avisadas WHERE NOT na_subida)
       THEN 'marcados = no prazo' ELSE 'MARCADOS DIFERENTES' END
  || ' · ' || (SELECT sum(public.avisar_renovacao_dos_projetos(t.id, (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date))
                 FROM public.tenants t) || ' notificações',
  (SELECT count(*) || ' marcados na subida' FROM public.renovacoes_avisadas));

-- ---------- os projetos do ensaio (como postgres; o GP é o admin) ----------
CREATE OR REPLACE FUNCTION pg_temp.us0098_projeto(p_nome text, p_servico text, p_fim_em integer, p_fase text DEFAULT 'value_delivery')
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_hoje date := current_setting('us0098.hoje')::date;
  v_id uuid;
BEGIN
  INSERT INTO public.projects (tenant_id, name, manager_id, start_date, end_date, client_id, is_billable, service_line,
                               portfolio_stage, completed_date)
  VALUES (current_setting('us0098.tenant')::uuid, 'Ensaio US-0098 ' || p_nome, current_setting('us0098.adm')::uuid,
          v_hoje - 120, v_hoje + p_fim_em, current_setting('us0098.cliente')::uuid, true, p_servico,
          p_fase, CASE WHEN p_fase = 'completed' THEN v_hoje END)
  RETURNING id INTO v_id;
  PERFORM set_config('us0098.' || lower(p_nome), v_id::text, true);
  RETURN v_id;
END $$;

SELECT pg_temp.us0098_projeto('P1', current_setting('us0098.s1'), 60);
SELECT pg_temp.us0098_projeto('P2', current_setting('us0098.s2'), 60);
SELECT pg_temp.us0098_projeto('P3', current_setting('us0098.s3'), 30);
INSERT INTO public.project_milestones (project_id, title, start_date, end_date, status, completed_date)
VALUES (current_setting('us0098.p3')::uuid, 'Marco ensaio', current_setting('us0098.hoje')::date - 30, current_setting('us0098.hoje')::date - 10,
        'completed', current_setting('us0098.hoje')::date - 10);
SELECT pg_temp.us0098_projeto('P4', NULL, 40);
SELECT pg_temp.us0098_projeto('P5', 'consultoria', 40);
SELECT pg_temp.us0098_projeto('P6', current_setting('us0098.s1'), 20);
SELECT pg_temp.us0098_projeto('P7', current_setting('us0098.s3'), 10);
INSERT INTO public.project_milestones (project_id, title, start_date, end_date, status, completed_date)
VALUES (current_setting('us0098.p7')::uuid, 'Marco ensaio', current_setting('us0098.hoje')::date - 30, current_setting('us0098.hoje')::date - 10,
        'completed', current_setting('us0098.hoje')::date - 10);
UPDATE public.projects SET portfolio_stage = 'completed', completed_date = current_setting('us0098.hoje')::date
 WHERE id::text = current_setting('us0098.p7');
SELECT pg_temp.us0098_projeto('P8', current_setting('us0098.s1'), 20);
SELECT pg_temp.us0098_projeto('P10', current_setting('us0098.s1'), 80);
UPDATE public.projects SET cancelled_at = now() WHERE id::text = current_setting('us0098.p8');
INSERT INTO public.project_renovacoes (tenant_id, project_id, decisao, decidida_por)
VALUES (current_setting('us0098.tenant')::uuid, current_setting('us0098.p6')::uuid, 'encerra', current_setting('us0098.adm')::uuid);

-- ════════════ o admin (authenticated) ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.us0098_prova(
  't04 o aviso "Renovação do projeto" nasce ligado às 08:00, para o GP, sem perfil a mais; a RPC devolve 7 avisos',
  'ligado · 08:00 · GP · 0 perfis · 7 avisos',
  (SELECT CASE WHEN a.ligado THEN 'ligado' ELSE 'desligado' END || ' · ' || left(a.horario::text, 5) || ' · '
          || CASE WHEN a.responsavel THEN 'GP' ELSE 'sem GP' END || ' · ' || cardinality(a.perfis) || ' perfis'
     FROM public.alertas_efetivos_da_conta(current_setting('us0098.tenant')::uuid) a WHERE a.aviso = 'renovacao_do_projeto')
  || ' · ' || (SELECT count(*) FROM public.alertas_efetivos_da_conta(current_setting('us0098.tenant')::uuid)) || ' avisos');

-- ---------- Cenário 2: prazo da linha ----------
SELECT set_config('us0098.t06', pg_temp.us0098_tenta(format(
  'INSERT INTO public.regras_de_renovacao (tenant_id, service_line_id, ligada, dias) VALUES (%L, %L, true, 60)',
  current_setting('us0098.tenant'), current_setting('us0098.lp'))), true);
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

CREATE OR REPLACE FUNCTION pg_temp.us0098_no_prazo(p_projeto text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(public.prazo_da_renovacao(current_setting('us0098.' || p_projeto)::uuid)::text, 'desligada') || ' '
         || CASE WHEN EXISTS (SELECT 1 FROM public.projetos_no_prazo_da_renovacao(current_setting('us0098.tenant')::uuid, current_setting('us0098.hoje')::date) x
                               WHERE x.id::text = current_setting('us0098.' || p_projeto)) THEN 'no prazo' ELSE 'fora' END
$$;

SELECT pg_temp.us0098_prova(
  't06 o admin grava a linha Projetos com 60 dias; P1 (fim em 60 dias) entra no prazo hoje; P2 também',
  'ok 1 · P1 60 no prazo · P2 60 no prazo',
  current_setting('us0098.t06') || ' · P1 ' || pg_temp.us0098_no_prazo('p1') || ' · P2 ' || pg_temp.us0098_no_prazo('p2'));

-- ---------- Cenário 3: o serviço por cima da linha ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT set_config('us0098.t07', pg_temp.us0098_tenta(format('UPDATE public.regras_de_renovacao SET dias = 45 WHERE service_line_id = %L', current_setting('us0098.lp')))
  || ' · ' || pg_temp.us0098_tenta(format(
    'INSERT INTO public.regras_de_renovacao (tenant_id, service_id, ligada, dias) VALUES (%L, %L, true, 90)',
    current_setting('us0098.tenant'), current_setting('us0098.s1'))), true);
SELECT pg_temp.us0098_prova(
  't08 decidir P2 (S2 segue a linha de 45, fim em 60) antes da janela',
  'recusa PU001',
  pg_temp.us0098_tenta(format('SELECT public.decidir_renovacao(%L, ''encerra'')', current_setting('us0098.p2'))),
  pg_temp.us0098_erro(format('SELECT public.decidir_renovacao(%L, ''encerra'')', current_setting('us0098.p2'))));
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

SELECT pg_temp.us0098_prova(
  't07 linha 45 e S1 com 90: P1 (S1, fim em 60) no prazo; P2 (S2, fim em 60) fora',
  'ok 1 · ok 1 · P1 90 no prazo · P2 45 fora',
  current_setting('us0098.t07') || ' · P1 ' || pg_temp.us0098_no_prazo('p1') || ' · P2 ' || pg_temp.us0098_no_prazo('p2'));

-- ---------- Cenários 4 e 5: serviço desligado, Fomento ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.us0098_prova(
  't09 S2 desligado: decidir P2',
  'ok 1 · recusa PU001',
  pg_temp.us0098_tenta(format(
    'INSERT INTO public.regras_de_renovacao (tenant_id, service_id, ligada, dias) VALUES (%L, %L, false, NULL)',
    current_setting('us0098.tenant'), current_setting('us0098.s2')))
  || ' · ' || pg_temp.us0098_tenta(format('SELECT public.decidir_renovacao(%L, ''encerra'')', current_setting('us0098.p2'))),
  pg_temp.us0098_erro(format('SELECT public.decidir_renovacao(%L, ''encerra'')', current_setting('us0098.p2'))));

SELECT pg_temp.us0098_prova(
  't10 Fomento desligado (padrão): decidir P3',
  'recusa PU001',
  pg_temp.us0098_tenta(format('SELECT public.decidir_renovacao(%L, ''encerra'')', current_setting('us0098.p3'))));

SELECT set_config('us0098.t11', pg_temp.us0098_tenta(format(
    'INSERT INTO public.regras_de_renovacao (tenant_id, service_line_id, ligada, dias) VALUES (%L, %L, true, 30)',
    current_setting('us0098.tenant'), current_setting('us0098.lf')))
  || ' · ' || pg_temp.us0098_tenta(format('SELECT public.decidir_renovacao(%L, ''encerra'')', current_setting('us0098.p3')))
  || ' · ' || pg_temp.us0098_tenta(format('SELECT public.concluir_projeto(%L, %L::date)', current_setting('us0098.p3'), current_setting('us0098.hoje'))), true);

SELECT pg_temp.us0098_prova(
  't12 com a janela aberta pelo serviço (S1, 90 dias; P10 termina em 80), o GP decide P10',
  'ok 1',
  pg_temp.us0098_tenta(format('SELECT public.decidir_renovacao(%L, ''encerra'')', current_setting('us0098.p10'))));
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

SELECT pg_temp.us0098_prova(
  't11 Fomento ligado com 30 dias: o GP decide P3 e conclui sem entregáveis (a regra dos entregáveis segue falsa)',
  'ok 1 · ok 1 · ok 1 · 30 · decidida · sem entregáveis',
  current_setting('us0098.t11') || ' · ' || coalesce(public.prazo_da_renovacao(current_setting('us0098.p3')::uuid)::text, 'desligada')
  || ' · ' || CASE WHEN EXISTS (SELECT 1 FROM public.project_renovacoes r WHERE r.project_id::text = current_setting('us0098.p3') AND r.desfeita_em IS NULL)
                   THEN 'decidida' ELSE 'NÃO DECIDIU' END
  || ' · ' || CASE WHEN public.projeto_no_encerramento_com_renovacao(current_setting('us0098.p3')::uuid) THEN 'COM ENTREGÁVEIS' ELSE 'sem entregáveis' END,
  (SELECT p.portfolio_stage FROM public.projects p WHERE p.id::text = current_setting('us0098.p3')));


-- ---------- Cenários 6 e 8: a notificação (como o cron) ----------
CREATE OR REPLACE FUNCTION pg_temp.us0098_avisados(p_projeto text) RETURNS text LANGUAGE sql AS $$
  SELECT count(*) || CASE WHEN count(*) > 0 AND bool_and(n.recipient_id::text = current_setting('us0098.adm')) THEN ' (GP)' ELSE '' END
    FROM public.notifications n WHERE n.type = 'renovacao_do_projeto' AND n.reference_id::text = current_setting('us0098.' || p_projeto)
$$;

SELECT set_config('us0098.rodou1', public.avisar_renovacao_dos_projetos(current_setting('us0098.tenant')::uuid, current_setting('us0098.hoje')::date)::text, true);

SELECT pg_temp.us0098_prova(
  't13 rodar o aviso: P1, P4 e P5 uma vez, só para o GP; nada para P2 (desligado), P3, P6 e P10 (decididos), P7 (concluído), P8 (cancelado) nem fora do ensaio',
  '3 · P1 1 (GP) · P4 1 (GP) · P5 1 (GP) · P2 0 · P3 0 · P6 0 · P7 0 · P8 0 · P10 0 · fora 0',
  current_setting('us0098.rodou1')
  || ' · P1 ' || pg_temp.us0098_avisados('p1') || ' · P4 ' || pg_temp.us0098_avisados('p4') || ' · P5 ' || pg_temp.us0098_avisados('p5')
  || ' · P2 ' || pg_temp.us0098_avisados('p2') || ' · P3 ' || pg_temp.us0098_avisados('p3') || ' · P6 ' || pg_temp.us0098_avisados('p6')
  || ' · P7 ' || pg_temp.us0098_avisados('p7') || ' · P8 ' || pg_temp.us0098_avisados('p8') || ' · P10 ' || pg_temp.us0098_avisados('p10')
  || ' · fora ' || (SELECT count(*) FROM public.notifications n JOIN public.projects p ON p.id = n.reference_id
                     WHERE n.type = 'renovacao_do_projeto' AND p.name NOT LIKE 'Ensaio US-0098%'),
  NULL);

SELECT pg_temp.us0098_prova(
  't13b a notificação de P1: o projeto, a data de fim e o link para abrir o projeto',
  'Decidir a renovação — Ensaio US-0098 P1 | O projeto Ensaio US-0098 P1 termina em ' || to_char(current_setting('us0098.hoje')::date + 60, 'DD/MM/YYYY')
    || '. | /projects/' || current_setting('us0098.p1'),
  (SELECT n.title || ' | ' || n.message || ' | ' || n.action_url FROM public.notifications n
    WHERE n.type = 'renovacao_do_projeto' AND n.reference_id::text = current_setting('us0098.p1')));

SELECT pg_temp.us0098_prova(
  't14 rodar de novo: nada novo; P1 continua com 1',
  '0 · 1 (GP)',
  public.avisar_renovacao_dos_projetos(current_setting('us0098.tenant')::uuid, current_setting('us0098.hoje')::date)::text
  || ' · ' || pg_temp.us0098_avisados('p1'));

-- ---------- Cenário 7: quem recebe e desligar ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.us0098_prova(
  't15a o admin grava o aviso com o GP desligado e o perfil ' || current_setting('us0098.perfil_nome') || ' ligado',
  'ok 1',
  pg_temp.us0098_tenta(format(
    'INSERT INTO public.alertas_da_conta (tenant_id, aviso, ligado, horario, responsavel, perfis) VALUES (%L, ''renovacao_do_projeto'', true, ''08:00'', false, ARRAY[%L]::uuid[])',
    current_setting('us0098.tenant'), current_setting('us0098.perfil'))));
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

SELECT pg_temp.us0098_projeto('P11', current_setting('us0098.s1'), 20);
SELECT public.avisar_renovacao_dos_projetos(current_setting('us0098.tenant')::uuid, current_setting('us0098.hoje')::date);
SELECT pg_temp.us0098_prova(
  't15 P11 vai às pessoas ativas do perfil, não ao GP',
  'as do perfil · GP 0',
  CASE WHEN (SELECT array_agg(n.recipient_id ORDER BY n.recipient_id) FROM public.notifications n
              WHERE n.type = 'renovacao_do_projeto' AND n.reference_id::text = current_setting('us0098.p11'))
            = (SELECT array_agg(DISTINCT e.id ORDER BY e.id) FROM public.user_tenant_roles u
                 JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id = u.tenant_id
                WHERE u.role_id::text = current_setting('us0098.perfil') AND e.status = 'ativo')
       THEN 'as do perfil' ELSE 'OUTRAS PESSOAS' END
  || ' · GP ' || (SELECT count(*) FROM public.notifications n WHERE n.type = 'renovacao_do_projeto'
                   AND n.reference_id::text = current_setting('us0098.p11') AND n.recipient_id::text = current_setting('us0098.adm')),
  (SELECT count(*) || ' pessoas' FROM public.notifications n WHERE n.type = 'renovacao_do_projeto' AND n.reference_id::text = current_setting('us0098.p11')));

-- Pelo cron de verdade: o aviso desligado (horário 00:00, para rodar já), o dia de hoje ainda não rodado.
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.us0098_tenta(format(
  'UPDATE public.alertas_da_conta SET ligado = false, horario = ''00:00'', responsavel = true, perfis = ''{}'' WHERE tenant_id = %L AND aviso = ''renovacao_do_projeto''',
  current_setting('us0098.tenant')));
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

SELECT pg_temp.us0098_projeto('P12', current_setting('us0098.s1'), 20);
DELETE FROM public.alertas_rodados WHERE tenant_id::text = current_setting('us0098.tenant') AND aviso = 'renovacao_do_projeto';
SELECT public.enviar_alertas_da_conta();
SELECT pg_temp.us0098_prova(
  't16 aviso desligado, pelo cron: ninguém recebe; P12 não fica marcado; a pendência continua (no prazo)',
  '0 · não marcado · no prazo',
  pg_temp.us0098_avisados('p12')
  || ' · ' || CASE WHEN EXISTS (SELECT 1 FROM public.renovacoes_avisadas WHERE project_id::text = current_setting('us0098.p12')) THEN 'MARCADO' ELSE 'não marcado' END
  || ' · ' || CASE WHEN EXISTS (SELECT 1 FROM public.projetos_no_prazo_da_renovacao(current_setting('us0098.tenant')::uuid, current_setting('us0098.hoje')::date) x
                                 WHERE x.id::text = current_setting('us0098.p12')) THEN 'no prazo' ELSE 'FORA' END);

UPDATE public.alertas_da_conta SET ligado = true WHERE tenant_id::text = current_setting('us0098.tenant') AND aviso = 'renovacao_do_projeto';
DELETE FROM public.alertas_rodados WHERE tenant_id::text = current_setting('us0098.tenant') AND aviso = 'renovacao_do_projeto';
SELECT public.enviar_alertas_da_conta();
SELECT pg_temp.us0098_prova(
  't17 religado, pelo cron: o GP recebe P12; o dia fica registrado',
  '1 (GP) · rodou hoje',
  pg_temp.us0098_avisados('p12')
  || ' · ' || CASE WHEN EXISTS (SELECT 1 FROM public.alertas_rodados WHERE tenant_id::text = current_setting('us0098.tenant')
                                 AND aviso = 'renovacao_do_projeto' AND dia = current_setting('us0098.hoje')::date) THEN 'rodou hoje' ELSE 'NÃO RODOU' END);

-- ---------- Cenário 9: prazo maior no meio do caminho ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.us0098_tenta(format('DELETE FROM public.regras_de_renovacao WHERE service_id = %L', current_setting('us0098.s2')));
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);
SELECT public.avisar_renovacao_dos_projetos(current_setting('us0098.tenant')::uuid, current_setting('us0098.hoje')::date);
SELECT set_config('us0098.p2_com_45', pg_temp.us0098_avisados('p2'), true);

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT set_config('us0098.linha_90', pg_temp.us0098_tenta(format('UPDATE public.regras_de_renovacao SET dias = 90 WHERE service_line_id = %L', current_setting('us0098.lp'))), true);
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);
SELECT public.avisar_renovacao_dos_projetos(current_setting('us0098.tenant')::uuid, current_setting('us0098.hoje')::date);

SELECT pg_temp.us0098_prova(
  't18 P2 de volta à linha: com 45 não é avisado; linha mudada para 90, é avisado na rodada seguinte; P1 não de novo',
  '0 · ok 1 · 1 (GP) · P1 1 (GP)',
  current_setting('us0098.p2_com_45') || ' · ' || current_setting('us0098.linha_90') || ' · ' || pg_temp.us0098_avisados('p2')
  || ' · P1 ' || pg_temp.us0098_avisados('p1'));

-- ---------- Cenário 11 e acesso ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.col_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.us0098_prova(
  't19 sem configuracao:editar: lê as regras da conta; gravar recusa; alterar e apagar não pegam nada',
  '3 regras · recusa 42501 · ok 0 · ok 0',
  (SELECT count(*) FROM public.regras_de_renovacao WHERE tenant_id::text = current_setting('us0098.tenant')) || ' regras'
  || ' · ' || pg_temp.us0098_tenta(format(
       'INSERT INTO public.regras_de_renovacao (tenant_id, service_id, ligada, dias) VALUES (%L, %L, true, 10)',
       current_setting('us0098.tenant'), current_setting('us0098.s2')))
  || ' · ' || pg_temp.us0098_tenta(format('UPDATE public.regras_de_renovacao SET dias = 10 WHERE tenant_id = %L', current_setting('us0098.tenant')))
  || ' · ' || pg_temp.us0098_tenta(format('DELETE FROM public.regras_de_renovacao WHERE tenant_id = %L', current_setting('us0098.tenant'))));
SELECT pg_temp.us0098_prova(
  't20 sem configuracao:editar: a RPC dos alertas',
  'recusa 42501',
  pg_temp.us0098_tenta(format('SELECT * FROM public.alertas_efetivos_da_conta(%L)', current_setting('us0098.tenant'))));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.us0098_prova(
  't21 o admin grava regra de outra conta, ou na sua conta com a linha de outra conta',
  CASE WHEN current_setting('us0098.out_linha') = '' THEN 'recusa 42501 · sem outra linha' ELSE 'recusa 42501 · recusa 42501' END,
  CASE WHEN current_setting('us0098.out_tenant') = '' THEN 'sem outra conta' ELSE pg_temp.us0098_tenta(format(
    'INSERT INTO public.regras_de_renovacao (tenant_id, service_line_id, ligada, dias) VALUES (%L, %L, true, 10)',
    current_setting('us0098.out_tenant'), nullif(current_setting('us0098.out_linha'), ''))) END
  || ' · ' || CASE WHEN current_setting('us0098.out_linha') = '' THEN 'sem outra linha' ELSE pg_temp.us0098_tenta(format(
    'INSERT INTO public.regras_de_renovacao (tenant_id, service_line_id, ligada, dias) VALUES (%L, %L, true, 10)',
    current_setting('us0098.tenant'), current_setting('us0098.out_linha'))) END);
SELECT pg_temp.us0098_prova(
  't24 funções internas e o registro de avisados pela API',
  'recusa 42501 · recusa 42501 · recusa 42501 · recusa 42501 · recusa 42501',
  pg_temp.us0098_tenta(format('SELECT public.prazo_da_renovacao(%L)', current_setting('us0098.p1')))
  || ' · ' || pg_temp.us0098_tenta(format('SELECT public.prazo_da_renovacao_do_servico(%L, %L)', current_setting('us0098.tenant'), current_setting('us0098.s1')))
  || ' · ' || pg_temp.us0098_tenta(format('SELECT * FROM public.projetos_no_prazo_da_renovacao(%L, current_date)', current_setting('us0098.tenant')))
  || ' · ' || pg_temp.us0098_tenta(format('SELECT public.avisar_renovacao_dos_projetos(%L, current_date)', current_setting('us0098.tenant')))
  || ' · ' || pg_temp.us0098_tenta('SELECT count(*) FROM public.renovacoes_avisadas'));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0098.out_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.us0098_prova(
  't22 pessoa de outra conta lê a regra da Origami',
  CASE WHEN current_setting('us0098.out_uid') = '' THEN '(sem pessoa de outra conta)' ELSE '0 regras' END,
  CASE WHEN current_setting('us0098.out_uid') = '' THEN '(sem pessoa de outra conta)'
       ELSE (SELECT count(*) FROM public.regras_de_renovacao WHERE tenant_id::text = current_setting('us0098.tenant')) || ' regras' END);
RESET ROLE;

SELECT set_config('request.jwt.claims', '', true);
SET LOCAL ROLE anon;
SELECT pg_temp.us0098_prova('t23 anon lê a regra', 'recusa 42501', pg_temp.us0098_tenta('SELECT count(*) FROM public.regras_de_renovacao'));
RESET ROLE;

-- ════════════ rollback: início — 20261205100000_alertas_de_renovacao_rollback.sql ════════════
-- Rollback da US-0098 (20261205100000_alertas_de_renovacao). Sem BEGIN/COMMIT: quem roda envolve por fora
-- (`psql --single-transaction`), e o ensaio cola este corpo dentro do próprio BEGIN … ROLLBACK.
--
-- Volta as funções recriadas ao corpo de produção de 05/12/2026 (pg_get_functiondef), tira o aviso
-- `renovacao_do_projeto` de `alertas_da_conta` (e o que já rodou dele) e apaga as tabelas e funções novas.
-- As notificações `renovacao_do_projeto` já enviadas ficam no sino de quem recebeu.

-- 1. As funções recriadas voltam ao corpo de produção ----------------------------------------------------

CREATE OR REPLACE FUNCTION public.decidir_renovacao(p_project_id uuid, p_decisao text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  p public.projects%ROWTYPE;
  v_quem uuid;
  v_prospect uuid;
BEGIN
  -- Trava o projeto: duas decisões ao mesmo tempo esperam uma pela outra (cenário 6).
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p_decisao IS NULL OR p_decisao NOT IN ('renovacao', 'encerra') THEN
    RAISE EXCEPTION 'Escolha abrir a Oportunidade de renovação ou confirmar que encerra.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.projeto_no_encerramento_com_renovacao(p.id) THEN
    RAISE EXCEPTION 'A renovação vale para projeto de cliente com data de fim, fora de Governo e Fomento.' USING ERRCODE = 'PU001';
  END IF;
  -- US-0095: em andamento (nem concluído nem cancelado) e fora do Planejamento.
  IF p.portfolio_stage = 'planning' OR NOT public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) THEN
    RAISE EXCEPTION 'A renovação se decide com o projeto em andamento.' USING ERRCODE = 'PU001';
  END IF;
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
$function$;

CREATE OR REPLACE FUNCTION public.alerta_padrao(_aviso text)
 RETURNS TABLE(horario time without time zone, capacidade text)
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT p.horario, p.capacidade
  FROM (VALUES
    ('nf_a_emitir', time '05:00', 'configuracao:editar'),
    ('pagamento_previsto', time '05:00', NULL),
    ('fechamento_do_ponto', time '06:00', 'ponto:ler-terceiro'),
    ('ajuste_de_ponto_parado', time '06:00', 'ponto:aprovar'),
    ('empresa_para_retomar', time '08:00', NULL),
    ('empresa_acompanhada', NULL::time, NULL)
  ) AS p(aviso, horario, capacidade)
  WHERE p.aviso = _aviso
$function$;

CREATE OR REPLACE FUNCTION public.alertas_efetivos_da_conta(p_tenant_id uuid)
 RETURNS TABLE(aviso text, ligado boolean, horario time without time zone, responsavel boolean, perfis uuid[], padrao boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.assert_tenant_access(p_tenant_id);
  IF NOT public.has_capability(auth.uid(), p_tenant_id, 'configuracao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para ver os alertas da conta.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT a.aviso, c.ligado, c.horario, c.responsavel, c.perfis, c.padrao
  FROM unnest(ARRAY['nf_a_emitir', 'pagamento_previsto', 'fechamento_do_ponto', 'ajuste_de_ponto_parado',
                    'empresa_para_retomar', 'empresa_acompanhada']) AS a(aviso)
  CROSS JOIN LATERAL public.alerta_efetivo(p_tenant_id, a.aviso) c;
END;
$function$;

CREATE OR REPLACE FUNCTION public.rodar_alerta(_tenant_id uuid, _aviso text, _agora timestamp without time zone, _fuso text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN CASE _aviso
    WHEN 'fechamento_do_ponto' THEN public.avisar_fechamento_do_ponto(_tenant_id, _agora::date)
    WHEN 'ajuste_de_ponto_parado' THEN public.avisar_ajuste_de_ponto_parado(_tenant_id)
    WHEN 'empresa_para_retomar' THEN public.avisar_empresas_para_retomar_da_conta(_tenant_id, _agora::date)
    ELSE public.avisar_parcelas_da_conta(_tenant_id, _aviso, _agora::date, _fuso)
  END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enviar_alertas_da_conta()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
                        'empresa_para_retomar']) AS a(aviso)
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
$function$;

REVOKE ALL ON FUNCTION public.decidir_renovacao(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decidir_renovacao(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.alertas_efetivos_da_conta(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alertas_efetivos_da_conta(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.rodar_alerta(uuid, text, timestamp, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enviar_alertas_da_conta() FROM PUBLIC, anon, authenticated;

-- 2. O aviso sai de alertas_da_conta --------------------------------------------------------------------

DELETE FROM public.alertas_da_conta WHERE aviso = 'renovacao_do_projeto';
DELETE FROM public.alertas_rodados WHERE aviso = 'renovacao_do_projeto';
ALTER TABLE public.alertas_da_conta DROP CONSTRAINT IF EXISTS alertas_da_conta_aviso_check;
ALTER TABLE public.alertas_da_conta ADD CONSTRAINT alertas_da_conta_aviso_check CHECK (aviso IN (
  'nf_a_emitir', 'pagamento_previsto', 'fechamento_do_ponto', 'ajuste_de_ponto_parado',
  'empresa_para_retomar', 'empresa_acompanhada'
));

-- 3. Sai o que a US-0098 criou ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.avisar_renovacao_dos_projetos(uuid, date);
DROP FUNCTION IF EXISTS public.exigir_janela_da_renovacao(uuid);
DROP FUNCTION IF EXISTS public.projetos_no_prazo_da_renovacao(uuid, date);
DROP FUNCTION IF EXISTS public.prazo_da_renovacao(uuid);
DROP FUNCTION IF EXISTS public.prazo_da_renovacao_do_servico(uuid, text);
DROP TABLE IF EXISTS public.renovacoes_avisadas;
DROP TABLE IF EXISTS public.regras_de_renovacao;
-- ════════════ rollback: fim ════════════

SELECT pg_temp.us0098_prova(
  't25 o rollback tira tudo; as funções recriadas voltam ao corpo de produção; o aviso sai de alertas_da_conta',
  'nada da US-0098',
  CASE WHEN to_regclass('public.regras_de_renovacao') IS NULL AND to_regclass('public.renovacoes_avisadas') IS NULL
            AND to_regproc('public.prazo_da_renovacao') IS NULL AND to_regproc('public.prazo_da_renovacao_do_servico') IS NULL
            AND to_regproc('public.projetos_no_prazo_da_renovacao') IS NULL AND to_regproc('public.exigir_janela_da_renovacao') IS NULL
            AND to_regproc('public.avisar_renovacao_dos_projetos') IS NULL
            AND NOT EXISTS (
              SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = 'public'
                 AND p.proname IN ('decidir_renovacao', 'alerta_padrao', 'alertas_efetivos_da_conta', 'rodar_alerta', 'enviar_alertas_da_conta')
                 AND md5(pg_get_functiondef(p.oid)) IS DISTINCT FROM pg_temp.us0098_antes(p.proname))
            AND (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c WHERE c.conname = 'alertas_da_conta_aviso_check') = pg_temp.us0098_antes('check_aviso')
            AND (SELECT count(*)::text FROM public.alertas_da_conta) = pg_temp.us0098_antes('alertas_da_conta')
       THEN 'nada da US-0098' ELSE 'SOBROU' END);

-- ---------- resultado (único SELECT final) ----------
SELECT ordem, CASE WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       prova, esperado, resultado, detalhe
  FROM us0098_ensaio ORDER BY ordem;

ROLLBACK;
