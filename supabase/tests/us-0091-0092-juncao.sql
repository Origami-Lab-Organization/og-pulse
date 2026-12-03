-- US-0091 + US-0092 — ensaio da junção: o serviço na Oportunidade (20261203170000) e a etapa Proposta
-- com o Ganho pelo orçamento (20261203180000), coladas em sequência, com as provas das duas histórias
-- e os casos da junção. Montado a partir de supabase/tests/us-0091-servico-na-oportunidade.sql e
-- supabase/tests/us-0092-proposta-e-ganho.sql (mesmas provas; a c13 da US-0091 segue a decisão de
-- 03/12/2026: o Ganho só sai por Desfazer, que pede Proposta, ou Perda).
--
-- CASOS DA JUNÇÃO (como a pessoa, pelo papel `authenticated`):
--   j00a/j00b o que o de-para das duas deixou (Proposta sem serviço; qualificadas sem serviço com Rascunho)
--   j01 qualificada com serviço: orçamento novo e enviado ........ Proposta, orçamento com o serviço dela
--   j02 trocar o serviço em Proposta (Enviado) .................... recusa PU001
--   j03 tirar o serviço em Proposta ................................ recusa PU001 ("em Proposta")
--   j04 Ganho dela ................................................. Ganho com o valor do orçamento, Aceito
--   j05 mover para Proposta sem serviço ............................ recusa PU001 ("…levá-la a Proposta.")
--   j05b mover para Proposta escolhendo o serviço junto ............ Proposta
--   j06 enviar o Rascunho de qualificada sem serviço ............... recusa PU001; segue qualificada
--   j07 renovação (US-0043) nasce qualificada com o serviço do projeto
--   j08 a renovação: orçamento enviado → Proposta → Ganho .......... orçamento com o serviço do projeto
--   k02 as três guardas do serviço com a etapa Proposta
--
-- COMO RODAR (produção, nada fica gravado): BEGIN, fotos de antes, as duas migrations, as provas e um
-- único SELECT com o resultado; termina em ROLLBACK.
--   npx supabase db query --linked -o csv -f supabase/tests/us-0091-0092-juncao.sql

BEGIN;

-- ---------- foto de antes: US-0091 ----------

-- O serviço de cada orçamento de Oportunidade antes da migration (para d03).
CREATE TEMP TABLE us0091_antes ON COMMIT DROP AS
SELECT b.id, b.service_id FROM public.budgets b WHERE b.prospect_id IS NOT NULL;


-- ---------- foto de antes: US-0092 ----------

-- ---------- foto de antes (como postgres) ----------
CREATE TEMP TABLE us0092_ganhos_antes ON COMMIT DROP AS
  SELECT id, won_on, won_value FROM public.prospects WHERE stage = 'ganho';
CREATE TEMP TABLE us0092_depara_antes ON COMMIT DROP AS
  SELECT DISTINCT p.id FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id
   WHERE p.stage = 'qualificado' AND b.status = 'sent' AND NOT coalesce(b.is_template, false);
CREATE TEMP TABLE us0092_perdas_antes ON COMMIT DROP AS
  SELECT b.id, p.discard_reason FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id
   WHERE p.stage = 'descartado' AND b.status = 'sent' AND NOT coalesce(b.is_template, false);
CREATE TEMP TABLE us0092_ficam_antes ON COMMIT DROP AS
  SELECT DISTINCT p.id, p.stage FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id
   WHERE p.stage IN ('respondeu', 'reuniao_feita') AND b.status = 'sent' AND NOT coalesce(b.is_template, false);

-- ════════════ migration: início — 20261203170000_servico_na_oportunidade.sql ════════════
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

-- ════════════ migration: fim ════════════

-- ════════════ migration: início — 20261203180000_proposta_e_ganho_pelo_orcamento.sql ════════════
-- US-0092 (03/12/2026) — etapa Proposta e Ganho pelo orçamento.
--
-- Decisões do Victor Couto (03/12/2026): a Oportunidade entra em Proposta ao enviar o orçamento ou
-- movida pela pessoa (que confirma o envio do Rascunho); Ganho é o aceite do orçamento enviado, num
-- passo só, e leva o valor dele; Perda recusa o orçamento enviado com o mesmo motivo. Na junção com a
-- US-0091 (decisão 4 e "Decididos"): orçamento recusado ou vencido NÃO devolve a Oportunidade (ela
-- fica em Proposta com o aviso, que a tela mostra); de Proposta só se sai para Ganho ou Perda;
-- desfazer o Ganho volta a Proposta e devolve o orçamento Aceito a Enviado; com mais de um Enviado,
-- a pessoa escolhe qual o cliente aceitou; os Enviados das Perdas antigas viram Recusado. Decididos
-- de 03/12/2026 (depois): aceito um orçamento no Ganho, os outros Enviados viram Recusado com o
-- motivo próprio "outra versão aceita"; o Ganho só sai por Desfazer (→ Proposta) ou Perda; "Aceito"
-- num orçamento de Oportunidade fora de Proposta é recusado (qualificar e enviar antes).
--
-- 1. Etapa `proposta` em `prospects.stage` (CHECK `prospects_stage_valid`), entre `qualificado` e
--    `ganho`; o índice da agenda (`prospects_today_idx`) a inclui entre as etapas de trabalho.
-- 2. Orçamento:
--    - `budgets.motivo_da_recusa`: o motivo da Perda que recusou o orçamento (lista dos motivos de
--      Perda), ou o motivo próprio `outra_versao_aceita` (outro Enviado foi aceito no Ganho), que não
--      é motivo de Perda;
--    - `budgets.estado_da_versao_anterior`: como a versão anterior terminou (Enviado, Recusado ou
--      Vencido) quando o orçamento vira versão nova em Rascunho — o aviso da Proposta continua até a
--      versão nova ser enviada, e a `nova_versao_do_orcamento` apaga o estado (gatilho, sem mexer nela).
-- 3. Regras que já existiam, ajustadas à etapa nova:
--    - `prospects_outcome_rules`: Ganho também a partir de `proposta` (para a pessoa, o gatilho do
--      item 4 restringe a só `proposta`);
--    - `budgets_nasce_na_oportunidade`: o orçamento novo nasce também em Proposta (a Oportunidade
--      qualificada que já tinha um enviado podia criar outro; continua podendo).
-- 4. Travas da pessoa (só `authenticated`/`anon`, na cláusula WHEN, fora das funções definer, como a
--    US-0043 e a US-0091; as funções de estado do orçamento, definer, e esta migration passam). As
--    funções das travas são definer para ler os orçamentos mesmo de quem não tem `orcamento:ler`:
--    - entrar em `proposta` exige um orçamento Enviado (UPDATE e INSERT); desfazer o Ganho entra com
--      o Aceito, que volta a Enviado (item 5);
--    - de `proposta` só se sai para `ganho` ou `descartado` (Perda);
--    - de `ganho` só se sai por Desfazer (→ `proposta`) ou Perda (`descartado`);
--    - "Aceito" num orçamento de Oportunidade fora de Proposta (e de Ganho) é recusado: qualificar e
--      enviar antes. A resposta passa pela `registrar_resposta_do_orcamento` (definer), então a
--      pessoa é reconhecida por `auth.uid()` (o JWT da requisição), não por `current_user`;
--    - Ganho só a partir de `proposta`, com orçamento Enviado (ou já Aceito); o Ganho leva o valor
--      dele (`won_value` = `final_total`). Com mais de um Enviado, vale o escolhido pela pessoa
--      (`mark_prospect_won(..., p_budget_id)`); sem a escolha, o banco recusa. Corrigir data e valor
--      de quem já está em Ganho não muda.
-- 4b. Serviço da Oportunidade também em Proposta (junção com a US-0091, migration 20261203170000,
--    que roda antes desta): entrar em `proposta` sem serviço é recusado como entrar em
--    `qualificado` ou `ganho` (com frase própria: "…para levá-la a Proposta."), e a Oportunidade em
--    Proposta não fica sem serviço. Não há dispensa de origem `proposta` (de Proposta não se volta).
--    `prospects_exige_servico` e os três gatilhos dela são recriados a partir da versão da 170000 (a
--    de produção ainda não existe), só com a etapa `proposta`.
-- 5. Efeitos (para todos, sempre que a transição acontece):
--    - Ganho a partir de Proposta aceita o orçamento (o escolhido, ou o único Enviado) na mesma
--      transação, e os outros Enviados viram Recusado com o motivo `outra_versao_aceita`;
--    - desfazer o Ganho (Ganho → Proposta) devolve o Aceito a Enviado; o Ganho de antes da US-0092
--      sem orçamento Aceito nem Enviado não tem Proposta para onde voltar e volta a "Oportunidade
--      qualificada", como antes;
--    - Perda recusa todo orçamento Enviado da Oportunidade, com o motivo da Perda;
--    - orçamento Enviado (enviar ou prorrogar) leva a Oportunidade qualificada a Proposta; enviado
--      pela pessoa numa qualificada sem serviço (as de antes da US-0091), é recusado com a frase do
--      serviço, como mover para Proposta.
--    O estado do orçamento continua mudando só com a marca `pulse.orcamento_estado` (US-0058); os
--    gatilhos ligam a marca e a devolvem como estava.
-- 6. `mark_prospect_won` ganha `p_budget_id` (o orçamento que o cliente aceitou), com padrão nulo.
--    Recriada a partir da versão em PRODUÇÃO (pg_get_functiondef, 03/12/2026), só com o parâmetro e
--    a marca `pulse.orcamento_do_ganho`, que `orcamento_do_ganho` lê.
-- 7. De-para: (a) Oportunidades qualificadas com orçamento Enviado vão para Proposta, com a data do
--    envio no histórico de etapa; (b) os orçamentos Enviados de Oportunidades em Perda viram
--    Recusado, com o motivo da Perda. As demais (inclusive Respondeu e Reunião feita com Enviado)
--    ficam onde estão; os Ganhos não mudam.
--
-- Compatibilidade com o front em produção (ADR-0026: esta migration roda no build da Vercel, antes
-- de o front novo ser publicado; na janela do build, e nas abas abertas antes do deploy, o front
-- antigo conversa com este banco):
--   (a) o front antigo não conhece `proposta`: as Oportunidades em Proposta (as 3 do de-para e as que
--       forem enviadas na janela) somem das colunas do quadro dele e a ficha mostra a etapa crua
--       ("proposta"); nada quebra (as colunas saem de uma lista fixa e o rótulo cai no próprio valor);
--   (b) o Ganho do front antigo chama `mark_prospect_won` com três argumentos nomeados: o PostgREST
--       resolve na função nova (o `p_budget_id` tem padrão nulo). Como ele só marca Ganho de Reunião
--       feita ou Oportunidade qualificada, o banco recusa com a frase do PU001 ("Ganho só a partir
--       de Proposta…"), que ele já mostra no aviso; nada é gravado pela metade;
--   (c) enviar orçamento, registrar Perda e criar orçamento continuam funcionando e já seguem a regra
--       nova (vão para Proposta; recusam o Enviado); "Aceito" na página do orçamento continua
--       gravando pela `registrar_resposta_do_orcamento` (o Ganho depois leva esse Aceito).
--   Escolhido em vez de expandir/contrair em dois deploys: a recusa é limpa, o Ganho é raro (41 em
--   dois meses e meio) e recarregar a página resolve; em dois deploys, o banco aceitaria por dias o
--   Ganho sem orçamento pelo MCP e por abas antigas, que é o que a história fecha.
--
-- Rollback: supabase/rollback/20261203180000_proposta_e_ganho_pelo_orcamento_rollback.sql

-- ── 1. Etapa Proposta ─────────────────────────────────────────────────────────────────────────

ALTER TABLE public.prospects DROP CONSTRAINT IF EXISTS prospects_stage_valid;
ALTER TABLE public.prospects ADD CONSTRAINT prospects_stage_valid CHECK (stage IN (
  'qualificacao', 'a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita',
  'qualificado', 'proposta', 'ganho', 'descartado', 'sem_resposta'));

DROP INDEX IF EXISTS public.prospects_today_idx;
CREATE INDEX prospects_today_idx ON public.prospects (tenant_id, owner_id, next_activity_on)
  WHERE stage IN ('a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita',
                  'qualificado', 'proposta');

-- ── 2. Orçamento: motivo da recusa e a versão anterior ────────────────────────────────────────

ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS motivo_da_recusa text;
ALTER TABLE public.budgets DROP CONSTRAINT IF EXISTS budgets_motivo_da_recusa_valido;
ALTER TABLE public.budgets ADD CONSTRAINT budgets_motivo_da_recusa_valido CHECK (
  motivo_da_recusa IS NULL OR motivo_da_recusa IN (
    'sem_resposta', 'proposta_preco', 'proposta_escopo', 'concorrente', 'sem_orcamento',
    'momento_errado', 'sem_fit', 'sem_interesse', 'contato_invalido', 'pediu_para_parar',
    'outra_versao_aceita'));

COMMENT ON COLUMN public.budgets.motivo_da_recusa IS
  'US-0092: o motivo da Perda que recusou o orçamento enviado (mesma lista de prospects.discard_reason), '
  'ou outra_versao_aceita: outro Enviado da Oportunidade foi aceito no Ganho (não é motivo de Perda).';

ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS estado_da_versao_anterior text;
ALTER TABLE public.budgets DROP CONSTRAINT IF EXISTS budgets_estado_da_versao_anterior_valido;
ALTER TABLE public.budgets ADD CONSTRAINT budgets_estado_da_versao_anterior_valido CHECK (
  estado_da_versao_anterior IS NULL OR estado_da_versao_anterior IN ('sent', 'rejected', 'expired'));

COMMENT ON COLUMN public.budgets.estado_da_versao_anterior IS
  'US-0092: como a versão anterior terminou (sent, rejected ou expired) quando o orçamento virou versão '
  'nova em Rascunho. O aviso da Oportunidade em Proposta (vencido ou recusado) continua até ela ser enviada.';

-- A versão nova (Rascunho a partir de Enviado, Recusado ou Vencido) lembra como a anterior terminou.
CREATE OR REPLACE FUNCTION public.budgets_lembra_a_versao_anterior()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.estado_da_versao_anterior := OLD.status::text;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.budgets_lembra_a_versao_anterior() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS budgets_lembra_a_versao_anterior ON public.budgets;
CREATE TRIGGER budgets_lembra_a_versao_anterior
  BEFORE UPDATE OF status ON public.budgets
  FOR EACH ROW
  WHEN (NEW.status = 'draft' AND OLD.status IN ('sent', 'rejected', 'expired'))
  EXECUTE FUNCTION public.budgets_lembra_a_versao_anterior();

-- ── 3. Regras que já existiam ─────────────────────────────────────────────────────────────────

-- Igual à de 20260928200000, com `proposta` entre as origens do Ganho.
CREATE OR REPLACE FUNCTION public.prospects_outcome_rules()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NEW.stage IS NOT DISTINCT FROM OLD.stage THEN
    RETURN NEW;
  END IF;

  IF NEW.stage = 'ganho' AND OLD.stage NOT IN ('reuniao_feita', 'qualificado', 'proposta') THEN
    RAISE EXCEPTION 'Ganho só a partir de Proposta.'
      USING ERRCODE = 'PU001';
  END IF;

  -- Saindo de um desfecho, o anterior não pode ficar grudado no contato.
  IF OLD.stage = 'ganho' THEN
    NEW.won_on := NULL;
    NEW.won_value := NULL;
  END IF;
  IF OLD.stage = 'descartado' AND NEW.stage <> 'descartado' THEN
    NEW.discard_reason := NULL;
    NEW.discarded_at := NULL;
  END IF;

  IF NEW.stage = 'ganho' THEN
    NEW.won_on := COALESCE(NEW.won_on, hoje);
    NEW.closed_at := COALESCE(NEW.closed_at, now());
    NEW.next_activity_on := NULL;
  ELSIF NEW.stage = 'descartado' THEN
    NEW.discarded_at := COALESCE(NEW.discarded_at, now());
    NEW.closed_at := COALESCE(NEW.closed_at, now());
    NEW.next_activity_on := NULL;
  ELSIF OLD.stage IN ('ganho', 'descartado') THEN
    -- De volta ao trabalho: sem desfecho e com atividade para hoje, como Reabrir.
    NEW.closed_at := NULL;
    NEW.next_activity_on := COALESCE(NEW.next_activity_on, hoje);
  END IF;

  RETURN NEW;
END;
$$;

-- Igual à de 20261202230000, com `proposta` entre as etapas em que o orçamento nasce.
CREATE OR REPLACE FUNCTION public.budgets_nasce_na_oportunidade()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF coalesce(NEW.is_template, false) THEN
    RETURN NEW;
  END IF;
  IF NEW.prospect_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.prospects p
        WHERE p.id = NEW.prospect_id AND p.stage IN ('qualificado', 'proposta', 'ganho')) THEN
    RAISE EXCEPTION 'O orçamento nasce de uma Oportunidade qualificada.' USING ERRCODE = 'PU001';
  END IF;
  NEW.status := 'draft';
  RETURN NEW;
