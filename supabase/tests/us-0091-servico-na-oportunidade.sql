-- US-0091 — o serviço na Oportunidade, provado contra o banco real (ensaio da migration 20261203170000).
--
-- O QUE PROVA (as tentativas rodam pelo papel `authenticated`, como pelo PostgREST; conta, pessoa,
-- serviços e Oportunidades escolhidos por consulta, sem id fixo):
--   d01 de-para: quantas Oportunidades qualificadas ou em Ganho ganharam serviço (e por que as outras não)
--   d02 de-para pelo orçamento: nenhuma com serviço diferente do orçamento aceito, senão do vigente
--   d03 rascunhos que o de-para alinhou; d04 orçamentos que ficaram com serviço diferente da Oportunidade
--   d05 de-para pelo projeto: quantas ganharam o serviço do projeto (Ganho ou renovação), por etapa
--   d06 de-para pelo projeto conferido em até 3: o serviço é o do projeto que o Ganho abriu
--   r00 escolhas: a conta com mais Oportunidades, quem edita Prospecção e orçamento, S1 e S2 ativos,
--       O1 e O2 em andamento e um Ganho antigo sem serviço
--   c01 qualificar sem serviço ........................................ recusado PU001
--   c02 qualificar com serviço ........................................ aceito
--   c03 orçamento novo mandando outro serviço ......................... aceito, c03b nasce com o da Oportunidade
--   c04 trocar o serviço no orçamento ................................. recusado PU001
--   c05 trocar o serviço da Oportunidade com Rascunho ................. aceito, c05b o rascunho segue
--   c06 enviar o orçamento ............................................ aceito
--   c07 trocar o serviço da Oportunidade com orçamento Enviado ........ recusado PU001
--   c08 tirar o serviço da qualificada ................................ recusado PU001
--   c09 serviço de outra conta ........................................ recusado PU001
--   c10 Ganho sem serviço (mark_prospect_won) ......................... recusado PU001
--   c11 Perda sem serviço ............................................. aceito
--   c12 Oportunidade nascendo qualificada sem serviço ................. recusado PU001
--   c13 desfazer Ganho antigo sem serviço (correção) .................. aceito
--   c14 orçamento novo em Oportunidade sem serviço .................... recusado PU001
--   c15 voltar a Ganho sem serviço .................................... recusado PU001
--   c16 abrir a renovação de um projeto com serviço ................... aceito, c16b nasce com o serviço dele
--   c17 abrir a renovação de um projeto sem serviço do catálogo ....... aceito, c17b nasce sem serviço
--   k01 os onze gatilhos presentes
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), guarda o serviço de
-- cada orçamento, aplica a migration dentro dela, faz as provas, mostra um único SELECT com o
-- resultado e termina em ROLLBACK. Ferramenta que faz autocommit por instrução não serve.
--   npx supabase db query --linked -f supabase/tests/us-0091-servico-na-oportunidade.sql
-- (repita se der "connection reset"). Depois de aplicada a migration, apague o bloco dela daqui e
-- as provas d01–d06 passam a mostrar o estado gravado.

BEGIN;

-- O serviço de cada orçamento de Oportunidade antes da migration (para d03).
CREATE TEMP TABLE us0091_antes ON COMMIT DROP AS
SELECT b.id, b.service_id FROM public.budgets b WHERE b.prospect_id IS NOT NULL;

-- ════════════ migration: 20261203170000_servico_na_oportunidade.sql ════════════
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

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS (depois da migration)
-- ════════════════════════════════════════════════════════════════════════════════════════════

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
SELECT pg_temp.us0091_tentar('c13 desfazer o Ganho antigo sem serviço (volta a qualificada)', 'aceito',
  format($q$UPDATE public.prospects SET stage = 'qualificado' WHERE id = %L$q$, current_setting('us0091.g')));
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

-- ---------- resultado (único SELECT final) ----------
SELECT ordem, caso, esperado, resultado,
       CASE WHEN esperado IS NULL THEN '—' WHEN resultado = esperado THEN 'PASSOU' ELSE 'FALHOU' END AS confere,
       detalhe
  FROM us0091_ensaio
 ORDER BY ordem;

ROLLBACK;
