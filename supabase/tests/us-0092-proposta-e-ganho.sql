-- US-0092 — etapa Proposta e Ganho pelo orçamento, provado contra o banco real (ensaio da migration
-- 20261203180000, colada abaixo entre os marcadores "migration: início" e "migration: fim").
-- Atualizado em 03/12/2026 com as decisões do Victor na junção com a US-0091 (sem volta de Proposta,
-- desfazer o Ganho, escolher o orçamento aceito, de-para das Perdas).
--
-- O QUE PROVA (as tentativas rodam pelo papel `authenticated`, como pelo PostgREST; a pessoa é
-- escolhida por consulta: tem prospeccao:editar, orcamento:editar e orcamento:registrar-resposta;
-- as Oportunidades A…J e os orçamentos são criados aqui, como postgres, e somem no ROLLBACK):
--   r00 escolhas
--   Logo depois da migration (como postgres)
--     r17 os Ganhos de antes ........................................... iguais (data e valor)
--     r20 de-para: qualificadas com Enviado ............................. todas em Proposta, com a data do envio
--     r28 de-para: Enviados das Perdas .................................. Recusado com o motivo da Perda
--     r29 Respondeu/Reunião feita com Enviado ........................... ficam onde estão
--   Cenário 1 — enviar leva a Proposta
--     r01 enviar o Rascunho de A (qualificada) .......................... A em Proposta
--   Cenário 2 — mover para Proposta
--     r02 mover B (só Rascunho) direto para Proposta .................... recusa PU001
--     r03 mover C (sem orçamento) pela set_prospect_stage ............... recusa PU001
--     r04 Oportunidade nova nascendo em Proposta ........................ recusa PU001
--     r05 confirmado o envio, o Rascunho de B vira Enviado .............. B em Proposta
--     r07 orçamento novo de B nasce em Proposta ......................... Rascunho
--   Decisão 1 — de Proposta só para Ganho ou Perda
--     r06 voltar B para Oportunidade qualificada ......................... recusa PU001
--     r06b voltar B para Reunião feita pela set_prospect_stage .......... recusa PU001
--   Cenário 3 — recusado ou vencido NÃO devolve (decisão 4)
--     r08 B com dois Enviados: recusar um ............................... B fica em Proposta
--     r09 o outro vence (cron vencer_orcamentos, sem pessoa) ............ B fica em Proposta
--     r10 recusar o único Enviado de A .................................. A fica em Proposta
--     r10b nova versão do Recusado (A) e do Vencido (B) ................. Rascunho, lembra rejected/expired
--     r10c enviar a nova versão de A .................................... Enviado; A em Proposta
--   Cenário 4 — Ganho é o aceite do Enviado
--     r11 Ganho de C (qualificada, sem orçamento) ....................... recusa PU001
--     r12 Ganho de E (qualificada, com Rascunho; 3 argumentos nomeados,
--         como o front antigo) ........................................... recusa PU001
--     r13 Ganho de F (em Proposta só com Rascunho) ...................... recusa PU001
--     r14 Ganho por UPDATE direto de E (front antigo) ................... recusa PU001
--     r15 Ganho de D em Proposta (valor 1 informado) .................... Ganho com o valor do orçamento;
--         r15b o orçamento Aceito por quem marcou
--     r16 H com o Enviado aceito na página do orçamento ................. fica em Proposta; o Ganho leva o Aceito
--     r18 corrigir um Ganho antigo sem orçamento (mesma data e valor) ... grava
--   Decisão 4 — escolher o orçamento aceito
--     r21 Ganho de I (dois Enviados) sem escolher ....................... recusa PU001
--     r22 Ganho de I escolhendo I1 ...................................... Ganho 500; I1 Aceito; I2 segue Enviado
--     r23 Ganho de J escolhendo o orçamento de outra Oportunidade ....... recusa PU001
--   Decisão 3 — desfazer o Ganho
--     r25 desfazer o Ganho de D ......................................... Proposta; D1 volta a Enviado, sem data e valor do Ganho
--     r26 desfazer o Ganho antigo sem orçamento ......................... Oportunidade qualificada (como antes)
--     r27 marcar de novo o Ganho de D ................................... Ganho 12345.67; D1 Aceito
--   Cenário 5 — Perda recusa
--     r19 Perda de G em Proposta, motivo proposta_preco ................. Recusado com o motivo; nenhum Enviado sobra
--     r19c reabrir G (a Perda que estava em Proposta) ................... A abordar; G1 segue Recusado com o motivo
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), guarda a foto dos
-- Ganhos, das qualificadas e das Perdas com Enviado, aplica a migration dentro dela, faz as provas e
-- termina num único SELECT com o resultado. NÃO há COMMIT: encerre com ROLLBACK (ou feche a sessão).
--   npx supabase db query --linked -f supabase/tests/us-0092-proposta-e-ganho.sql
-- Sem a migration (o que falha hoje): rode uma cópia sem o trecho entre os marcadores.

BEGIN;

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