END;
$$;

-- ── 4. Travas da pessoa ───────────────────────────────────────────────────────────────────────

-- O orçamento que o Ganho aceita: o já Aceito, se houver; senão, o Enviado escolhido pela pessoa
-- (marca `pulse.orcamento_do_ganho`, ligada por `mark_prospect_won`); sem escolha, o único Enviado.
-- Com mais de um Enviado e sem escolha, recusa: quem diz qual o cliente aceitou é a pessoa.
CREATE OR REPLACE FUNCTION public.orcamento_do_ganho(p_prospect uuid)
RETURNS public.budgets
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_escolhido uuid := nullif(current_setting('pulse.orcamento_do_ganho', true), '')::uuid;
  v_orcamento public.budgets%ROWTYPE;
  v_enviados integer;
BEGIN
  SELECT b.* INTO v_orcamento FROM public.budgets b
   WHERE b.prospect_id = p_prospect AND NOT coalesce(b.is_template, false) AND b.status = 'approved';
  IF FOUND THEN
    IF v_escolhido IS NOT NULL AND v_escolhido <> v_orcamento.id THEN
      RAISE EXCEPTION 'A Oportunidade já tem um orçamento aceito.' USING ERRCODE = 'PU001';
    END IF;
    RETURN v_orcamento;
  END IF;

  SELECT count(*) INTO v_enviados FROM public.budgets b
   WHERE b.prospect_id = p_prospect AND NOT coalesce(b.is_template, false) AND b.status = 'sent'
     AND (v_escolhido IS NULL OR b.id = v_escolhido);
  IF v_escolhido IS NOT NULL AND v_enviados = 0 THEN
    RAISE EXCEPTION 'O orçamento escolhido não está enviado ao cliente.' USING ERRCODE = 'PU001';
  END IF;
  IF v_enviados > 1 THEN
    RAISE EXCEPTION 'Com mais de um orçamento enviado, escolha qual o cliente aceitou.' USING ERRCODE = 'PU001';
  END IF;

  SELECT b.* INTO v_orcamento FROM public.budgets b
   WHERE b.prospect_id = p_prospect AND NOT coalesce(b.is_template, false) AND b.status = 'sent'
     AND (v_escolhido IS NULL OR b.id = v_escolhido);
  RETURN v_orcamento;
END;
$$;

