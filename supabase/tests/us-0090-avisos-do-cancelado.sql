-- US-0090 — projeto cancelado nos avisos de parcela e no filtro de cliente das Análises, provado
-- contra o banco real.
--
-- O QUE PROVA (conta, gerente e fuso escolhidos por consulta, sem id fixo; projetos, parcelas e
-- clientes de teste criados dentro da transação):
--   1. elenco: conta ativa, o gerente do projeto mais recente dela e quantos recebem cada aviso
--      (`destinatarios_do_alerta` com esse gerente como responsável) — esse é o esperado de cada
--      parcela que avisa;
--   2. dois projetos do mesmo gerente: CANCELADO (ontem) e EM ANDAMENTO, cada um com as mesmas
--      parcelas: (a) pendente, NF hoje e pagamento hoje; (b) pendente, NF daqui a 3 dias;
--      (c) atrasada (`overdue`, não emitida), pagamento hoje; (d) NF emitida (`invoiced`), NF hoje e
--      pagamento hoje; (e) NF enviada (`sent`), pagamento hoje;
--   3. os avisos rodam como o cron roda (`rodar_alerta(conta, aviso, agora no fuso, fuso)`, o que
--      `enviar_alertas_da_conta` chama), "NF a emitir" e "pagamento previsto", e conta-se o que foi
--      gravado em `notifications` por parcela e tipo. Cenário 1: do cancelado, (a) e (b) não avisam NF;
--      do em andamento, avisam. Cenário 2: do cancelado, (d) e (e) avisam pagamento e (a) e (c), não;
--      do em andamento, todas avisam. A NF emitida do cancelado com data de hoje continua no "NF a
--      emitir", como hoje (só a não emitida sai);
--   4. filtro de cliente (consulta equivalente a `clientService.comProjetoRecente`, 12 meses): o
--      cliente só com o projeto cancelado ontem aparece nas Análises (com a opção) e não no
--      Portfólio (sem ela); o cliente só com projeto cancelado há 13 meses não aparece em nenhum; o do
--      projeto em andamento aparece nos dois;
--   5. catálogo: a função segue SECURITY DEFINER com search_path=public e sem EXECUTE para
--      anon/authenticated; o rollback colado devolve a definição de antes (mesmo md5).
--
-- NADA FICA GRAVADO: o arquivo abre BEGIN e termina em ROLLBACK, depois do SELECT do resultado (a
-- ferramenta mostra só o último). Sem \i e sem BEGIN/COMMIT dentro da migration e do rollback colados.
-- Os avisos rodam para a conta inteira: avisos de parcelas reais do dia, se houver, também são
-- desfeitos no ROLLBACK.
--
-- COMO RODAR: npx supabase db query --linked -f supabase/tests/us-0090-avisos-do-cancelado.sql
-- SEM A MIGRATION (prova de que os casos novos falham hoje): apague o bloco entre
-- "migration 20261203160000 (colada" e "fim da migration".

BEGIN;

-- ---------- resultados ----------
CREATE TEMP TABLE us0090_ensaio (
  ordem serial,
  caso text,
  esperado text,
  resultado text
) ON COMMIT DROP;

