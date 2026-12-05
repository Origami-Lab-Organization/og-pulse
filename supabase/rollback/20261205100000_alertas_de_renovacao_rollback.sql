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