REVOKE ALL ON FUNCTION public.orcamento_do_ganho(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.oportunidade_tem_orcamento_enviado(p_prospect uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.budgets b
     WHERE b.prospect_id = p_prospect AND NOT coalesce(b.is_template, false) AND b.status = 'sent');
$$;

REVOKE ALL ON FUNCTION public.oportunidade_tem_orcamento_enviado(uuid) FROM PUBLIC, anon, authenticated;

-- Entrar em Proposta: só com orçamento Enviado. O Rascunho vira Enviado pelas ações do orçamento (a
-- tela confirma o envio antes de mover). Desfazer o Ganho entra com o Aceito, que volta a Enviado
-- (`prospects_desfazer_ganho_*`, item 5); sem ele, o desfazer já foi para a qualificada.
CREATE OR REPLACE FUNCTION public.prospects_proposta_exige_orcamento_enviado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.stage = 'ganho' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' OR NOT public.oportunidade_tem_orcamento_enviado(NEW.id) THEN
    RAISE EXCEPTION 'Para ir para Proposta, envie o orçamento ao cliente.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_proposta_exige_orcamento_enviado() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_proposta_exige_orcamento_enviado ON public.prospects;
CREATE TRIGGER prospects_proposta_exige_orcamento_enviado
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'proposta'
    AND OLD.stage IS DISTINCT FROM 'proposta'
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_proposta_exige_orcamento_enviado();

DROP TRIGGER IF EXISTS prospects_proposta_exige_orcamento_ao_nascer ON public.prospects;
CREATE TRIGGER prospects_proposta_exige_orcamento_ao_nascer
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'proposta' AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_proposta_exige_orcamento_enviado();

-- Sair de Proposta: só para Ganho ou Perda (decisão 4, 03/12/2026: "não tem outro caminho").
-- O nome a põe antes do gatilho do BANT (ordem alfabética): a pessoa lê esta frase, não a do BANT.
CREATE OR REPLACE FUNCTION public.prospects_de_proposta_so_para_ganho_ou_perda()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Da Proposta, a Oportunidade só sai para Ganho ou Perda.' USING ERRCODE = 'PU001';
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_de_proposta_so_para_ganho_ou_perda() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_de_proposta_so_para_ganho_ou_perda ON public.prospects;
CREATE TRIGGER prospects_de_proposta_so_para_ganho_ou_perda
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (OLD.stage = 'proposta'
    AND NEW.stage NOT IN ('proposta', 'ganho', 'descartado')
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_de_proposta_so_para_ganho_ou_perda();

-- Sair de Ganho: só por Desfazer (→ Proposta) ou Perda (decidido em 03/12/2026). O nome a põe antes
-- de `prospects_desfazer_ganho_sem_orcamento` (ordem alfabética): o WHEN vê a etapa pedida
-- (`proposta`), não a que o desfazer do Ganho antigo grava (`qualificado`).
CREATE OR REPLACE FUNCTION public.prospects_de_ganho_so_por_desfazer_ou_perda()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Do Ganho, a Oportunidade só sai por Desfazer ganho ou Perda.' USING ERRCODE = 'PU001';
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_de_ganho_so_por_desfazer_ou_perda() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_de_ganho_so_por_desfazer_ou_perda ON public.prospects;
CREATE TRIGGER prospects_de_ganho_so_por_desfazer_ou_perda
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (OLD.stage = 'ganho'
    AND NEW.stage NOT IN ('ganho', 'proposta', 'descartado')
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_de_ganho_so_por_desfazer_ou_perda();

-- "Aceito" só com a Oportunidade em Proposta (ou já em Ganho): fora dela, qualificar e enviar antes
-- (decidido em 03/12/2026). O Ganho aceita o orçamento depois de a Oportunidade ir a Ganho, então
-- passa. A pessoa chega pela `registrar_resposta_do_orcamento` (definer): é reconhecida pelo JWT
-- (`auth.uid()`); o cron, a carga de demonstração e as migrations não têm JWT e passam.
CREATE OR REPLACE FUNCTION public.budgets_aceito_pede_proposta()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR EXISTS (
       SELECT 1 FROM public.prospects p WHERE p.id = NEW.prospect_id AND p.stage IN ('proposta', 'ganho')) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Qualifique a Oportunidade e envie o orçamento antes de registrar o aceite.' USING ERRCODE = 'PU001';
END;
$$;

REVOKE ALL ON FUNCTION public.budgets_aceito_pede_proposta() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS budgets_aceito_pede_proposta ON public.budgets;
CREATE TRIGGER budgets_aceito_pede_proposta
  BEFORE UPDATE OF status ON public.budgets
  FOR EACH ROW
  WHEN (NEW.status = 'approved'
    AND OLD.status IS DISTINCT FROM 'approved'
    AND NEW.prospect_id IS NOT NULL
    AND NOT coalesce(NEW.is_template, false))
  EXECUTE FUNCTION public.budgets_aceito_pede_proposta();

-- Ganho: só de Proposta e com o orçamento Enviado (ou já Aceito), cujo valor ele leva.
CREATE OR REPLACE FUNCTION public.prospects_ganho_pelo_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' OR OLD.stage IS DISTINCT FROM 'proposta' THEN
    RAISE EXCEPTION 'Ganho só a partir de Proposta, com o orçamento enviado ao cliente.' USING ERRCODE = 'PU001';
  END IF;
  v_orcamento := public.orcamento_do_ganho(NEW.id);
  IF v_orcamento.id IS NULL THEN
    RAISE EXCEPTION 'Sem orçamento enviado ao cliente, não há Ganho.' USING ERRCODE = 'PU001';
  END IF;
  NEW.won_value := v_orcamento.final_total;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_ganho_pelo_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_ganho_pelo_orcamento ON public.prospects;
CREATE TRIGGER prospects_ganho_pelo_orcamento
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'ganho'
    AND OLD.stage IS DISTINCT FROM 'ganho'
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_ganho_pelo_orcamento();

DROP TRIGGER IF EXISTS prospects_ganho_pelo_orcamento_ao_nascer ON public.prospects;
CREATE TRIGGER prospects_ganho_pelo_orcamento_ao_nascer
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'ganho' AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_ganho_pelo_orcamento();

-- ── 4b. Serviço da Oportunidade também em Proposta (US-0091) ──────────────────────────────────

-- Versão da 20261203170000 (US-0091), com a frase de Proposta. Só recusa: quem decide quando vale
-- é o WHEN de cada gatilho.
CREATE OR REPLACE FUNCTION public.prospects_exige_servico()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_etapa text := CASE NEW.stage WHEN 'ganho' THEN 'Ganho' WHEN 'proposta' THEN 'Proposta' ELSE 'Oportunidade qualificada' END;
  v_onde text := CASE NEW.stage WHEN 'ganho' THEN 'em Ganho' WHEN 'proposta' THEN 'em Proposta' ELSE 'qualificada' END;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.stage = NEW.stage THEN
    RAISE EXCEPTION 'Escolha outro serviço: a Oportunidade % não fica sem serviço.', v_onde
      USING ERRCODE = 'PU001';
  END IF;
  RAISE EXCEPTION 'Escolha o serviço da Oportunidade para levá-la a %.', v_etapa
    USING ERRCODE = 'PU001';
END;
$$;

-- Voltar de Ganho ou Perda continua sendo correção (como o BANT); de Proposta não se volta, então
-- não há dispensa de origem `proposta`. Desfazer o Ganho (Ganho → Proposta) é correção.
DROP TRIGGER IF EXISTS prospects_exige_servico_para_qualificar ON public.prospects;
CREATE TRIGGER prospects_exige_servico_para_qualificar
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage IN ('qualificado', 'proposta', 'ganho')
    AND NEW.service_id IS NULL
    AND OLD.stage IS DISTINCT FROM NEW.stage
    AND OLD.stage NOT IN ('ganho', 'descartado', 'sem_resposta', 'convertido')
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();

DROP TRIGGER IF EXISTS prospects_exige_servico_ao_nascer_qualificada ON public.prospects;
CREATE TRIGGER prospects_exige_servico_ao_nascer_qualificada
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage IN ('qualificado', 'proposta', 'ganho')
    AND NEW.service_id IS NULL
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();

DROP TRIGGER IF EXISTS prospects_nao_fica_sem_servico ON public.prospects;
CREATE TRIGGER prospects_nao_fica_sem_servico
  BEFORE UPDATE OF service_id ON public.prospects
  FOR EACH ROW
  WHEN (OLD.service_id IS NOT NULL
    AND NEW.service_id IS NULL
    AND NEW.stage IN ('qualificado', 'proposta', 'ganho')
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();

-- ── 5. Efeitos ────────────────────────────────────────────────────────────────────────────────

-- Ganho a partir de Proposta: o Enviado (o escolhido pela pessoa, ou o único) vira Aceito, se nenhum
-- já foi aceito, como a resposta do cliente registrada por `registrar_resposta_do_orcamento`. Os
-- outros Enviados viram Recusado, com o motivo próprio `outra_versao_aceita` (decidido em 03/12/2026).
CREATE OR REPLACE FUNCTION public.prospects_ganho_aceita_o_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE := public.orcamento_do_ganho(NEW.id);
  v_marca text := current_setting('pulse.orcamento_estado', true);
BEGIN
  IF v_orcamento.id IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets
     SET status = 'approved',
         respondido_em = now(),
         respondido_por = public.prospect_employee_da_sessao(v_orcamento.tenant_id)
   WHERE id = v_orcamento.id AND status = 'sent';
  UPDATE public.budgets
     SET status = 'rejected',
         motivo_da_recusa = 'outra_versao_aceita',
         respondido_em = now(),
         respondido_por = public.prospect_employee_da_sessao(v_orcamento.tenant_id)
   WHERE prospect_id = NEW.id
     AND id <> v_orcamento.id
     AND NOT coalesce(is_template, false)
     AND status = 'sent';
  PERFORM set_config('pulse.orcamento_estado', coalesce(v_marca, 'off'), true);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_ganho_aceita_o_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_ganho_aceita_o_orcamento ON public.prospects;
CREATE TRIGGER prospects_ganho_aceita_o_orcamento
  AFTER UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (OLD.stage = 'proposta' AND NEW.stage = 'ganho')
  EXECUTE FUNCTION public.prospects_ganho_aceita_o_orcamento();

-- Perda: nenhum orçamento Enviado sobra; todos viram Recusado, com o motivo da Perda.
CREATE OR REPLACE FUNCTION public.prospects_perda_recusa_o_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_marca text := current_setting('pulse.orcamento_estado', true);
BEGIN
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets
     SET status = 'rejected',
         motivo_da_recusa = NEW.discard_reason,
         respondido_em = now(),
         respondido_por = public.prospect_employee_da_sessao(NEW.tenant_id)
   WHERE prospect_id = NEW.id
     AND NOT coalesce(is_template, false)
     AND status = 'sent';
  PERFORM set_config('pulse.orcamento_estado', coalesce(v_marca, 'off'), true);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_perda_recusa_o_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_perda_recusa_o_orcamento ON public.prospects;
CREATE TRIGGER prospects_perda_recusa_o_orcamento
  AFTER UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'descartado' AND OLD.stage IS DISTINCT FROM 'descartado')
  EXECUTE FUNCTION public.prospects_perda_recusa_o_orcamento();

-- Enviado (enviar ou prorrogar): a Oportunidade qualificada vai para Proposta.
CREATE OR REPLACE FUNCTION public.budgets_enviado_leva_a_proposta()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- A pessoa (JWT) não leva a Proposta a qualificada sem serviço (US-0091): a mesma frase de mover.
  IF auth.uid() IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.prospects p WHERE p.id = NEW.prospect_id AND p.stage = 'qualificado' AND p.service_id IS NULL) THEN
    RAISE EXCEPTION 'Escolha o serviço da Oportunidade para levá-la a Proposta.' USING ERRCODE = 'PU001';
  END IF;
  UPDATE public.prospects SET stage = 'proposta'
   WHERE id = NEW.prospect_id AND stage = 'qualificado';
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.budgets_enviado_leva_a_proposta() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS budgets_enviado_leva_a_proposta ON public.budgets;
CREATE TRIGGER budgets_enviado_leva_a_proposta
  AFTER UPDATE OF status ON public.budgets
  FOR EACH ROW
  WHEN (NEW.status = 'sent'
    AND OLD.status IS DISTINCT FROM 'sent'
    AND NEW.prospect_id IS NOT NULL
    AND NOT coalesce(NEW.is_template, false))
  EXECUTE FUNCTION public.budgets_enviado_leva_a_proposta();

-- Desfazer o Ganho (decidido em 03/12/2026): volta a Proposta e o orçamento Aceito volta a Enviado.
-- O Ganho de antes da US-0092 sem orçamento Aceito nem Enviado não tem Proposta para onde voltar:
-- volta a "Oportunidade qualificada", como antes. Roda antes das travas de `proposta` (ordem do nome).
CREATE OR REPLACE FUNCTION public.prospects_desfazer_ganho_sem_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
       SELECT 1 FROM public.budgets b
        WHERE b.prospect_id = NEW.id AND NOT coalesce(b.is_template, false) AND b.status IN ('approved', 'sent')) THEN
    NEW.stage := 'qualificado';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_desfazer_ganho_sem_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_desfazer_ganho_sem_orcamento ON public.prospects;
CREATE TRIGGER prospects_desfazer_ganho_sem_orcamento
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (OLD.stage = 'ganho' AND NEW.stage = 'proposta')
  EXECUTE FUNCTION public.prospects_desfazer_ganho_sem_orcamento();

CREATE OR REPLACE FUNCTION public.prospects_desfazer_ganho_devolve_o_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_marca text := current_setting('pulse.orcamento_estado', true);
BEGIN
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets
     SET status = 'sent', respondido_em = NULL, respondido_por = NULL
   WHERE prospect_id = NEW.id
     AND NOT coalesce(is_template, false)
     AND status = 'approved';
  PERFORM set_config('pulse.orcamento_estado', coalesce(v_marca, 'off'), true);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_desfazer_ganho_devolve_o_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_desfazer_ganho_devolve_o_orcamento ON public.prospects;
CREATE TRIGGER prospects_desfazer_ganho_devolve_o_orcamento
  AFTER UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (OLD.stage = 'ganho' AND NEW.stage = 'proposta')
  EXECUTE FUNCTION public.prospects_desfazer_ganho_devolve_o_orcamento();

-- ── 6. Ganho com o orçamento escolhido ────────────────────────────────────────────────────────
-- Recriada da versão em produção (pg_get_functiondef em 03/12/2026, a de 20260928200000), com o
-- `p_budget_id` (padrão nulo: o front antigo, com três argumentos, cai aqui) e a marca que
-- `orcamento_do_ganho` lê. As regras do Ganho continuam nos gatilhos (INVOKER: rodam como a pessoa).

DROP FUNCTION IF EXISTS public.mark_prospect_won(uuid, date, numeric);
CREATE OR REPLACE FUNCTION public.mark_prospect_won(
  p_prospect_id uuid, p_won_on date, p_value numeric DEFAULT NULL::numeric, p_budget_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_won_on IS NULL THEN
    RAISE EXCEPTION 'Informe a data do ganho.' USING ERRCODE = 'PU001';
  END IF;
  IF p_won_on > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'A data do ganho não pode ser futura.' USING ERRCODE = 'PU001';
  END IF;
  IF p_value < 0 THEN
    RAISE EXCEPTION 'O valor do ganho não pode ser negativo.' USING ERRCODE = 'PU001';
  END IF;

  -- O histórico de etapa data a mudança pelo dia do fechamento (ver prospect_stage_changes_record).
  PERFORM set_config('prospeccao.data_da_etapa', p_won_on::text, true);
  -- US-0092: o orçamento que o cliente aceitou (obrigatório com mais de um Enviado).
  PERFORM set_config('pulse.orcamento_do_ganho', coalesce(p_budget_id::text, ''), true);

  UPDATE public.prospects
     SET stage = 'ganho', won_on = p_won_on, won_value = p_value
   WHERE id = p_prospect_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contato de prospecção não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM set_config('pulse.orcamento_do_ganho', '', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.mark_prospect_won(uuid, date, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_prospect_won(uuid, date, numeric, uuid) TO authenticated, service_role;

-- ── 7. De-para ────────────────────────────────────────────────────────────────────────────────
-- (a) Cenário 6: a data no histórico de etapa é a do envio mais recente (no fuso da empresa).

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.id, max(coalesce(b.enviado_em, b.updated_at)) AS enviado
      FROM public.prospects p
      JOIN public.budgets b ON b.prospect_id = p.id
     WHERE p.stage = 'qualificado'
       AND b.status = 'sent'
       AND NOT coalesce(b.is_template, false)
     GROUP BY p.id
  LOOP
    PERFORM set_config('prospeccao.data_da_etapa', ((r.enviado AT TIME ZONE 'America/Sao_Paulo')::date)::text, true);
    UPDATE public.prospects SET stage = 'proposta' WHERE id = r.id;
  END LOOP;
  PERFORM set_config('prospeccao.data_da_etapa', '', true);
END;
$$;

-- (b) Os Enviados das Perdas viram Recusado, com o motivo da Perda (mesma regra do gatilho da Perda).
DO $$
BEGIN
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets b
     SET status = 'rejected',
         motivo_da_recusa = p.discard_reason,
         respondido_em = coalesce(p.discarded_at, now())
    FROM public.prospects p
   WHERE p.id = b.prospect_id
     AND p.stage = 'descartado'
     AND b.status = 'sent'
     AND NOT coalesce(b.is_template, false);
  PERFORM set_config('pulse.orcamento_estado', 'off', true);
END;
$$;

-- ════════════ migration: fim ════════════

CREATE TEMP TABLE us_juncao (ordem serial, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us_juncao TO authenticated;
GRANT USAGE ON SEQUENCE us_juncao_ordem_seq TO authenticated;

-- Logo depois das duas migrations (como postgres): o que o de-para das duas deixou.
INSERT INTO us_juncao (prova, resultado, detalhe)
SELECT 'j00a de-para: Oportunidades em Proposta sem serviço depois das duas migrations', count(*)::text,
       coalesce(json_agg(coalesce(p.title, c.name))::text, '[]')
  FROM public.prospects p JOIN public.prospect_companies c ON c.id = p.company_id
 WHERE p.stage = 'proposta' AND p.service_id IS NULL;
INSERT INTO us_juncao (prova, resultado, detalhe)
SELECT 'j00b qualificadas sem serviço com orçamento em Rascunho (enviar pede o serviço antes)', count(DISTINCT p.id)::text, 'Oportunidades'
  FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id
 WHERE p.stage = 'qualificado' AND p.service_id IS NULL AND b.status = 'draft' AND NOT coalesce(b.is_template, false);

-- ════════════ provas da US-0091: logo depois das migrations ════════════
CREATE TEMP TABLE us0091_ensaio (ordem serial, caso text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us0091_ensaio TO authenticated;
GRANT USAGE ON SEQUENCE us0091_ensaio_ordem_seq TO authenticated;

-- ---------- de-para (logo depois da migration, antes de qualquer prova) ----------
INSERT INTO us0091_ensaio (caso, resultado, detalhe)
SELECT 'd01 de-para: Oportunidades qualificadas ou em Ganho que ganharam serviço (pelo orçamento ou pelo projeto)',
       count(*) FILTER (WHERE p.service_id IS NOT NULL)::text,
       json_build_object(
         'qualificadas_ou_ganho', count(*),
         'com_orcamento', count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = p.id AND NOT coalesce(b.is_template, false))),
         'com_orcamento_sem_servico_no_orcamento', count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = p.id AND NOT coalesce(b.is_template, false))
                                                                   AND NOT EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = p.id AND b.service_id IS NOT NULL)),
         'sem_orcamento', count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = p.id AND NOT coalesce(b.is_template, false))),
         'ficaram_sem_servico_qualificado', count(*) FILTER (WHERE p.service_id IS NULL AND p.stage = 'qualificado'),
         'ficaram_sem_servico_ganho', count(*) FILTER (WHERE p.service_id IS NULL AND p.stage = 'ganho'),
         'fora_de_qualificado_e_ganho_com_servico', (SELECT count(*) FROM public.prospects o WHERE o.service_id IS NOT NULL AND o.stage NOT IN ('qualificado', 'ganho')))::text
  FROM public.prospects p
 WHERE p.stage IN ('qualificado', 'ganho');

