-- US-0091 (03/12/2026) — o serviço é escolhido na Oportunidade, ao qualificar.
--
-- Decisões do Victor Couto (03/12/2026): ao levar a Oportunidade para "Oportunidade qualificada"
-- (ou para Ganho), escolhe-se um serviço ativo do catálogo; o orçamento nasce com o serviço da
-- Oportunidade e não troca; trocar o serviço é na Oportunidade, e só enquanto nenhum orçamento
-- dela está Enviado, Vencido ou Aceito. As que já existem ganham o serviço do orçamento.
--
-- 1. `prospects.service_id` (FK `services`, ON DELETE SET NULL), com o mesmo tenant do serviço; quem
--    escolhe pela tela ou pelo MCP só escolhe serviço ativo (serviço ativo numa linha ativa).
-- 2. Qualificar exige o serviço: entrar em `qualificado` ou `ganho` sem serviço é recusado com
--    PU001, só para quem chega pela API (`authenticated`), como o BANT (US-0038, US-0043). Voltar de
--    Ganho ou Perda para "Oportunidade qualificada" é correção e não passa pela regra, como o BANT.
--    Também por INSERT (nascer qualificada) e ao tirar o serviço de quem já está nessas etapas.
-- 3. Trocar o serviço da Oportunidade é recusado se um orçamento dela já saiu (Enviado, Vencido ou
--    Aceito) com outro serviço. Os rascunhos seguem a troca (o modelo de receita de outro serviço
--    sai); o Recusado fica como foi enviado e, ao virar versão nova (Rascunho), segue a Oportunidade.
-- 4. Orçamento: nasce com o serviço da Oportunidade (sem serviço, a pessoa é recusada com PU001); no
--    UPDATE, a pessoa não põe outro serviço que não o da Oportunidade.
-- 5. De-para (Cenário 4): Oportunidade qualificada ou em Ganho, sem serviço, ganha o serviço do
--    orçamento aceito, senão o do vigente (`orcamentoVigente`: o mais recente que não foi recusado).
--    Sem orçamento, fica sem serviço e pede na próxima mudança de etapa para qualificado ou Ganho.
-- 6. O serviço do projeto (decididos de 03/12/2026): a Oportunidade de renovação (US-0043) nasce com
--    o serviço do projeto que a abriu, e o de-para completa com ele as que ainda ficaram sem
--    serviço: a renovação, pelo projeto renovado; a qualificada ou em Ganho, pelo projeto que o
--    Ganho abriu (`projects.prospect_id`). Por gatilho de INSERT, sem recriar a função da
--    renovação (`abrir_oportunidade_de_renovacao`, 20261203110000): vale para qualquer caminho que
--    crie a renovação e não corre o risco de desfazer a versão dela em produção.
--
-- As guardas de pessoa olham `current_user` na cláusula WHEN (fora das funções definer, onde ele
-- vira o dono): no PostgREST é `authenticated`; nas funções definer (renovação da US-0043), na
-- carga do tenant de demonstração (service_role), nas ações de chave estrangeira (dono da tabela)
-- e nesta migration, não. Capacidade: nenhuma nova; escolher o serviço segue a RLS de UPDATE de
-- `prospects` (`prospeccao:editar`).
--
-- Compatibilidade com o front em produção (ADR-0026: esta migration roda no build da Vercel,
-- antes de o front novo ser publicado): só ACRESCENTA a coluna, então ler e gravar a Oportunidade
-- continua igual para o front antigo. O que muda para ele: (a) qualificar e registrar Ganho de quem
-- não tem serviço passam a ser recusados com a frase do PU001, que o front antigo já mostra no aviso
-- (mensagemParaUsuario); (b) orçamento novo de Oportunidade sem serviço também é recusado, e o
-- orçamento novo ganha o serviço da Oportunidade mesmo que o front antigo mande outro. A janela é
-- a do build e a das abas abertas antes do deploy, e recarregar a página resolve. Escolhido em vez
-- de expandir/contrair em dois deploys porque a recusa é limpa (nada é gravado pela metade, a frase
-- diz o que falta), a ação é rara (qualificar e ganhar, poucas por semana) e, em dois deploys, o
-- banco ficaria aceitando qualificar sem serviço pelo MCP e por abas antigas até o segundo.
--
-- Rollback: supabase/rollback/20261203170000_servico_na_oportunidade_rollback.sql

