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