-- O serviço da Oportunidade é o do orçamento aceito, senão o do vigente, sempre que esse orçamento
-- tem serviço (sem serviço no orçamento, quem decide é o de-para pelo projeto: d05, d06).
INSERT INTO us0091_ensaio (caso, esperado, resultado, detalhe)
SELECT 'd02 de-para pelo orçamento: qualificadas ou em Ganho com serviço diferente do orçamento vigente',
       '0',
       count(*) FILTER (WHERE pr.service_id IS DISTINCT FROM v.service_id)::text,
       json_build_object('com_orcamento_vigente_com_servico', count(*))::text
  FROM public.prospects pr
  CROSS JOIN LATERAL (
    SELECT b.service_id FROM public.budgets b
     WHERE b.prospect_id = pr.id AND NOT coalesce(b.is_template, false) AND b.status::text <> 'rejected'
     ORDER BY (b.status::text IN ('approved', 'active')) DESC, b.updated_at DESC LIMIT 1) v
 WHERE pr.stage IN ('qualificado', 'ganho')
   AND v.service_id IS NOT NULL;

INSERT INTO us0091_ensaio (caso, resultado, detalhe)
SELECT 'd03 rascunhos alinhados ao serviço da Oportunidade pelo de-para',
       count(*)::text,
       'orçamentos cujo serviço mudou na migration'
  FROM us0091_antes a JOIN public.budgets b ON b.id = a.id
 WHERE b.service_id IS DISTINCT FROM a.service_id;

INSERT INTO us0091_ensaio (caso, resultado, detalhe)
SELECT 'd04 orçamentos de Oportunidade com serviço diferente do dela (depois do de-para)',
       count(*)::text,
       coalesce(json_object_agg(st, n)::text, '{}')
  FROM (SELECT b.status::text AS st, count(*) AS n FROM public.budgets b JOIN public.prospects p ON p.id = b.prospect_id
         WHERE NOT coalesce(b.is_template, false) AND b.service_id IS NOT NULL AND p.service_id IS NOT NULL
           AND b.service_id <> p.service_id GROUP BY 1) x;

-- O de-para pelo projeto vem depois do de-para pelo orçamento: as que têm orçamento com serviço
-- ficaram com ele; as outras que têm serviço vieram do projeto.
INSERT INTO us0091_ensaio (caso, resultado, detalhe)
SELECT 'd05 de-para pelo projeto: Oportunidades que ganharam o serviço do projeto',
       count(*)::text,
       coalesce((SELECT json_object_agg(st, n) FROM (
         SELECT p2.stage::text || CASE WHEN p2.renovacao_do_projeto_id IS NOT NULL THEN ' (renovação)' ELSE '' END AS st, count(*) AS n
           FROM public.prospects p2
          WHERE p2.service_id IS NOT NULL
            AND (p2.stage IN ('qualificado', 'ganho') OR p2.renovacao_do_projeto_id IS NOT NULL)
            AND NOT EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = p2.id AND NOT coalesce(b.is_template, false)
                              AND b.status::text <> 'rejected' AND b.service_id IS NOT NULL)
          GROUP BY 1) x)::text, '{}')
  FROM public.prospects p
 WHERE p.service_id IS NOT NULL
   AND (p.stage IN ('qualificado', 'ganho') OR p.renovacao_do_projeto_id IS NOT NULL)
   AND NOT EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = p.id AND NOT coalesce(b.is_template, false)
                     AND b.status::text <> 'rejected' AND b.service_id IS NOT NULL);

INSERT INTO us0091_ensaio (caso, esperado, resultado, detalhe)
SELECT 'd06 de-para pelo projeto conferido: ' || coalesce(pr.title, co.name),
       'ok',
       CASE WHEN pr.service_id = j.servico THEN 'ok' ELSE 'DIVERGE' END,
       json_build_object('etapa', pr.stage, 'servico', s.name, 'projeto', j.name)::text
  FROM public.prospects pr
  JOIN public.prospect_companies co ON co.id = pr.company_id
  JOIN public.services s ON s.id = pr.service_id
  CROSS JOIN LATERAL (
    SELECT pj.name, public.servico_do_projeto(pj.id) AS servico FROM public.projects pj
     WHERE pj.prospect_id = pr.id AND public.servico_do_projeto(pj.id) IS NOT NULL
     ORDER BY pj.created_at, pj.id LIMIT 1) j
 WHERE pr.stage IN ('qualificado', 'ganho')
   AND NOT EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = pr.id AND b.service_id IS NOT NULL)
 ORDER BY pr.won_on DESC NULLS LAST
 LIMIT 3;

-- ════════════ provas da US-0092 ════════════
CREATE TEMP TABLE us0092_ensaio (ordem serial, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us0092_ensaio TO authenticated;
GRANT USAGE ON SEQUENCE us0092_ensaio_ordem_seq TO authenticated;

SELECT set_config('us0092.hoje', ((now() AT TIME ZONE 'America/Sao_Paulo')::date)::text, true);

-- ---------- logo depois da migration (como postgres) ----------
INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
SELECT 'r17 os Ganhos de antes da migration não mudam', '0 diferentes',
       count(*) FILTER (WHERE p.id IS NULL OR p.stage <> 'ganho' OR p.won_on IS DISTINCT FROM a.won_on OR p.won_value IS DISTINCT FROM a.won_value) || ' diferentes',
       count(*) || ' Ganhos conferidos'
  FROM us0092_ganhos_antes a LEFT JOIN public.prospects p ON p.id = a.id;

INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
SELECT 'r20 de-para: as qualificadas com Enviado foram para Proposta', (SELECT count(*) FROM us0092_depara_antes) || ' em Proposta',
       count(*) FILTER (WHERE p.stage = 'proposta') || ' em Proposta',
       json_build_object(
         'qualificadas_com_enviado_depois', (SELECT count(*) FROM public.prospects q WHERE q.stage = 'qualificado'
             AND EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = q.id AND b.status = 'sent' AND NOT coalesce(b.is_template, false))),
         'historico', (SELECT json_agg(json_build_object('de', c.from_stage, 'dia', c.occurred_on)) FROM public.prospect_stage_changes c
                        JOIN us0092_depara_antes d ON d.id = c.prospect_id WHERE c.to_stage = 'proposta'))::text
  FROM us0092_depara_antes d JOIN public.prospects p ON p.id = d.id;

INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
SELECT 'r28 de-para: os Enviados das Perdas viram Recusado com o motivo da Perda',
       (SELECT count(*) FROM us0092_perdas_antes) || ' recusados com o motivo; 0 Enviados em Perda',
       count(*) FILTER (WHERE b.status = 'rejected' AND b.motivo_da_recusa = a.discard_reason) || ' recusados com o motivo; '
         || (SELECT count(*) FROM public.prospects p JOIN public.budgets x ON x.prospect_id = p.id
              WHERE p.stage = 'descartado' AND x.status = 'sent' AND NOT coalesce(x.is_template, false)) || ' Enviados em Perda',
       (SELECT json_agg(json_build_object('motivo', b2.motivo_da_recusa, 'respondido_em', b2.respondido_em)) FROM public.budgets b2
         JOIN us0092_perdas_antes a2 ON a2.id = b2.id)::text
  FROM us0092_perdas_antes a JOIN public.budgets b ON b.id = a.id;

INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
SELECT 'r29 Respondeu e Reunião feita com Enviado ficam onde estão', (SELECT count(*) FROM us0092_ficam_antes) || ' na mesma etapa',
       count(*) FILTER (WHERE p.stage = a.stage) || ' na mesma etapa',
       (SELECT json_agg(stage) FROM us0092_ficam_antes)::text
  FROM us0092_ficam_antes a JOIN public.prospects p ON p.id = a.id;

-- ---------- escolhas por consulta (como postgres) ----------
-- A pessoa: edita a Prospecção e o orçamento e registra a resposta; na conta com mais Oportunidades.
SELECT set_config('us0092.uid', x.user_id::text, true),
       set_config('us0092.tenant', x.tenant_id::text, true),
       set_config('us0092.emp', x.emp::text, true)
  FROM (
    SELECT u.user_id, u.tenant_id, e.id AS emp
      FROM public.user_tenant_roles u
      JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id = u.tenant_id
     WHERE public.has_capability(u.user_id, u.tenant_id, 'prospeccao:editar')
       AND public.has_capability(u.user_id, u.tenant_id, 'orcamento:editar')
       AND public.has_capability(u.user_id, u.tenant_id, 'orcamento:registrar-resposta')
     ORDER BY (SELECT count(*) FROM public.prospects p WHERE p.tenant_id = u.tenant_id) DESC, u.user_id
     LIMIT 1
  ) x;

-- Um Ganho antigo sem orçamento, para a correção de r18 e o desfazer de r26.
SELECT set_config('us0092.ganho_antigo', (
  SELECT p.id::text FROM public.prospects p
   WHERE p.tenant_id::text = current_setting('us0092.tenant', true) AND p.stage = 'ganho'
     AND NOT EXISTS (SELECT 1 FROM public.budgets b WHERE b.prospect_id = p.id)
   ORDER BY p.won_on DESC NULLS LAST, p.id LIMIT 1), true);

-- Um serviço ativo da conta (US-0091: a qualificada tem serviço).
SELECT set_config('us0092.servico', coalesce((
  SELECT s.id::text FROM public.services s LEFT JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.tenant_id::text = current_setting('us0092.tenant', true) AND s.is_active AND coalesce(l.is_active, true)
   ORDER BY s.name, s.id LIMIT 1), ''), true);

-- ---------- preparo: Oportunidades A…K qualificadas, cada uma na sua empresa, e os orçamentos ----------
-- C não tem orçamento; I tem dois (I1 500, I2 900); D vale 12345.67 e H 777; os outros, 1000.
-- Todas com o serviço escolhido acima (US-0091).
DO $prep$
DECLARE
  v_tenant uuid := current_setting('us0092.tenant')::uuid;
  v_emp uuid := current_setting('us0092.emp')::uuid;
  v_letra text;
  v_empresa uuid;
  v_prospect uuid;
  v_orc uuid;
  v_n integer;
  v_servico uuid := nullif(current_setting('us0092.servico'), '')::uuid;
BEGIN
  FOREACH v_letra IN ARRAY ARRAY['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'] LOOP
    INSERT INTO public.prospect_companies (tenant_id, name)
    VALUES (v_tenant, 'Ensaio US-0092 ' || upper(v_letra)) RETURNING id INTO v_empresa;
    INSERT INTO public.prospects (tenant_id, company_id, owner_id, stage, contact_name, service_id)
    VALUES (v_tenant, v_empresa, v_emp, 'qualificado', 'Ensaio US-0092 ' || upper(v_letra), v_servico) RETURNING id INTO v_prospect;
    PERFORM set_config('us0092.' || v_letra, v_prospect::text, true);
    FOR v_n IN 1 .. CASE v_letra WHEN 'c' THEN 0 WHEN 'i' THEN 2 ELSE 1 END LOOP
      INSERT INTO public.budgets (tenant_id, budget_number, title, start_date, prospect_id, final_total, lead_name)
      VALUES (v_tenant, 'ENSAIO-0092-' || upper(v_letra) || v_n, 'Ensaio US-0092 ' || upper(v_letra) || v_n,
              current_date, v_prospect,
              CASE v_letra WHEN 'd' THEN 12345.67 WHEN 'h' THEN 777 WHEN 'i' THEN 400 * v_n + 100 ELSE 1000 END, 'Ensaio US-0092')
      RETURNING id INTO v_orc;
      PERFORM set_config('us0092.' || v_letra || v_n, v_orc::text, true);
    END LOOP;
  END LOOP;