CREATE FUNCTION pg_temp.registrar(_caso text, _esperado text, _resultado text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO us0090_ensaio (caso, esperado, resultado) VALUES (_caso, _esperado, _resultado);
$$;

CREATE TEMP TABLE us0090_antes ON COMMIT DROP AS
SELECT md5(pg_get_functiondef('public.avisar_parcelas_da_conta'::regproc)) AS md5;

-- ---------- migration 20261203160000 (colada; ensaio antes de aplicar) ----------
-- US-0090 — projeto cancelado nos avisos de parcela (Victor Couto, 02 e 03/12/2026).
--
-- A REGRA (a mesma da US-0088, `parcelaConta` em `src/lib/projetoCancelado.ts`). Do projeto
-- cancelado, a parcela não emitida não vai mais acontecer: sai da receita prevista e do saldo em
-- aberto, e deixa de gerar aviso. A NF emitida e não recebida segue avisando: o cliente deve.
-- "Emitida" é o status da parcela (`invoiced`, `sent`, `received`); a data da NF (`invoice_date`)
-- é a PREVISTA e não prova emissão.
--
-- O QUE MUDA
--   Só `avisar_parcelas_da_conta` (a de 20261202100000, conferida igual em produção em 03/12/2026):
--   uma condição a mais no WHERE — "projeto não cancelado, ou parcela emitida". Vale para "NF a
--   emitir" (no dia e 3 dias antes) e para "pagamento previsto". Projeto não cancelado: nada muda.
--   Textos, destinatários, dedup, SECURITY DEFINER e search_path, os mesmos.
--
-- COMPATIBILIDADE. Mesma assinatura e retorno; nenhuma tabela, coluna ou policy muda. O front não
-- chama a função (quem chama é o cron, por `rodar_alerta`): compatível com o front antigo e o novo.
--
-- Rollback: supabase/rollback/20261203160000_avisos_de_parcela_do_cancelado_rollback.sql

CREATE OR REPLACE FUNCTION public.avisar_parcelas_da_conta(_tenant_id uuid, _aviso text, _hoje date, _fuso text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _p record;
  _n integer;
  _total integer := 0;
BEGIN
  FOR _p IN
    SELECT i.id, i.installment_number AS num, i.value, i.invoice_date, pr.id AS projeto, pr.name AS nome, pr.manager_id,
           CASE
             WHEN _aviso = 'pagamento_previsto' THEN 'installment_payment_alert'
             WHEN i.invoice_date = _hoje THEN 'installment_nf_alert'
             ELSE 'installment_nf_alert_3d'
           END AS tipo
    FROM public.project_installments i
    JOIN public.projects pr ON pr.id = i.project_id
    WHERE pr.tenant_id = _tenant_id
      AND i.status <> 'received'
      -- US-0090: do projeto cancelado, só a parcela emitida (NF emitida, enviada ou recebida) avisa;
      -- a data da NF é a prevista e não prova emissão (a mesma regra de `parcelaConta`).
      AND (pr.status IS DISTINCT FROM 'cancelled' OR i.status IN ('invoiced', 'sent', 'received'))
      AND ((_aviso = 'nf_a_emitir' AND i.invoice_date IN (_hoje, _hoje + 3))
        OR (_aviso = 'pagamento_previsto' AND i.payment_date = _hoje))
  LOOP
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, priority, title, message,
                                      reference_id, action_type, action_url, metadata)
    SELECT _tenant_id, d, _p.tipo, 'projeto', 'high',
           CASE _p.tipo
             WHEN 'installment_nf_alert_3d' THEN 'Emissão de NF em 3 dias — ' || _p.nome
             WHEN 'installment_nf_alert' THEN 'Emissão de NF hoje — ' || _p.nome
             ELSE 'Pagamento de NF previsto hoje — ' || _p.nome
           END,
           CASE _p.tipo
             WHEN 'installment_nf_alert_3d' THEN format('Parcela %s (%s) está prevista para emissão de NF em %s.',
               _p.num, public.reais(_p.value), to_char(_p.invoice_date, 'DD/MM/YYYY'))
             WHEN 'installment_nf_alert' THEN format('Parcela %s (%s) está prevista para emissão de NF hoje.',
               _p.num, public.reais(_p.value))
             ELSE format('Parcela %s (%s) tem pagamento previsto para hoje.', _p.num, public.reais(_p.value))
           END,
           _p.id, 'navigate', '/projects/' || _p.projeto,
           jsonb_build_object('installment_number', _p.num, 'value', _p.value, 'project_name', _p.nome)
             || CASE WHEN _p.tipo = 'installment_nf_alert_3d' THEN jsonb_build_object('invoice_date', _p.invoice_date) ELSE '{}'::jsonb END
    FROM public.destinatarios_do_alerta(_tenant_id, _aviso, _p.manager_id) AS d
    WHERE NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = d AND n.type = _p.tipo AND n.reference_id = _p.id
        AND (n.created_at AT TIME ZONE _fuso)::date = _hoje
    );
    GET DIAGNOSTICS _n = ROW_COUNT;
    _total := _total + _n;
  END LOOP;
  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.avisar_parcelas_da_conta(uuid, text, date, text) FROM PUBLIC, anon, authenticated;

-- ---------- fim da migration ----------

-- ---------- 1. elenco ----------
CREATE TEMP TABLE us0090_elenco ON COMMIT DROP AS
SELECT p.tenant_id AS t, p.manager_id AS gerente, e.nome AS gerente_nome, tn.fuso,
       (now() AT TIME ZONE tn.fuso) AS agora,
       (now() AT TIME ZONE tn.fuso)::date AS hoje