-- ════════════ migration: início — 20261203180000_proposta_e_ganho_pelo_orcamento.sql ════════════
-- US-0092 (03/12/2026) — etapa Proposta e Ganho pelo orçamento.
--
-- Decisões do Victor Couto (03/12/2026): a Oportunidade entra em Proposta ao enviar o orçamento ou
-- movida pela pessoa (que confirma o envio do Rascunho); Ganho é o aceite do orçamento enviado, num
-- passo só, e leva o valor dele; Perda recusa o orçamento enviado com o mesmo motivo. Na junção com a
-- US-0091 (decisão 4 e "Decididos"): orçamento recusado ou vencido NÃO devolve a Oportunidade (ela
-- fica em Proposta com o aviso, que a tela mostra); de Proposta só se sai para Ganho ou Perda;
-- desfazer o Ganho volta a Proposta e devolve o orçamento Aceito a Enviado; com mais de um Enviado,
-- a pessoa escolhe qual o cliente aceitou; os Enviados das Perdas antigas viram Recusado.
--
-- 1. Etapa `proposta` em `prospects.stage` (CHECK `prospects_stage_valid`), entre `qualificado` e
--    `ganho`; o índice da agenda (`prospects_today_idx`) a inclui entre as etapas de trabalho.
-- 2. Orçamento:
--    - `budgets.motivo_da_recusa`: o motivo da Perda que recusou o orçamento (lista dos motivos de Perda);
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
--    - Ganho só a partir de `proposta`, com orçamento Enviado (ou já Aceito); o Ganho leva o valor
--      dele (`won_value` = `final_total`). Com mais de um Enviado, vale o escolhido pela pessoa
--      (`mark_prospect_won(..., p_budget_id)`); sem a escolha, o banco recusa. Corrigir data e valor
--      de quem já está em Ganho não muda.
-- 5. Efeitos (para todos, sempre que a transição acontece):
--    - Ganho a partir de Proposta aceita o orçamento (o escolhido, ou o único Enviado) na mesma transação;
--    - desfazer o Ganho (Ganho → Proposta) devolve o Aceito a Enviado; o Ganho de antes da US-0092
--      sem orçamento Aceito nem Enviado não tem Proposta para onde voltar e volta a "Oportunidade
--      qualificada", como antes;
--    - Perda recusa todo orçamento Enviado da Oportunidade, com o motivo da Perda;
--    - orçamento Enviado (enviar ou prorrogar) leva a Oportunidade qualificada a Proposta.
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
    'momento_errado', 'sem_fit', 'sem_interesse', 'contato_invalido', 'pediu_para_parar'));

COMMENT ON COLUMN public.budgets.motivo_da_recusa IS
  'US-0092: o motivo da Perda que recusou o orçamento enviado (mesma lista de prospects.discard_reason).';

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

-- ── 5. Efeitos ────────────────────────────────────────────────────────────────────────────────

-- Ganho a partir de Proposta: o Enviado (o escolhido pela pessoa, ou o único) vira Aceito, se nenhum
-- já foi aceito, como a resposta do cliente registrada por `registrar_resposta_do_orcamento`.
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
  IF v_orcamento.id IS NULL OR v_orcamento.status <> 'sent' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets
     SET status = 'approved',
         respondido_em = now(),
         respondido_por = public.prospect_employee_da_sessao(v_orcamento.tenant_id)
   WHERE id = v_orcamento.id;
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

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS (depois da migration)
-- ════════════════════════════════════════════════════════════════════════════════════════════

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

-- ---------- preparo: Oportunidades A…J qualificadas, cada uma na sua empresa, e os orçamentos ----------
-- C não tem orçamento; I tem dois (I1 500, I2 900); D vale 12345.67 e H 777; os outros, 1000.
DO $prep$
DECLARE
  v_tenant uuid := current_setting('us0092.tenant')::uuid;
  v_emp uuid := current_setting('us0092.emp')::uuid;
  v_letra text;
  v_empresa uuid;
  v_prospect uuid;
  v_orc uuid;
  v_n integer;
BEGIN
  FOREACH v_letra IN ARRAY ARRAY['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] LOOP
    INSERT INTO public.prospect_companies (tenant_id, name)
    VALUES (v_tenant, 'Ensaio US-0092 ' || upper(v_letra)) RETURNING id INTO v_empresa;
    INSERT INTO public.prospects (tenant_id, company_id, owner_id, stage, contact_name)
    VALUES (v_tenant, v_empresa, v_emp, 'qualificado', 'Ensaio US-0092 ' || upper(v_letra)) RETURNING id INTO v_prospect;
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

INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
SELECT 'r00 escolhas', 'ok',
       CASE WHEN current_setting('us0092.uid', true) > '' AND current_setting('us0092.i2', true) > '' THEN 'ok' ELSE 'FALTA DADO' END,
       json_build_object('pessoa', (SELECT nome FROM public.employees WHERE id::text = current_setting('us0092.emp', true)),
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
  SELECT string_agg(b.status::text, ' ' ORDER BY b.budget_number) INTO v FROM public.budgets b WHERE b.prospect_id = current_setting('us0092.i')::uuid;
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe)
  SELECT 'r22 Ganho de I escolhendo I1: valor dele, I1 Aceito, I2 segue Enviado', 'ganho 500.00 · approved sent', stage || ' ' || won_value || ' · ' || v, 'I1 I2'
    FROM public.prospects WHERE id = current_setting('us0092.i')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0092_ensaio (prova, esperado, resultado, detalhe) VALUES ('r22 Ganho de I escolhendo I1: valor dele, I1 Aceito, I2 segue Enviado', 'ganho 500.00 · approved sent', 'recusa ' || SQLSTATE, SQLERRM);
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

-- ---------- resultado (único SELECT final) ----------
SELECT ordem, CASE WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       prova, esperado, resultado, detalhe
  FROM us0092_ensaio ORDER BY ordem;