END
$prep$;

-- F em Proposta só com o Rascunho: só o sistema (não a pessoa) consegue deixar assim.
DO $$ BEGIN
  UPDATE public.prospects SET stage = 'proposta' WHERE id = current_setting('us0092.f')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('preparo: F em Proposta (como postgres)', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- K em Reunião feita com o orçamento Enviado (como as 4 de produção que ficam onde estão): só o
-- sistema deixa assim. O envio leva K a Proposta; o postgres a devolve a Reunião feita.
DO $$ BEGIN
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets SET status = 'sent', enviado_em = now() WHERE id = current_setting('us0092.k1')::uuid;
  PERFORM set_config('pulse.orcamento_estado', 'off', true);
  UPDATE public.prospects SET stage = 'reuniao_feita' WHERE id = current_setting('us0092.k')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('preparo: K em Reunião feita com Enviado (como postgres)', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
SELECT 'r00 escolhas', 'ok',
       CASE WHEN current_setting('us0092.uid', true) > '' AND current_setting('us0092.i2', true) > ''
                 AND current_setting('us0092.servico', true) > '' THEN 'ok' ELSE 'FALTA DADO' END,
       json_build_object('pessoa', (SELECT nome FROM public.employees WHERE id::text = current_setting('us0092.emp', true)),
                         'servico', (SELECT name FROM public.services WHERE id::text = current_setting('us0092.servico', true)),
                         'k', (SELECT p.stage || ' · ' || b.status FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id
                                WHERE p.id::text = current_setting('us0092.k', true)),
                         'ganho_antigo', current_setting('us0092.ganho_antigo', true))::text;

-- Pessoa da vez: as tentativas rodam pelo papel `authenticated`, como pelo PostgREST.
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0092.uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

-- ---------- Cenário 1 ----------
DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.a1')::uuid, NULL);
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r01 enviar o Rascunho de A leva a Oportunidade a Proposta', 'proposta', stage FROM public.prospects WHERE id = current_setting('us0092.a')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r01 enviar o Rascunho de A leva a Oportunidade a Proposta', 'proposta', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Cenário 2 ----------
DO $$ BEGIN
  UPDATE public.prospects SET stage = 'proposta' WHERE id = current_setting('us0092.b')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r02 mover B (só Rascunho) direto para Proposta', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r02 mover B (só Rascunho) direto para Proposta', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.set_prospect_stage(current_setting('us0092.c')::uuid, 'proposta', NULL);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r03 mover C (sem orçamento) para Proposta', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r03 mover C (sem orçamento) para Proposta', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO public.prospects (tenant_id, company_id, owner_id, stage, contact_name)
  SELECT tenant_id, company_id, owner_id, 'proposta', 'Ensaio US-0092 nasce em Proposta'
    FROM public.prospects WHERE id = current_setting('us0092.c')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r04 Oportunidade nova nascendo em Proposta', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r04 Oportunidade nova nascendo em Proposta', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.b1')::uuid, NULL);
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r05 confirmado o envio, o Rascunho de B vira Enviado e B vai a Proposta', 'proposta', stage FROM public.prospects WHERE id = current_setting('us0092.b')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r05 confirmado o envio, o Rascunho de B vira Enviado e B vai a Proposta', 'proposta', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Decisão 1: de Proposta só para Ganho ou Perda ----------
DO $$ BEGIN
  UPDATE public.prospects SET stage = 'qualificado' WHERE id = current_setting('us0092.b')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r06 voltar B de Proposta para Oportunidade qualificada (a frase é a da trava, não a do BANT)', 'recusa PU001 Da Proposta, a Oportunidade só sai para Ganho ou Perda.', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r06 voltar B de Proposta para Oportunidade qualificada (a frase é a da trava, não a do BANT)', 'recusa PU001 Da Proposta, a Oportunidade só sai para Ganho ou Perda.', 'recusa ' || SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.set_prospect_stage(current_setting('us0092.b')::uuid, 'reuniao_feita', current_setting('us0092.hoje')::date);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r06b voltar B de Proposta para Reunião feita (set_prospect_stage)', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r06b voltar B de Proposta para Reunião feita (set_prospect_stage)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v_orc uuid; v_estado text; BEGIN
  INSERT INTO public.budgets (tenant_id, budget_number, title, start_date, prospect_id, final_total, lead_name)
  VALUES (current_setting('us0092.tenant')::uuid, 'ENSAIO-0092-B2', 'Ensaio US-0092 B2', current_date, current_setting('us0092.b')::uuid, 2000, 'Ensaio US-0092')
  RETURNING id, status::text INTO v_orc, v_estado;
  PERFORM set_config('us0092.b2', v_orc::text, true);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r07 orçamento novo de B nasce com B em Proposta', 'draft', v_estado);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r07 orçamento novo de B nasce com B em Proposta', 'draft', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Cenário 3: recusado ou vencido não devolve ----------
DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.b2')::uuid, NULL);
  PERFORM public.registrar_resposta_do_orcamento(current_setting('us0092.b1')::uuid, false);
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r08 B com dois Enviados: recusar um não devolve', 'proposta', stage FROM public.prospects WHERE id = current_setting('us0092.b')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r08 B com dois Enviados: recusar um não devolve', 'proposta', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;
-- O vencimento é do cron (sem pessoa): a validade de B2 passa e o cron roda.
DO $$ DECLARE v_estado text; BEGIN
  UPDATE public.budgets SET valid_until = current_setting('us0092.hoje')::date - 1 WHERE id = current_setting('us0092.b2')::uuid;
  PERFORM public.vencer_orcamentos();
  SELECT status::text INTO v_estado FROM public.budgets WHERE id = current_setting('us0092.b2')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  SELECT 'r09 o outro Enviado vence (cron): B fica em Proposta', 'proposta expired', stage || ' ' || v_estado, 'etapa e estado do orçamento'
    FROM public.prospects WHERE id = current_setting('us0092.b')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r09 o outro Enviado vence (cron): B fica em Proposta', 'proposta expired', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0092.uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  PERFORM public.registrar_resposta_do_orcamento(current_setting('us0092.a1')::uuid, false);
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r10 recusar o único Enviado de A: A fica em Proposta', 'proposta', stage FROM public.prospects WHERE id = current_setting('us0092.a')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r10 recusar o único Enviado de A: A fica em Proposta', 'proposta', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  PERFORM public.nova_versao_do_orcamento(current_setting('us0092.a1')::uuid);
  PERFORM public.nova_versao_do_orcamento(current_setting('us0092.b2')::uuid);
  SELECT string_agg(b.status::text || ' v' || b.versao || ' ' || coalesce(b.estado_da_versao_anterior, '-'), ' | ' ORDER BY b.budget_number) INTO v
    FROM public.budgets b WHERE b.id IN (current_setting('us0092.a1')::uuid, current_setting('us0092.b2')::uuid);
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  SELECT 'r10b nova versão do Recusado (A1) e do Vencido (B2): Rascunho que lembra como a anterior terminou',
         'draft v2 rejected | draft v2 expired · proposta proposta', v || ' · ' || string_agg(p.stage, ' ' ORDER BY p.contact_name), 'A1 | B2 · etapa de A e B'
    FROM public.prospects p WHERE p.id IN (current_setting('us0092.a')::uuid, current_setting('us0092.b')::uuid);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r10b nova versão do Recusado (A1) e do Vencido (B2): Rascunho que lembra como a anterior terminou', 'draft v2 rejected | draft v2 expired · proposta proposta', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.a1')::uuid, NULL);
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r10c enviar a nova versão de A: Enviado, A em Proposta', 'sent proposta', b.status::text || ' ' || p.stage
    FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id
   WHERE p.id = current_setting('us0092.a')::uuid AND b.id = current_setting('us0092.a1')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r10c enviar a nova versão de A: Enviado, A em Proposta', 'sent proposta', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Cenário 4 ----------
DO $$ BEGIN
  PERFORM public.mark_prospect_won(current_setting('us0092.c')::uuid, current_setting('us0092.hoje')::date, 100);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r11 Ganho de C (qualificada, sem orçamento)', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r11 Ganho de C (qualificada, sem orçamento)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- Como o front antigo chama pelo PostgREST: três argumentos nomeados, sem o orçamento.
DO $$ BEGIN
  PERFORM public.mark_prospect_won(p_prospect_id => current_setting('us0092.e')::uuid, p_won_on => current_setting('us0092.hoje')::date, p_value => 100);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r12 Ganho de E (qualificada, com Rascunho; 3 argumentos nomeados)', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r12 Ganho de E (qualificada, com Rascunho; 3 argumentos nomeados)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.mark_prospect_won(current_setting('us0092.f')::uuid, current_setting('us0092.hoje')::date, 100);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r13 Ganho de F (em Proposta só com Rascunho)', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r13 Ganho de F (em Proposta só com Rascunho)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.prospects SET stage = 'ganho', won_on = current_setting('us0092.hoje')::date, won_value = 100
   WHERE id = current_setting('us0092.e')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r14 Ganho por UPDATE direto de E (front antigo)', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r14 Ganho por UPDATE direto de E (front antigo)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.d1')::uuid, NULL);
  PERFORM public.mark_prospect_won(current_setting('us0092.d')::uuid, current_setting('us0092.hoje')::date, 1);
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  SELECT 'r15 Ganho de D em Proposta (informado 1)', 'ganho 12345.67', stage || ' ' || won_value, 'data ' || won_on
    FROM public.prospects WHERE id = current_setting('us0092.d')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r15 Ganho de D em Proposta (informado 1)', 'ganho 12345.67', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  SELECT b.status::text || ' ' || coalesce(b.respondido_por::text = current_setting('us0092.emp'), false)::text INTO v
    FROM public.budgets b WHERE b.id = current_setting('us0092.d1')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  VALUES ('r15b o orçamento de D foi aceito no Ganho, por quem marcou', 'approved true', v, 'status e respondido_por = a pessoa');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r15b o orçamento de D foi aceito no Ganho, por quem marcou', 'approved true', 'erro ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v_antes text; BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.h1')::uuid, NULL);
  PERFORM public.registrar_resposta_do_orcamento(current_setting('us0092.h1')::uuid, true);
  SELECT stage INTO v_antes FROM public.prospects WHERE id = current_setting('us0092.h')::uuid;
  PERFORM public.mark_prospect_won(current_setting('us0092.h')::uuid, current_setting('us0092.hoje')::date, NULL);
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r16 H com o Enviado aceito na página do orçamento: fica em Proposta; Ganho com o valor dele', 'proposta → ganho 777.00',
         v_antes || ' → ' || stage || ' ' || won_value
    FROM public.prospects WHERE id = current_setting('us0092.h')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r16 H com o Enviado aceito na página do orçamento: fica em Proposta; Ganho com o valor dele', 'proposta → ganho 777.00', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v_dia date; v_valor numeric; BEGIN
  IF current_setting('us0092.ganho_antigo', true) IS NULL OR current_setting('us0092.ganho_antigo', true) = '' THEN
    INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r18 corrigir um Ganho antigo sem orçamento', 'grava', 'sem caso');
    RETURN;
  END IF;
  SELECT won_on, won_value INTO v_dia, v_valor FROM public.prospects WHERE id = current_setting('us0092.ganho_antigo')::uuid;
  PERFORM public.mark_prospect_won(current_setting('us0092.ganho_antigo')::uuid, v_dia, v_valor);
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  VALUES ('r18 corrigir um Ganho antigo sem orçamento (mesma data e valor)', 'grava', 'grava', 'data ' || v_dia || ', valor ' || coalesce(v_valor::text, 'sem valor'));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r18 corrigir um Ganho antigo sem orçamento (mesma data e valor)', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Decisão 4: escolher o orçamento aceito ----------
DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.i1')::uuid, NULL);
  PERFORM public.enviar_orcamento(current_setting('us0092.i2')::uuid, NULL);
  PERFORM public.mark_prospect_won(current_setting('us0092.i')::uuid, current_setting('us0092.hoje')::date, NULL);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r21 Ganho de I (dois Enviados) sem escolher o orçamento', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r21 Ganho de I (dois Enviados) sem escolher o orçamento', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  -- O passo anterior desfez os envios (a exceção voltou o bloco): envia de novo.
  IF (SELECT status FROM public.budgets WHERE id = current_setting('us0092.i1')::uuid) = 'draft' THEN
    PERFORM public.enviar_orcamento(current_setting('us0092.i1')::uuid, NULL);
    PERFORM public.enviar_orcamento(current_setting('us0092.i2')::uuid, NULL);
  END IF;
  PERFORM public.mark_prospect_won(current_setting('us0092.i')::uuid, current_setting('us0092.hoje')::date, NULL, current_setting('us0092.i1')::uuid);
  SELECT string_agg(b.status::text || coalesce(':' || b.motivo_da_recusa, ''), ' ' ORDER BY b.budget_number) INTO v
    FROM public.budgets b WHERE b.prospect_id = current_setting('us0092.i')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  SELECT 'r22 Ganho de I escolhendo I1: valor dele, I1 Aceito, I2 Recusado (outra versão aceita)', 'ganho 500.00 · approved rejected:outra_versao_aceita',
         stage || ' ' || won_value || ' · ' || v, 'I1 I2'
    FROM public.prospects WHERE id = current_setting('us0092.i')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r22 Ganho de I escolhendo I1: valor dele, I1 Aceito, I2 Recusado (outra versão aceita)', 'ganho 500.00 · approved rejected:outra_versao_aceita', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.j1')::uuid, NULL);
  PERFORM public.mark_prospect_won(current_setting('us0092.j')::uuid, current_setting('us0092.hoje')::date, NULL, current_setting('us0092.e1')::uuid);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r23 Ganho de J escolhendo o orçamento de outra Oportunidade', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r23 Ganho de J escolhendo o orçamento de outra Oportunidade', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Decisão 3: desfazer o Ganho ----------