FROM public.projects p
JOIN public.employees e ON e.id = p.manager_id AND e.status = 'ativo' AND e.auth_id IS NOT NULL
CROSS JOIN LATERAL (SELECT coalesce(t.fuso_horario, 'America/Sao_Paulo') AS fuso FROM public.tenants t WHERE t.id = p.tenant_id) tn
WHERE public.tenant_is_active(p.tenant_id)
ORDER BY p.created_at DESC
LIMIT 1;

CREATE TEMP TABLE us0090_destinatarios ON COMMIT DROP AS
SELECT a.aviso, (SELECT count(*) FROM public.destinatarios_do_alerta(el.t, a.aviso, el.gerente)) AS n
FROM us0090_elenco el, unnest(ARRAY['nf_a_emitir', 'pagamento_previsto']) AS a(aviso);

SELECT pg_temp.registrar('elenco', NULL,
  coalesce((SELECT format('gerente=%s | hoje=%s (%s) | recebem NF a emitir: %s, pagamento previsto: %s', gerente_nome, hoje, fuso,
                          (SELECT n FROM us0090_destinatarios WHERE aviso = 'nf_a_emitir'),
                          (SELECT n FROM us0090_destinatarios WHERE aviso = 'pagamento_previsto'))
            FROM us0090_elenco), 'ELENCO NÃO ENCONTRADO'));
SELECT pg_temp.registrar('alguém recebe cada aviso (senão o ensaio não prova nada)', 'sim',
  CASE WHEN (SELECT min(n) FROM us0090_destinatarios) > 0 THEN 'sim' ELSE 'não' END);

-- ---------- 2. clientes, projetos e parcelas de teste ----------
CREATE TEMP TABLE us0090_clientes ON COMMIT DROP AS
SELECT c.rotulo, gen_random_uuid() AS id
FROM (VALUES ('cancelado ontem'), ('cancelado há 13 meses'), ('em andamento')) AS c(rotulo);

INSERT INTO public.clients (id, tenant_id, company_name)
SELECT c.id, el.t, 'US-0090 ensaio — ' || c.rotulo FROM us0090_clientes c, us0090_elenco el;

CREATE TEMP TABLE us0090_projetos ON COMMIT DROP AS
SELECT v.rotulo, gen_random_uuid() AS id, c.id AS cliente, v.status::public.project_status AS status, v.cancelado_ha
FROM (VALUES ('cancelado', 'cancelado ontem', 'cancelled', interval '1 day'),
             ('antigo', 'cancelado há 13 meses', 'cancelled', interval '13 months'),
             ('andamento', 'em andamento', 'active', NULL::interval)) AS v(rotulo, cliente, status, cancelado_ha)
JOIN us0090_clientes c ON c.rotulo = v.cliente;

INSERT INTO public.projects (id, tenant_id, manager_id, client_id, name, start_date, status, cancelled_at)
SELECT p.id, el.t, el.gerente, p.cliente, 'US-0090 ensaio — ' || p.rotulo, el.hoje - 1000, p.status, now() - p.cancelado_ha
FROM us0090_projetos p, us0090_elenco el;

CREATE TEMP TABLE us0090_parcelas ON COMMIT DROP AS
SELECT p.rotulo AS projeto, v.letra, v.num, gen_random_uuid() AS id, p.id AS project_id,
       v.status::public.installment_status AS status, el.hoje + v.nf AS invoice_date, el.hoje + v.pg AS payment_date
FROM (VALUES ('a', 1, 'pending', 0, 0),
             ('b', 2, 'pending', 3, NULL),
             ('c', 3, 'overdue', NULL, 0),
             ('d', 4, 'invoiced', 0, 0),
             ('e', 5, 'sent', NULL, 0)) AS v(letra, num, status, nf, pg)
CROSS JOIN us0090_projetos p
CROSS JOIN us0090_elenco el
WHERE p.rotulo IN ('cancelado', 'andamento');

INSERT INTO public.project_installments (id, project_id, installment_number, value, due_date, status, invoice_date, payment_date)
SELECT pa.id, pa.project_id, pa.num, 1000 * pa.num, el.hoje, pa.status, pa.invoice_date, pa.payment_date
FROM us0090_parcelas pa, us0090_elenco el;

-- ---------- 3. os avisos do dia, como o cron ----------
SELECT pg_temp.registrar('avisos gravados na conta (NF a emitir + pagamento previsto)', NULL,
  (public.rodar_alerta(el.t, 'nf_a_emitir', el.agora, el.fuso) + public.rodar_alerta(el.t, 'pagamento_previsto', el.agora, el.fuso))::text)
