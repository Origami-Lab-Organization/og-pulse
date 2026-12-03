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