DO $$ DECLARE v text; BEGIN
  UPDATE public.prospects SET stage = 'proposta' WHERE id = current_setting('us0092.d')::uuid;
  SELECT b.status::text || ' ' || (b.respondido_em IS NULL) INTO v FROM public.budgets b WHERE b.id = current_setting('us0092.d1')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  SELECT 'r25 desfazer o Ganho de D: Proposta, D1 volta a Enviado', 'proposta sem-data sem-valor · sent true',
         stage || ' ' || coalesce(won_on::text, 'sem-data') || ' ' || coalesce(won_value::text, 'sem-valor') || ' · ' || v, 'etapa, data e valor do Ganho · D1 e respondido_em nulo'
    FROM public.prospects WHERE id = current_setting('us0092.d')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r25 desfazer o Ganho de D: Proposta, D1 volta a Enviado', 'proposta sem-data sem-valor · sent true', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  IF current_setting('us0092.ganho_antigo', true) IS NULL OR current_setting('us0092.ganho_antigo', true) = '' THEN
    INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r26 desfazer o Ganho antigo sem orçamento', 'qualificado', 'sem caso');
    RETURN;
  END IF;
  UPDATE public.prospects SET stage = 'proposta' WHERE id = current_setting('us0092.ganho_antigo')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r26 desfazer o Ganho antigo sem orçamento: volta a Oportunidade qualificada', 'qualificado', stage
    FROM public.prospects WHERE id = current_setting('us0092.ganho_antigo')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r26 desfazer o Ganho antigo sem orçamento: volta a Oportunidade qualificada', 'qualificado', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  PERFORM public.mark_prospect_won(current_setting('us0092.d')::uuid, current_setting('us0092.hoje')::date, NULL);
  SELECT b.status::text INTO v FROM public.budgets b WHERE b.id = current_setting('us0092.d1')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r27 marcar de novo o Ganho de D', 'ganho 12345.67 approved', stage || ' ' || won_value || ' ' || v
    FROM public.prospects WHERE id = current_setting('us0092.d')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r27 marcar de novo o Ganho de D', 'ganho 12345.67 approved', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Decidido em 03/12/2026: o Ganho só sai por Desfazer ou Perda ----------
DO $$ BEGIN
  UPDATE public.prospects SET stage = 'qualificado' WHERE id = current_setting('us0092.d')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r30 tirar D do Ganho para a qualificada (sem Desfazer)', 'recusa PU001 Do Ganho, a Oportunidade só sai por Desfazer ganho ou Perda.', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r30 tirar D do Ganho para a qualificada (sem Desfazer)', 'recusa PU001 Do Ganho, a Oportunidade só sai por Desfazer ganho ou Perda.', 'recusa ' || SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.set_prospect_stage(current_setting('us0092.d')::uuid, 'reuniao_feita', current_setting('us0092.hoje')::date);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r30b tirar D do Ganho para Reunião feita (set_prospect_stage)', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r30b tirar D do Ganho para Reunião feita (set_prospect_stage)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  UPDATE public.prospects
     SET stage = 'descartado', discard_reason = 'proposta_preco', discarded_at = now(), closed_at = now(), next_activity_on = NULL
   WHERE id = current_setting('us0092.d')::uuid;
  SELECT b.status::text INTO v FROM public.budgets b WHERE b.id = current_setting('us0092.d1')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  SELECT 'r30c Perda de D a partir do Ganho', 'descartado approved', stage || ' ' || v, 'etapa de D e estado de D1'
    FROM public.prospects WHERE id = current_setting('us0092.d')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r30c Perda de D a partir do Ganho', 'descartado approved', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Decidido em 03/12/2026: "Aceito" pede a Oportunidade em Proposta ----------
DO $$ BEGIN
  PERFORM public.registrar_resposta_do_orcamento(current_setting('us0092.k1')::uuid, true);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r31 Aceito no Enviado de K (Reunião feita)', 'recusa PU001 Qualifique a Oportunidade e envie o orçamento antes de registrar o aceite.', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r31 Aceito no Enviado de K (Reunião feita)', 'recusa PU001 Qualifique a Oportunidade e envie o orçamento antes de registrar o aceite.', 'recusa ' || SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.registrar_resposta_do_orcamento(current_setting('us0092.e1')::uuid, true);
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r31b Aceito no Rascunho de E (qualificada sem envio)', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r31b Aceito no Rascunho de E (qualificada sem envio)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  PERFORM public.registrar_resposta_do_orcamento(current_setting('us0092.k1')::uuid, false);
  SELECT b.status::text || ' · ' || p.stage INTO v FROM public.budgets b JOIN public.prospects p ON p.id = b.prospect_id
   WHERE b.id = current_setting('us0092.k1')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r31c Recusado no Enviado de K: vale fora de Proposta', 'rejected · reuniao_feita', v);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r31c Recusado no Enviado de K: vale fora de Proposta', 'rejected · reuniao_feita', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Cenário 5 ----------
DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('us0092.g1')::uuid, NULL);
  -- A Perda como a tela e o MCP gravam (discardUpdate em src/lib/prospecting/transitions.ts).
  UPDATE public.prospects
     SET stage = 'descartado', discard_reason = 'proposta_preco', discarded_at = now(), closed_at = now(), next_activity_on = NULL
   WHERE id = current_setting('us0092.g')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado) VALUES ('r19a Perda de G em Proposta', 'grava', 'grava');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r19a Perda de G em Proposta', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  SELECT b.status::text || ' ' || coalesce(b.motivo_da_recusa, 'sem motivo') INTO v FROM public.budgets b WHERE b.id = current_setting('us0092.g1')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  SELECT 'r19b o Enviado de G virou Recusado com o motivo da Perda; nenhum Enviado sobra', 'rejected proposta_preco 0', v || ' ' || count(*),
         'Enviados de G que sobraram no fim'
    FROM public.budgets WHERE prospect_id = current_setting('us0092.g')::uuid AND status = 'sent';
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r19b o Enviado de G virou Recusado com o motivo da Perda; nenhum Enviado sobra', 'rejected proposta_preco 0', 'erro ' || SQLSTATE, SQLERRM);
END $$;

-- Reabrir como a tela e o MCP gravam (reopenUpdate em src/lib/prospecting/transitions.ts).
DO $$ DECLARE v text; BEGIN
  UPDATE public.prospects
     SET stage = 'a_abordar', discard_reason = NULL, discarded_at = NULL, closed_at = NULL, next_activity_on = current_setting('us0092.hoje')::date
   WHERE id = current_setting('us0092.g')::uuid;
  SELECT b.status::text || ' ' || coalesce(b.motivo_da_recusa, 'sem motivo') INTO v FROM public.budgets b WHERE b.id = current_setting('us0092.g1')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado)
  SELECT 'r19c reabrir G (Perda que estava em Proposta): A abordar; G1 segue Recusado', 'a_abordar · rejected proposta_preco', stage || ' · ' || v
    FROM public.prospects WHERE id = current_setting('us0092.g')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r19c reabrir G (Perda que estava em Proposta): A abordar; G1 segue Recusado', 'a_abordar · rejected proposta_preco', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

-- ════════════ provas da US-0091: as tentativas ════════════
-- ---------- escolhas por consulta (como postgres) ----------
-- A conta com mais Oportunidades; a pessoa edita a Prospecção e os orçamentos.
SELECT set_config('us0091.tenant', (SELECT tenant_id::text FROM public.prospects GROUP BY tenant_id ORDER BY count(*) DESC LIMIT 1), true);

SELECT set_config('us0091.quem', u.user_id::text, true),
       set_config('us0091.quem_emp', e.id::text, true)
  FROM public.user_tenant_roles u
  JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id = u.tenant_id
 WHERE u.tenant_id::text = current_setting('us0091.tenant')
   AND public.has_capability(u.user_id, u.tenant_id, 'prospeccao:editar')
   AND public.has_capability(u.user_id, u.tenant_id, 'orcamento:editar')
 ORDER BY e.nome LIMIT 1;

-- Dois serviços ativos (em linha ativa) da conta, e um de outra conta.
DO $$
DECLARE v text[];
BEGIN
  SELECT array_agg(s.id::text ORDER BY s.name) INTO v
    FROM public.services s LEFT JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.tenant_id::text = current_setting('us0091.tenant') AND s.is_active AND coalesce(l.is_active, true);
  PERFORM set_config('us0091.s1', coalesce(v[1], ''), true);
  PERFORM set_config('us0091.s2', coalesce(v[2], ''), true);
  PERFORM set_config('us0091.s_outra_conta', coalesce((SELECT s.id::text FROM public.services s
     WHERE s.tenant_id::text <> current_setting('us0091.tenant') ORDER BY s.id LIMIT 1), ''), true);
END $$;

-- O1: Oportunidade em andamento antes da qualificada; O2: outra; G: um Ganho sem serviço.
SELECT set_config('us0091.o1', coalesce((SELECT pr.id::text FROM public.prospects pr
   WHERE pr.tenant_id::text = current_setting('us0091.tenant')
     AND pr.stage IN ('reuniao_feita', 'reuniao_agendada', 'respondeu', 'em_cadencia', 'a_abordar')
   ORDER BY array_position(ARRAY['reuniao_feita', 'reuniao_agendada', 'respondeu', 'em_cadencia', 'a_abordar'], pr.stage::text), pr.created_at
   LIMIT 1), ''), true);
SELECT set_config('us0091.o2', coalesce((SELECT pr.id::text FROM public.prospects pr
   WHERE pr.tenant_id::text = current_setting('us0091.tenant')
     AND pr.stage IN ('reuniao_feita', 'reuniao_agendada', 'respondeu', 'em_cadencia', 'a_abordar')
     AND pr.id::text <> current_setting('us0091.o1')
   ORDER BY pr.created_at LIMIT 1), ''), true);
SELECT set_config('us0091.g', coalesce((SELECT pr.id::text FROM public.prospects pr
   WHERE pr.tenant_id::text = current_setting('us0091.tenant') AND pr.stage = 'ganho' AND pr.service_id IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.prospects o WHERE o.company_id = pr.company_id AND o.id <> pr.id
                       AND o.stage NOT IN ('ganho', 'descartado', 'sem_resposta', 'convertido'))
   ORDER BY pr.won_on DESC NULLS LAST LIMIT 1), ''), true);

INSERT INTO us0091_ensaio (caso, resultado, detalhe)
SELECT 'r00 escolhas',
       CASE WHEN current_setting('us0091.quem', true) > '' AND current_setting('us0091.s2') > '' AND current_setting('us0091.o1') > ''
                 AND current_setting('us0091.o2') > '' THEN 'ok' ELSE 'FALTA DADO' END,
       json_build_object(
         'pessoa', (SELECT nome FROM public.employees WHERE id::text = current_setting('us0091.quem_emp', true)),
         'S1', (SELECT name FROM public.services WHERE id::text = current_setting('us0091.s1')),
         'S2', (SELECT name FROM public.services WHERE id::text = current_setting('us0091.s2')),
         'O1', (SELECT coalesce(pr.title, co.name) || ' (' || pr.stage || ')' FROM public.prospects pr JOIN public.prospect_companies co ON co.id = pr.company_id WHERE pr.id::text = current_setting('us0091.o1')),
         'O2', (SELECT coalesce(pr.title, co.name) || ' (' || pr.stage || ')' FROM public.prospects pr JOIN public.prospect_companies co ON co.id = pr.company_id WHERE pr.id::text = current_setting('us0091.o2')),
         'Ganho', (SELECT coalesce(pr.title, co.name) FROM public.prospects pr JOIN public.prospect_companies co ON co.id = pr.company_id WHERE pr.id::text = current_setting('us0091.g')),
         'servico_de_outra_conta', current_setting('us0091.s_outra_conta') > '')::text;