FROM us0090_elenco el;

CREATE FUNCTION pg_temp.avisos(_parcela uuid, _tipo text) RETURNS text LANGUAGE sql AS $$
  SELECT count(*)::text FROM public.notifications n WHERE n.reference_id = _parcela AND n.type = _tipo;
$$;

CREATE FUNCTION pg_temp.esperado(_avisa boolean, _aviso text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN _avisa THEN (SELECT n FROM us0090_destinatarios WHERE aviso = _aviso) ELSE 0 END::text;
$$;

-- Cenário 1: NF a emitir (no dia e em 3 dias).
SELECT pg_temp.registrar(format('cenário 1 — %s: parcela %s (%s, NF %s) — "%s"', pa.projeto, pa.letra, pa.status,
         CASE WHEN pa.invoice_date = el.hoje THEN 'hoje' ELSE 'em 3 dias' END, t.tipo),
       pg_temp.esperado(pa.projeto = 'andamento' OR pa.status IN ('invoiced', 'sent', 'received'), 'nf_a_emitir'),
       pg_temp.avisos(pa.id, t.tipo))
FROM us0090_parcelas pa
CROSS JOIN us0090_elenco el
CROSS JOIN LATERAL (SELECT CASE WHEN pa.invoice_date = el.hoje THEN 'installment_nf_alert' ELSE 'installment_nf_alert_3d' END AS tipo) t
WHERE pa.invoice_date IS NOT NULL
ORDER BY pa.projeto DESC, pa.letra;

-- Cenário 2: pagamento previsto hoje.
SELECT pg_temp.registrar(format('cenário 2 — %s: parcela %s (%s, pagamento hoje) — "installment_payment_alert"', pa.projeto, pa.letra, pa.status),
       pg_temp.esperado(pa.projeto = 'andamento' OR pa.status IN ('invoiced', 'sent', 'received'), 'pagamento_previsto'),
       pg_temp.avisos(pa.id, 'installment_payment_alert'))
FROM us0090_parcelas pa
WHERE pa.payment_date IS NOT NULL
ORDER BY pa.projeto DESC, pa.letra;

-- ---------- 4. filtro de cliente (consulta equivalente a comProjetoRecente) ----------
CREATE FUNCTION pg_temp.clientes_do_filtro(_t uuid, _desde date, _com_cancelado boolean) RETURNS SETOF uuid LANGUAGE sql AS $$
  SELECT DISTINCT p.client_id FROM public.projects p
  WHERE p.tenant_id = _t AND p.client_id IS NOT NULL
    AND (p.status IN ('planning', 'active', 'paused')
      OR (p.status = 'completed' AND p.completed_date >= _desde)
      OR (_com_cancelado AND p.status = 'cancelled' AND p.cancelled_at >= _desde));
$$;

SELECT pg_temp.registrar(format('cenário 3 — cliente "%s" no filtro %s', c.rotulo, f.tela),
       CASE WHEN c.rotulo = 'em andamento' OR (c.rotulo = 'cancelado ontem' AND f.com_cancelado) THEN 'aparece' ELSE 'não aparece' END,
       CASE WHEN c.id IN (SELECT pg_temp.clientes_do_filtro(el.t, (el.hoje - interval '12 months')::date, f.com_cancelado))
            THEN 'aparece' ELSE 'não aparece' END)
FROM us0090_clientes c
CROSS JOIN us0090_elenco el
CROSS JOIN (VALUES ('das Análises', true, 1), ('do Portfólio', false, 2)) AS f(tela, com_cancelado, ordem)
ORDER BY f.ordem, c.rotulo;

SELECT pg_temp.registrar('dado real: clientes que só entram pelo cancelado recente (Análises − Portfólio)', NULL,
  coalesce((SELECT string_agg(cl.company_name, ', ' ORDER BY cl.company_name)
            FROM public.clients cl, us0090_elenco el
            WHERE cl.id IN (SELECT pg_temp.clientes_do_filtro(el.t, (el.hoje - interval '12 months')::date, true))
              AND cl.id NOT IN (SELECT pg_temp.clientes_do_filtro(el.t, (el.hoje - interval '12 months')::date, false))
              AND cl.company_name NOT LIKE 'US-0090 ensaio%'), 'nenhum'));

-- ---------- 5. catálogo ----------
SELECT pg_temp.registrar('função segue SECURITY DEFINER, search_path=public, sem EXECUTE para anon/authenticated', 'sim',
  CASE WHEN p.prosecdef AND p.proconfig = ARRAY['search_path=public']
             AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
             AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
       THEN 'sim' ELSE format('secdef=%s config=%s', p.prosecdef, p.proconfig) END)
FROM pg_proc p WHERE p.oid = 'public.avisar_parcelas_da_conta'::regproc;

-- ---------- rollback 20261203160000 (colado) ----------
-- Rollback de 20261203160000_avisos_de_parcela_do_cancelado.sql (US-0090).
--
-- Sem BEGIN/COMMIT próprio: rode com `psql --single-transaction` (ai-review-checklist).
--
-- Volta `avisar_parcelas_da_conta` à definição de 20261202100000 (a de produção em 03/12/2026):
-- a parcela não emitida de projeto cancelado volta a avisar.

CREATE OR REPLACE FUNCTION public.avisar_parcelas_da_conta(_tenant_id uuid, _aviso text, _hoje date, _fuso text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _p record;
  _n integer;
  _total integer := 0;
BEGIN
  FOR _p IN
    SELECT i.id, i.installment_number AS num, i.value, i.invoice_date, pr.id AS projeto, pr.name AS nome, pr.manager_id,
           CASE
             WHEN _aviso = 'pagamento_previsto' THEN 'installment_payment_alert'
             WHEN i.invoice_date = _hoje THEN 'installment_nf_alert'
             ELSE 'installment_nf_alert_3d'
           END AS tipo
    FROM public.project_installments i
    JOIN public.projects pr ON pr.id = i.project_id
    WHERE pr.tenant_id = _tenant_id
      AND i.status <> 'received'
      AND ((_aviso = 'nf_a_emitir' AND i.invoice_date IN (_hoje, _hoje + 3))
        OR (_aviso = 'pagamento_previsto' AND i.payment_date = _hoje))
  LOOP
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, priority, title, message,
                                      reference_id, action_type, action_url, metadata)
    SELECT _tenant_id, d, _p.tipo, 'projeto', 'high',
           CASE _p.tipo
             WHEN 'installment_nf_alert_3d' THEN 'Emissão de NF em 3 dias — ' || _p.nome
             WHEN 'installment_nf_alert' THEN 'Emissão de NF hoje — ' || _p.nome
             ELSE 'Pagamento de NF previsto hoje — ' || _p.nome
           END,
           CASE _p.tipo
             WHEN 'installment_nf_alert_3d' THEN format('Parcela %s (%s) está prevista para emissão de NF em %s.',
               _p.num, public.reais(_p.value), to_char(_p.invoice_date, 'DD/MM/YYYY'))
             WHEN 'installment_nf_alert' THEN format('Parcela %s (%s) está prevista para emissão de NF hoje.',
               _p.num, public.reais(_p.value))
             ELSE format('Parcela %s (%s) tem pagamento previsto para hoje.', _p.num, public.reais(_p.value))
           END,
           _p.id, 'navigate', '/projects/' || _p.projeto,
           jsonb_build_object('installment_number', _p.num, 'value', _p.value, 'project_name', _p.nome)
             || CASE WHEN _p.tipo = 'installment_nf_alert_3d' THEN jsonb_build_object('invoice_date', _p.invoice_date) ELSE '{}'::jsonb END
    FROM public.destinatarios_do_alerta(_tenant_id, _aviso, _p.manager_id) AS d
    WHERE NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = d AND n.type = _p.tipo AND n.reference_id = _p.id
        AND (n.created_at AT TIME ZONE _fuso)::date = _hoje
    );
    GET DIAGNOSTICS _n = ROW_COUNT;
    _total := _total + _n;
  END LOOP;
  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.avisar_parcelas_da_conta(uuid, text, date, text) FROM PUBLIC, anon, authenticated;

-- ---------- fim do rollback ----------

SELECT pg_temp.registrar('rollback devolve a definição de antes (md5)', a.md5,
  md5(pg_get_functiondef('public.avisar_parcelas_da_conta'::regproc)))
FROM us0090_antes a;

-- ---------- resultado (último comando) ----------
SELECT ordem, caso, esperado, resultado,
       CASE WHEN esperado IS NULL THEN '—' WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS ok
FROM us0090_ensaio
ORDER BY ordem;

ROLLBACK;