-- ── 1. Coluna ──────────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.prospects
  ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.services(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.prospects.service_id IS
  'US-0091: o serviço do catálogo que a Oportunidade vende. Obrigatório ao entrar em Oportunidade '
  'qualificada ou Ganho; o orçamento nasce com ele e não troca.';

CREATE INDEX IF NOT EXISTS prospects_service_idx
  ON public.prospects (service_id) WHERE service_id IS NOT NULL;

-- Mesmo tenant sempre; serviço ativo para quem escolhe pela API. INVOKER: lê o catálogo com a RLS
-- de quem escolhe (o catálogo é legível a todo o tenant), e `current_user` é o de quem chama.
CREATE OR REPLACE FUNCTION public.prospects_servico_do_catalogo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
  v_ativo boolean;
BEGIN
  -- Salvar a ficha manda o serviço de novo: o que já estava (mesmo desativado depois) continua.
  IF TG_OP = 'UPDATE' AND NEW.service_id IS NOT DISTINCT FROM OLD.service_id AND NEW.tenant_id = OLD.tenant_id THEN
    RETURN NEW;
  END IF;
  SELECT s.tenant_id, s.is_active AND coalesce(l.is_active, true)
    INTO v_tenant, v_ativo
    FROM public.services s
    LEFT JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.id = NEW.service_id;
  IF v_tenant IS DISTINCT FROM NEW.tenant_id THEN
    RAISE EXCEPTION 'Serviço não encontrado no catálogo.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT v_ativo AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Escolha um serviço ativo do catálogo.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prospects_servico_do_catalogo ON public.prospects;
CREATE TRIGGER prospects_servico_do_catalogo
  BEFORE INSERT OR UPDATE OF service_id ON public.prospects
  FOR EACH ROW
  WHEN (NEW.service_id IS NOT NULL)
  EXECUTE FUNCTION public.prospects_servico_do_catalogo();

-- ── 2. Qualificar (e Ganho) exige o serviço ────────────────────────────────────────────────────

-- Só recusa: quem decide quando vale é o WHEN de cada gatilho.
CREATE OR REPLACE FUNCTION public.prospects_exige_servico()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_etapa text := CASE NEW.stage WHEN 'ganho' THEN 'Ganho' ELSE 'Oportunidade qualificada' END;
  v_onde text := CASE NEW.stage WHEN 'ganho' THEN 'em Ganho' ELSE 'qualificada' END;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.stage = NEW.stage THEN
    RAISE EXCEPTION 'Escolha outro serviço: a Oportunidade % não fica sem serviço.', v_onde
      USING ERRCODE = 'PU001';
  END IF;
  RAISE EXCEPTION 'Escolha o serviço da Oportunidade para levá-la a %.', v_etapa
    USING ERRCODE = 'PU001';
END;
$$;

DROP TRIGGER IF EXISTS prospects_exige_servico_para_qualificar ON public.prospects;
CREATE TRIGGER prospects_exige_servico_para_qualificar
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage IN ('qualificado', 'ganho')
    AND NEW.service_id IS NULL
    AND OLD.stage IS DISTINCT FROM NEW.stage
    AND OLD.stage NOT IN ('ganho', 'descartado', 'sem_resposta', 'convertido')
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();

DROP TRIGGER IF EXISTS prospects_exige_servico_ao_nascer_qualificada ON public.prospects;
CREATE TRIGGER prospects_exige_servico_ao_nascer_qualificada
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage IN ('qualificado', 'ganho')
    AND NEW.service_id IS NULL
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();

DROP TRIGGER IF EXISTS prospects_nao_fica_sem_servico ON public.prospects;
CREATE TRIGGER prospects_nao_fica_sem_servico
  BEFORE UPDATE OF service_id ON public.prospects
  FOR EACH ROW
  WHEN (OLD.service_id IS NOT NULL
    AND NEW.service_id IS NULL
    AND NEW.stage IN ('qualificado', 'ganho')
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();

-- ── 3. Troca do serviço: travada pelo orçamento que saiu; os rascunhos seguem ────────────────────

-- Estados em que o orçamento já saiu para o cliente e o serviço dele vale: Enviado, Vencido (pode
-- ser prorrogado) e Aceito, e os nomes de antes do de-para da US-0058 (20261202230000).
CREATE OR REPLACE FUNCTION public.prospects_servico_travado_pelo_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
       SELECT 1 FROM public.budgets b
        WHERE b.prospect_id = NEW.id
          AND NOT coalesce(b.is_template, false)
          AND b.status::text IN ('sent', 'expired', 'approved', 'active', 'proposal', 'negotiation')
          AND b.service_id IS NOT NULL
          AND b.service_id IS DISTINCT FROM NEW.service_id) THEN
    RAISE EXCEPTION 'O serviço não muda depois que um orçamento da Oportunidade foi enviado ou aceito.'
      USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_servico_travado_pelo_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_servico_travado_pelo_orcamento ON public.prospects;
CREATE TRIGGER prospects_servico_travado_pelo_orcamento
  BEFORE UPDATE OF service_id ON public.prospects
  FOR EACH ROW
  WHEN (NEW.service_id IS DISTINCT FROM OLD.service_id AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_servico_travado_pelo_orcamento();

-- O modelo de receita só fica se for do serviço novo.
CREATE OR REPLACE FUNCTION public.modelo_do_servico(p_modelo uuid, p_servico uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT m.id FROM public.service_revenue_models m WHERE m.id = p_modelo AND m.service_id = p_servico;
$$;

REVOKE ALL ON FUNCTION public.modelo_do_servico(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Definer: o rascunho segue a Oportunidade mesmo que quem troca não edite orçamento.
CREATE OR REPLACE FUNCTION public.prospects_servico_segue_nos_rascunhos()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.budgets b
     SET service_id = NEW.service_id,
         revenue_model_id = public.modelo_do_servico(b.revenue_model_id, NEW.service_id)
   WHERE b.prospect_id = NEW.id
     AND NOT coalesce(b.is_template, false)
     AND b.status::text = 'draft'
     AND b.service_id IS DISTINCT FROM NEW.service_id;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_servico_segue_nos_rascunhos() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_servico_segue_nos_rascunhos ON public.prospects;
CREATE TRIGGER prospects_servico_segue_nos_rascunhos
  AFTER UPDATE OF service_id ON public.prospects
  FOR EACH ROW
  WHEN (NEW.service_id IS DISTINCT FROM OLD.service_id AND NEW.service_id IS NOT NULL)
  EXECUTE FUNCTION public.prospects_servico_segue_nos_rascunhos();

-- ── 4. Orçamento: nasce com o serviço da Oportunidade e não diverge ─────────────────────────────

CREATE OR REPLACE FUNCTION public.servico_da_oportunidade(p_prospect uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.service_id FROM public.prospects p WHERE p.id = p_prospect;
$$;

REVOKE ALL ON FUNCTION public.servico_da_oportunidade(uuid) FROM PUBLIC, anon, authenticated;

-- A pessoa não cria orçamento de Oportunidade sem serviço (a carga de demonstração cria). O nome
-- põe o gatilho depois de `budgets_nasce_na_oportunidade`: a etapa errada é dita primeiro.
CREATE OR REPLACE FUNCTION public.budgets_pede_servico_da_oportunidade()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF public.servico_da_oportunidade(NEW.prospect_id) IS NULL THEN
    RAISE EXCEPTION 'Escolha o serviço da Oportunidade antes de criar o orçamento.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.budgets_pede_servico_da_oportunidade() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS budgets_pede_servico_da_oportunidade ON public.budgets;
CREATE TRIGGER budgets_pede_servico_da_oportunidade
  BEFORE INSERT ON public.budgets
  FOR EACH ROW
  WHEN (NEW.prospect_id IS NOT NULL
    AND NOT coalesce(NEW.is_template, false)
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.budgets_pede_servico_da_oportunidade();

-- O serviço do orçamento é o da Oportunidade: ao nascer e ao voltar a Rascunho (versão nova de um
-- Recusado, depois de a Oportunidade trocar de serviço). Sem serviço na Oportunidade, fica o dele.
CREATE OR REPLACE FUNCTION public.budgets_servico_da_oportunidade()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_servico uuid := public.servico_da_oportunidade(NEW.prospect_id);
BEGIN
  IF v_servico IS NOT NULL AND v_servico IS DISTINCT FROM NEW.service_id THEN
    NEW.service_id := v_servico;
    NEW.revenue_model_id := public.modelo_do_servico(NEW.revenue_model_id, v_servico);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.budgets_servico_da_oportunidade() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS budgets_servico_da_oportunidade ON public.budgets;
CREATE TRIGGER budgets_servico_da_oportunidade
  BEFORE INSERT ON public.budgets
  FOR EACH ROW
  WHEN (NEW.prospect_id IS NOT NULL AND NOT coalesce(NEW.is_template, false))
  EXECUTE FUNCTION public.budgets_servico_da_oportunidade();

DROP TRIGGER IF EXISTS budgets_servico_da_oportunidade_na_versao_nova ON public.budgets;
CREATE TRIGGER budgets_servico_da_oportunidade_na_versao_nova
  BEFORE UPDATE OF status ON public.budgets
  FOR EACH ROW
  WHEN (NEW.status::text = 'draft' AND OLD.status::text <> 'draft'
    AND NEW.prospect_id IS NOT NULL AND NOT coalesce(NEW.is_template, false))
  EXECUTE FUNCTION public.budgets_servico_da_oportunidade();

-- Trocar o serviço no orçamento, a pessoa só pode para o da Oportunidade.
CREATE OR REPLACE FUNCTION public.budgets_servico_nao_diverge()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.service_id IS DISTINCT FROM public.servico_da_oportunidade(NEW.prospect_id) THEN
    RAISE EXCEPTION 'O serviço do orçamento é o da Oportunidade: troque-o na Oportunidade.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.budgets_servico_nao_diverge() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS budgets_servico_nao_diverge ON public.budgets;
CREATE TRIGGER budgets_servico_nao_diverge
  BEFORE UPDATE OF service_id ON public.budgets
  FOR EACH ROW
  WHEN (NEW.service_id IS DISTINCT FROM OLD.service_id
    AND NEW.prospect_id IS NOT NULL
    AND NOT coalesce(NEW.is_template, false)
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.budgets_servico_nao_diverge();

-- ── 5. De-para das Oportunidades que já existem (Cenário 4) ─────────────────────────────────────

-- O vigente é o de `orcamentoVigente` (src/lib/budget/estadoDoOrcamento.ts), na ordem da tela e do
-- MCP (mais recente por `updated_at`): o aceito; senão, o mais recente que não foi recusado.
WITH vigente AS (
  SELECT DISTINCT ON (b.prospect_id) b.prospect_id, b.service_id
    FROM public.budgets b
    JOIN public.prospects p ON p.id = b.prospect_id
   WHERE p.service_id IS NULL
     AND p.stage IN ('qualificado', 'ganho')
     AND NOT coalesce(b.is_template, false)
     AND b.status::text <> 'rejected'
   ORDER BY b.prospect_id, (b.status::text IN ('approved', 'active')) DESC, b.updated_at DESC
)
UPDATE public.prospects p
   SET service_id = v.service_id
  FROM vigente v
 WHERE p.id = v.prospect_id
   AND v.service_id IS NOT NULL;

-- ── 6. O serviço do projeto: a renovação herda; os Ganhos antigos completam o de-para ───────────

-- O serviço do catálogo do projeto: `projects.service_line` guarda o id do serviço em texto (como
-- lê `projeto_no_encerramento_com_renovacao`, 20261203110000), e só vale se for da mesma conta.
CREATE OR REPLACE FUNCTION public.servico_do_projeto(p_project uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.id
    FROM public.projects j
    JOIN public.services s ON s.id::text = j.service_line AND s.tenant_id = j.tenant_id
   WHERE j.id = p_project;
$$;

REVOKE ALL ON FUNCTION public.servico_do_projeto(uuid) FROM PUBLIC, anon, authenticated;

-- A renovação nasce com o serviço do projeto renovado, mesmo que o catálogo o tenha desativado
-- depois: é o que está sendo renovado. O nome põe o gatilho antes de
-- `prospects_exige_servico_ao_nascer_qualificada` e de `prospects_servico_do_catalogo` (BEFORE
-- INSERT roda em ordem alfabética), então a exigência e a conferência do catálogo já veem o serviço.
CREATE OR REPLACE FUNCTION public.prospects_renovacao_herda_servico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.service_id := public.servico_do_projeto(NEW.renovacao_do_projeto_id);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_renovacao_herda_servico() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_de_renovacao_herda_servico ON public.prospects;
CREATE TRIGGER prospects_de_renovacao_herda_servico
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.renovacao_do_projeto_id IS NOT NULL AND NEW.service_id IS NULL)
  EXECUTE FUNCTION public.prospects_renovacao_herda_servico();

-- De-para pelo projeto, depois do de-para pelo orçamento (que prevalece): a renovação ainda sem
-- serviço, em qualquer etapa, pega o do projeto renovado; a qualificada ou em Ganho, o do projeto
-- que o Ganho abriu (o primeiro, se abriu mais de um).
WITH do_projeto AS (
  SELECT p.id,
         coalesce(public.servico_do_projeto(p.renovacao_do_projeto_id),
                  (SELECT public.servico_do_projeto(j.id) FROM public.projects j
                    WHERE j.prospect_id = p.id AND public.servico_do_projeto(j.id) IS NOT NULL
                    ORDER BY j.created_at, j.id LIMIT 1)) AS service_id
    FROM public.prospects p
   WHERE p.service_id IS NULL
     AND (p.stage IN ('qualificado', 'ganho') OR p.renovacao_do_projeto_id IS NOT NULL)
)
UPDATE public.prospects p
   SET service_id = d.service_id
  FROM do_projeto d
 WHERE p.id = d.id
   AND d.service_id IS NOT NULL;