-- ---------- preparo (como postgres, desfeito no ROLLBACK) ----------
-- O1 com o BANT que qualifica (as quatro letras confirmadas e aceitas): a prova é do serviço, não do
-- BANT. O2 em Reunião feita, de onde se registra Ganho.
INSERT INTO public.prospect_bant_evidencias (tenant_id, prospect_id, letra, estado, texto, fonte, origem, situacao, created_by, decidida_por, decidida_em)
SELECT current_setting('us0091.tenant')::uuid, current_setting('us0091.o1')::uuid, l, 'confirmado',
       'ensaio US-0091 (desfeito no ROLLBACK)', 'ensaio', 'pessoa', 'aceita',
       current_setting('us0091.quem_emp')::uuid, current_setting('us0091.quem_emp')::uuid, now()
  FROM unnest(ARRAY['B', 'A', 'N', 'T']) AS l;
UPDATE public.prospects SET stage = 'reuniao_feita' WHERE id::text = current_setting('us0091.o2') AND stage <> 'reuniao_feita';

-- Uma tentativa pelo papel da API, com a pessoa da vez. A escrita aceita FICA (até o ROLLBACK final):
-- as provas seguintes dependem dela. A recusa volta só a tentativa (subtransação).
CREATE FUNCTION pg_temp.us0091_tentar(p_caso text, p_esperado text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $f$
DECLARE
  v_n bigint;
  v_res text;
  v_det text;
BEGIN
  BEGIN
    EXECUTE p_sql;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_res := CASE WHEN v_n = 0 THEN 'recusado (0 linhas)' ELSE 'aceito' END;
    v_det := v_n || ' linha(s)';
  EXCEPTION WHEN OTHERS THEN
    v_res := 'recusado ' || SQLSTATE;
    v_det := SQLERRM;
  END;
  INSERT INTO us0091_ensaio (caso, esperado, resultado, detalhe) VALUES (p_caso, p_esperado, v_res, v_det);
END;
$f$;

-- Confere como postgres (depois do RESET ROLE).
CREATE FUNCTION pg_temp.us0091_conferir(p_caso text, p_ok boolean, p_detalhe text)
RETURNS void LANGUAGE sql AS $f$
  INSERT INTO us0091_ensaio (caso, esperado, resultado, detalhe)
  VALUES (p_caso, 'ok', CASE WHEN p_ok THEN 'ok' ELSE 'DIVERGE' END, p_detalhe);
$f$;

-- ---------- como a pessoa (authenticated) ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0091.quem'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

-- Cenário 1: qualificar pede o serviço.
SELECT pg_temp.us0091_tentar('c01 qualificar O1 sem serviço', 'recusado PU001',
  format($q$UPDATE public.prospects SET stage = 'qualificado' WHERE id = %L$q$, current_setting('us0091.o1')));
SELECT pg_temp.us0091_tentar('c02 qualificar O1 com serviço S1 (um UPDATE só, como a tela)', 'aceito',
  format($q$UPDATE public.prospects SET stage = 'qualificado', service_id = %L WHERE id = %L$q$, current_setting('us0091.s1'), current_setting('us0091.o1')));

-- Cenário 3: o orçamento segue o serviço da Oportunidade.
SELECT pg_temp.us0091_tentar('c03 orçamento novo de O1 mandando S2', 'aceito',
  format($q$INSERT INTO public.budgets (tenant_id, budget_number, title, lead_name, start_date, prospect_id, status, service_id)
            VALUES (%L, 'ENSAIO-US0091', 'Ensaio US-0091', 'Ensaio US-0091', current_date, %L, 'draft', %L)$q$,
         current_setting('us0091.tenant'), current_setting('us0091.o1'), current_setting('us0091.s2')));
RESET ROLE;
SELECT pg_temp.us0091_conferir('c03b o orçamento nasceu com S1, o serviço de O1', b.service_id::text = current_setting('us0091.s1'),
       (SELECT name FROM public.services WHERE id = b.service_id))
  FROM public.budgets b WHERE b.budget_number = 'ENSAIO-US0091' AND b.tenant_id::text = current_setting('us0091.tenant');
SELECT set_config('us0091.orc', (SELECT id::text FROM public.budgets WHERE budget_number = 'ENSAIO-US0091' AND tenant_id::text = current_setting('us0091.tenant')), true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.us0091_tentar('c04 trocar o serviço do orçamento para S2', 'recusado PU001',
  format($q$UPDATE public.budgets SET service_id = %L WHERE id = %L$q$, current_setting('us0091.s2'), current_setting('us0091.orc')));
SELECT pg_temp.us0091_tentar('c05 trocar o serviço de O1 para S2 com o orçamento em Rascunho', 'aceito',
  format($q$UPDATE public.prospects SET service_id = %L WHERE id = %L$q$, current_setting('us0091.s2'), current_setting('us0091.o1')));
RESET ROLE;
SELECT pg_temp.us0091_conferir('c05b o rascunho seguiu O1 para S2', b.service_id::text = current_setting('us0091.s2'),
       (SELECT name FROM public.services WHERE id = b.service_id))
  FROM public.budgets b WHERE b.id::text = current_setting('us0091.orc');
SET LOCAL ROLE authenticated;

SELECT pg_temp.us0091_tentar('c06 enviar o orçamento', 'aceito',
  format($q$SELECT public.enviar_orcamento(%L)$q$, current_setting('us0091.orc')));
SELECT pg_temp.us0091_tentar('c07 trocar o serviço de O1 para S1 com o orçamento Enviado', 'recusado PU001',
  format($q$UPDATE public.prospects SET service_id = %L WHERE id = %L$q$, current_setting('us0091.s1'), current_setting('us0091.o1')));
SELECT pg_temp.us0091_tentar('c08 tirar o serviço de O1 (qualificada)', 'recusado PU001',
  format($q$UPDATE public.prospects SET service_id = NULL WHERE id = %L$q$, current_setting('us0091.o1')));
SELECT pg_temp.us0091_tentar('c09 serviço de outra conta em O2', 'recusado PU001',
  format($q$UPDATE public.prospects SET service_id = %L WHERE id = %L$q$, current_setting('us0091.s_outra_conta'), current_setting('us0091.o2')));

-- Ganho também pede o serviço; Perda não.
SELECT pg_temp.us0091_tentar('c10 registrar Ganho de O2 sem serviço (mark_prospect_won)', 'recusado PU001',
  format($q$SELECT public.mark_prospect_won(%L, current_date, NULL)$q$, current_setting('us0091.o2')));
SELECT pg_temp.us0091_tentar('c11 registrar Perda de O2 sem serviço', 'aceito',
  format($q$UPDATE public.prospects SET stage = 'descartado', discard_reason = 'sem_fit', discarded_at = now(), closed_at = now(), next_activity_on = NULL WHERE id = %L$q$,
         current_setting('us0091.o2')));
SELECT pg_temp.us0091_tentar('c12 Oportunidade nova nascendo qualificada sem serviço', 'recusado PU001',
  format($q$INSERT INTO public.prospects (tenant_id, company_id, primary_channel, stage) SELECT tenant_id, company_id, primary_channel, 'qualificado' FROM public.prospects WHERE id = %L$q$,
         current_setting('us0091.o2')));

-- Cenário 4: Ganho antigo sem serviço; voltar dele é correção (não pede); orçamento novo pede.
-- Junção com a US-0092 (decidido em 03/12/2026): o Ganho só sai por Desfazer (que pede Proposta e, no
-- Ganho antigo sem orçamento, volta a qualificada) ou Perda. A volta direta para a qualificada é recusada.
SELECT pg_temp.us0091_tentar('c13a tirar o Ganho antigo sem serviço direto para a qualificada (junção: sem Desfazer)', 'recusado PU001',
  format($q$UPDATE public.prospects SET stage = 'qualificado' WHERE id = %L$q$, current_setting('us0091.g')));
SELECT pg_temp.us0091_tentar('c13 desfazer o Ganho antigo sem serviço (Desfazer pede Proposta; volta a qualificada)', 'aceito',
  format($q$UPDATE public.prospects SET stage = 'proposta' WHERE id = %L$q$, current_setting('us0091.g')));
SELECT pg_temp.us0091_tentar('c14 orçamento novo numa Oportunidade qualificada sem serviço', 'recusado PU001',
  format($q$INSERT INTO public.budgets (tenant_id, budget_number, title, lead_name, start_date, prospect_id, status)
            VALUES (%L, 'ENSAIO-US0091-B', 'Ensaio US-0091', 'Ensaio US-0091', current_date, %L, 'draft')$q$,
         current_setting('us0091.tenant'), current_setting('us0091.g')));
SELECT pg_temp.us0091_tentar('c15 levar de volta a Ganho sem serviço', 'recusado PU001',
  format($q$SELECT public.mark_prospect_won(%L, current_date, NULL)$q$, current_setting('us0091.g')));

RESET ROLE;

-- ---------- renovação (US-0043) herda o serviço do projeto ----------
-- A renovação nasce pela função definer (como pelo `decidir_renovacao`); chamada aqui como postgres,
-- que é o dono dela. P1: projeto da conta com serviço do catálogo e cliente; P2: sem serviço do
-- catálogo. Nenhum com renovação em andamento (senão a função reaproveita a que existe).
SELECT set_config('us0091.p1', coalesce((SELECT j.id::text FROM public.projects j
   WHERE j.tenant_id::text = current_setting('us0091.tenant') AND j.client_id IS NOT NULL
     AND public.servico_do_projeto(j.id) IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.prospects o WHERE o.renovacao_do_projeto_id = j.id)
   ORDER BY j.created_at DESC LIMIT 1), ''), true);
SELECT set_config('us0091.p2', coalesce((SELECT j.id::text FROM public.projects j
   WHERE j.tenant_id::text = current_setting('us0091.tenant') AND j.client_id IS NOT NULL
     AND public.servico_do_projeto(j.id) IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.prospects o WHERE o.renovacao_do_projeto_id = j.id)
   ORDER BY j.created_at DESC LIMIT 1), ''), true);

SELECT pg_temp.us0091_tentar('c16 abrir a renovação de P1 (projeto com serviço)', 'aceito',
  format($q$SELECT set_config('us0091.r1', public.abrir_oportunidade_de_renovacao(%L, %L)::text, true)$q$,
         current_setting('us0091.p1'), current_setting('us0091.quem_emp')));
SELECT pg_temp.us0091_conferir('c16b a renovação de P1 nasceu qualificada com o serviço do projeto',
       pr.stage = 'qualificado' AND pr.service_id = public.servico_do_projeto(current_setting('us0091.p1')::uuid),
       json_build_object('projeto', (SELECT name FROM public.projects WHERE id::text = current_setting('us0091.p1')),
                         'etapa', pr.stage, 'servico', (SELECT name FROM public.services WHERE id = pr.service_id))::text)
  FROM public.prospects pr WHERE pr.id::text = current_setting('us0091.r1', true);
SELECT pg_temp.us0091_tentar('c17 abrir a renovação de P2 (projeto sem serviço do catálogo)', 'aceito',
  format($q$SELECT set_config('us0091.r2', public.abrir_oportunidade_de_renovacao(%L, %L)::text, true)$q$,
         current_setting('us0091.p2'), current_setting('us0091.quem_emp')));
SELECT pg_temp.us0091_conferir('c17b a renovação de P2 nasceu qualificada, sem serviço (pede na ficha)',
       pr.stage = 'qualificado' AND pr.service_id IS NULL,
       json_build_object('projeto', (SELECT name FROM public.projects WHERE id::text = current_setting('us0091.p2')),
                         'service_line', (SELECT service_line FROM public.projects WHERE id::text = current_setting('us0091.p2')))::text)
  FROM public.prospects pr WHERE pr.id::text = current_setting('us0091.r2', true);

-- ---------- o banco tem as peças ----------
SELECT pg_temp.us0091_conferir('k01 gatilhos da US-0091 presentes', count(*) = 11, string_agg(tgname, ', ' ORDER BY tgname))
  FROM pg_trigger
 WHERE NOT tgisinternal
   AND tgname IN ('prospects_servico_do_catalogo', 'prospects_exige_servico_para_qualificar', 'prospects_exige_servico_ao_nascer_qualificada',
                  'prospects_nao_fica_sem_servico', 'prospects_servico_travado_pelo_orcamento', 'prospects_servico_segue_nos_rascunhos',
                  'budgets_pede_servico_da_oportunidade', 'budgets_servico_da_oportunidade', 'budgets_servico_da_oportunidade_na_versao_nova',
                  'budgets_servico_nao_diverge', 'prospects_de_renovacao_herda_servico');

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- JUNÇÃO US-0091 + US-0092 (o serviço na Oportunidade em Proposta)
-- ════════════════════════════════════════════════════════════════════════════════════════════
RESET ROLE;

-- Pessoa e conta: as da US-0092 (edita Prospecção e orçamento, registra resposta).
SELECT set_config('juncao.s2', coalesce((
  SELECT s.id::text FROM public.services s LEFT JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.tenant_id::text = current_setting('us0092.tenant') AND s.is_active AND coalesce(l.is_active, true)
     AND s.id::text <> current_setting('us0092.servico')
   ORDER BY s.name, s.id LIMIT 1), ''), true);

-- L: qualificada com serviço; M: qualificada sem serviço (as de antes da US-0091) com Enviado, que o
-- sistema deixa em Reunião feita; N: qualificada sem serviço com Rascunho. Como postgres.
-- Sem JWT (como o sistema): as provas de antes deixaram o da pessoa na sessão.
SELECT set_config('request.jwt.claims', '{}', true);
DO $prep$
DECLARE
  v_tenant uuid := current_setting('us0092.tenant')::uuid;
  v_emp uuid := current_setting('us0092.emp')::uuid;
  v_letra text;
  v_empresa uuid;
  v_prospect uuid;
  v_orc uuid;
BEGIN
  FOREACH v_letra IN ARRAY ARRAY['l', 'm', 'n'] LOOP
    INSERT INTO public.prospect_companies (tenant_id, name)
    VALUES (v_tenant, 'Ensaio junção ' || upper(v_letra)) RETURNING id INTO v_empresa;
    INSERT INTO public.prospects (tenant_id, company_id, owner_id, stage, contact_name, service_id)
    VALUES (v_tenant, v_empresa, v_emp, 'qualificado', 'Ensaio junção ' || upper(v_letra),
            CASE v_letra WHEN 'l' THEN current_setting('us0092.servico')::uuid END)
    RETURNING id INTO v_prospect;
    PERFORM set_config('juncao.' || v_letra, v_prospect::text, true);
    IF v_letra <> 'l' THEN
      INSERT INTO public.budgets (tenant_id, budget_number, title, start_date, prospect_id, final_total, lead_name)
      VALUES (v_tenant, 'ENSAIO-JUNCAO-' || upper(v_letra) || '1', 'Ensaio junção ' || upper(v_letra), current_date, v_prospect, 1000, 'Ensaio junção')
      RETURNING id INTO v_orc;
      PERFORM set_config('juncao.' || v_letra || '1', v_orc::text, true);
    END IF;
  END LOOP;
  -- M: o envio (sem JWT, como o sistema) leva a Proposta; o postgres a devolve a Reunião feita.
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets SET status = 'sent', enviado_em = now() WHERE id = current_setting('juncao.m1')::uuid;
  PERFORM set_config('pulse.orcamento_estado', 'off', true);
  UPDATE public.prospects SET stage = 'reuniao_feita' WHERE id = current_setting('juncao.m')::uuid;
END
$prep$;

-- P3: projeto da conta com serviço do catálogo e cliente, sem renovação (a US-0091 usou o mais recente).
SELECT set_config('juncao.p3', coalesce((SELECT j.id::text FROM public.projects j
   WHERE j.tenant_id::text = current_setting('us0092.tenant') AND j.client_id IS NOT NULL
     AND public.servico_do_projeto(j.id) IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.prospects o WHERE o.renovacao_do_projeto_id = j.id)
   ORDER BY j.created_at DESC LIMIT 1), ''), true);

INSERT INTO us_juncao (prova, esperado, resultado, detalhe)
SELECT 'j00 escolhas da junção', 'ok',
       CASE WHEN current_setting('juncao.s2') > '' AND current_setting('juncao.p3') > '' AND current_setting('juncao.m1', true) > ''
            THEN 'ok' ELSE 'FALTA DADO' END,
       json_build_object('S2', (SELECT name FROM public.services WHERE id::text = current_setting('juncao.s2')),
                         'P3', (SELECT name FROM public.projects WHERE id::text = current_setting('juncao.p3')),
                         'M', (SELECT stage FROM public.prospects WHERE id::text = current_setting('juncao.m')))::text;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0092.uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

-- Qualificada com serviço → Proposta → Ganho.
DO $$ DECLARE v_orc uuid; v text; BEGIN
  INSERT INTO public.budgets (tenant_id, budget_number, title, lead_name, start_date, prospect_id, status, final_total)
  VALUES (current_setting('us0092.tenant')::uuid, 'ENSAIO-JUNCAO-L1', 'Ensaio junção L', 'Ensaio junção', current_date,
          current_setting('juncao.l')::uuid, 'draft', 1000)
  RETURNING id INTO v_orc;
  PERFORM set_config('juncao.l1', v_orc::text, true);
  PERFORM public.enviar_orcamento(v_orc, NULL);
  SELECT p.stage || ' · ' || (b.service_id = p.service_id)::text INTO v
    FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id WHERE b.id = v_orc;
  INSERT INTO us_juncao (prova, esperado, resultado, detalhe)
  VALUES ('j01 L qualificada com serviço: orçamento novo e enviado → Proposta', 'proposta · true', v, 'etapa · orçamento com o serviço de L');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado, detalhe) VALUES ('j01 L qualificada com serviço: orçamento novo e enviado → Proposta', 'proposta · true', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- Serviço travado em Proposta.
DO $$ BEGIN
  UPDATE public.prospects SET service_id = current_setting('juncao.s2')::uuid WHERE id = current_setting('juncao.l')::uuid;
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j02 trocar o serviço de L em Proposta (orçamento Enviado)', 'recusa PU001 O serviço não muda depois que um orçamento da Oportunidade foi enviado ou aceito.', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j02 trocar o serviço de L em Proposta (orçamento Enviado)', 'recusa PU001 O serviço não muda depois que um orçamento da Oportunidade foi enviado ou aceito.', 'recusa ' || SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.prospects SET service_id = NULL WHERE id = current_setting('juncao.l')::uuid;
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j03 tirar o serviço de L em Proposta', 'recusa PU001 Escolha outro serviço: a Oportunidade em Proposta não fica sem serviço.', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j03 tirar o serviço de L em Proposta', 'recusa PU001 Escolha outro serviço: a Oportunidade em Proposta não fica sem serviço.', 'recusa ' || SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  PERFORM public.mark_prospect_won(current_setting('juncao.l')::uuid, current_setting('us0092.hoje')::date, NULL);
  SELECT p.stage || ' ' || p.won_value || ' ' || b.status INTO v
    FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id WHERE b.id = current_setting('juncao.l1')::uuid;
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j04 Ganho de L em Proposta', 'ganho 1000.00 approved', v);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado, detalhe) VALUES ('j04 Ganho de L em Proposta', 'ganho 1000.00 approved', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- Proposta sem serviço recusada.
DO $$ BEGIN
  UPDATE public.prospects SET stage = 'proposta' WHERE id = current_setting('juncao.m')::uuid;
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j05 mover M (Reunião feita, com Enviado, sem serviço) para Proposta', 'recusa PU001 Escolha o serviço da Oportunidade para levá-la a Proposta.', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j05 mover M (Reunião feita, com Enviado, sem serviço) para Proposta', 'recusa PU001 Escolha o serviço da Oportunidade para levá-la a Proposta.', 'recusa ' || SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  UPDATE public.prospects SET stage = 'proposta', service_id = current_setting('us0092.servico')::uuid WHERE id = current_setting('juncao.m')::uuid;
  SELECT stage || ' · ' || (service_id IS NOT NULL)::text INTO v FROM public.prospects WHERE id = current_setting('juncao.m')::uuid;
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j05b mover M para Proposta escolhendo o serviço no mesmo passo', 'proposta · true', v);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado, detalhe) VALUES ('j05b mover M para Proposta escolhendo o serviço no mesmo passo', 'proposta · true', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.enviar_orcamento(current_setting('juncao.n1')::uuid, NULL);
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j06 enviar o Rascunho de N (qualificada sem serviço)', 'recusa PU001 Escolha o serviço da Oportunidade para levá-la a Proposta.', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j06 enviar o Rascunho de N (qualificada sem serviço)', 'recusa PU001 Escolha o serviço da Oportunidade para levá-la a Proposta.', 'recusa ' || SQLSTATE || ' ' || SQLERRM);
END $$;

DO $$ DECLARE v text; BEGIN
  SELECT p.stage || ' · ' || b.status INTO v FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id
   WHERE b.id = current_setting('juncao.n1')::uuid;
  INSERT INTO us_juncao (prova, esperado, resultado) VALUES ('j06b N segue qualificada, com o Rascunho', 'qualificado · draft', v);
END $$;

-- Renovação (US-0043) herda o serviço do projeto e vai a Proposta e a Ganho.
RESET ROLE;
DO $$ BEGIN
  PERFORM set_config('juncao.r', public.abrir_oportunidade_de_renovacao(current_setting('juncao.p3')::uuid, current_setting('us0092.emp')::uuid)::text, true);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado, detalhe) VALUES ('j07 abrir a renovação de P3', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
INSERT INTO us_juncao (prova, esperado, resultado, detalhe)
SELECT 'j07 a renovação de P3 nasce qualificada com o serviço do projeto', 'qualificado · true',
       pr.stage || ' · ' || (pr.service_id IS NOT DISTINCT FROM public.servico_do_projeto(current_setting('juncao.p3')::uuid) AND pr.service_id IS NOT NULL)::text,
       (SELECT name FROM public.services WHERE id = pr.service_id)
  FROM public.prospects pr WHERE pr.id::text = current_setting('juncao.r', true);
SET LOCAL ROLE authenticated;

DO $$ DECLARE v_orc uuid; BEGIN
  INSERT INTO public.budgets (tenant_id, budget_number, title, lead_name, start_date, prospect_id, status, final_total)
  VALUES (current_setting('us0092.tenant')::uuid, 'ENSAIO-JUNCAO-R1', 'Ensaio junção renovação', 'Ensaio junção', current_date,
          current_setting('juncao.r')::uuid, 'draft', 3000)
  RETURNING id INTO v_orc;
  PERFORM set_config('juncao.r1', v_orc::text, true);
  PERFORM public.enviar_orcamento(v_orc, NULL);
  PERFORM set_config('juncao.r_depois_do_envio', (SELECT p.stage FROM public.prospects p WHERE p.id = current_setting('juncao.r')::uuid), true);
  PERFORM public.mark_prospect_won(current_setting('juncao.r')::uuid, current_setting('us0092.hoje')::date, NULL);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us_juncao (prova, esperado, resultado, detalhe) VALUES ('j08 a renovação: orçamento enviado → Proposta → Ganho', 'proposta → ganho 3000.00 · approved · true', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;
-- Conferido como postgres (`servico_do_projeto` não é da pessoa).
INSERT INTO us_juncao (prova, esperado, resultado, detalhe)
SELECT 'j08 a renovação: orçamento enviado → Proposta → Ganho', 'proposta → ganho 3000.00 · approved · true',
       current_setting('juncao.r_depois_do_envio', true) || ' → ' || p.stage || ' ' || p.won_value || ' · ' || b.status || ' · '
         || (b.service_id = public.servico_do_projeto(current_setting('juncao.p3')::uuid))::text,
       'etapa depois do envio → depois do Ganho · orçamento · com o serviço do projeto'
  FROM public.prospects p JOIN public.budgets b ON b.prospect_id = p.id
 WHERE b.id::text = current_setting('juncao.r1', true);

-- Os gatilhos da junção, com a etapa Proposta.
INSERT INTO us_juncao (prova, esperado, resultado, detalhe)
SELECT 'k02 as guardas do serviço valem em Proposta', '3', count(*)::text, string_agg(t.tgname, ', ' ORDER BY t.tgname)
  FROM pg_trigger t
 WHERE NOT t.tgisinternal
   AND t.tgname IN ('prospects_exige_servico_para_qualificar', 'prospects_exige_servico_ao_nascer_qualificada', 'prospects_nao_fica_sem_servico')
   AND pg_get_triggerdef(t.oid) LIKE '%proposta%';

-- ---------- resultado (único SELECT final) ----------
SELECT x.ensaio, x.ordem, CASE WHEN x.esperado IS NULL THEN '—' WHEN x.resultado = x.esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       x.prova, x.esperado, x.resultado, x.detalhe
  FROM (
    SELECT '1 US-0091' AS ensaio, ordem, caso AS prova, esperado, resultado, detalhe FROM us0091_ensaio
    UNION ALL
    SELECT '2 US-0092', ordem, prova, esperado, resultado, detalhe FROM us0092_ensaio
    UNION ALL
    SELECT '3 junção', ordem, prova, esperado, resultado, detalhe FROM us_juncao
  ) x
 ORDER BY x.ensaio, x.ordem;

ROLLBACK;
