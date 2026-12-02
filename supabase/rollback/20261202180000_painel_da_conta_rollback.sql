-- Rollback de 20261202180000_painel_da_conta (US-0068).
-- Tira os gatilhos, as funções do painel e o registro de alterações (as linhas registradas se perdem).

-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

DO $do$
DECLARE
  _t text;
BEGIN
  FOREACH _t IN ARRAY ARRAY[
    'financial_settings', 'payroll_profiles', 'role_rates', 'company_holidays', 'activity_types',
    'cost_centers', 'role_capabilities', 'user_tenant_roles', 'user_capability_overrides',
    'alertas_da_conta', 'timesheet_reminder_settings', 'tenants'
  ]
  LOOP
    CONTINUE WHEN to_regclass('public.' || _t) IS NULL;
    EXECUTE format('DROP TRIGGER IF EXISTS trg_alteracao_de_configuracao ON public.%I', _t);
  END LOOP;
END
$do$;

DROP FUNCTION IF EXISTS public.painel_da_conta_do_super_admin(uuid);
DROP FUNCTION IF EXISTS public.painel_da_conta(uuid);
DROP FUNCTION IF EXISTS public.painel_administradores(uuid);
DROP FUNCTION IF EXISTS public.painel_avisos(uuid, date);
DROP FUNCTION IF EXISTS public.painel_aviso_parado(uuid, text, timestamptz, date);
DROP FUNCTION IF EXISTS public.painel_timesheet_parado(uuid, timestamptz, date);
DROP FUNCTION IF EXISTS public.painel_aviso_diario_deveria_sair(uuid, text);
DROP FUNCTION IF EXISTS public.painel_aviso_ligado(uuid, text);
DROP FUNCTION IF EXISTS public.painel_integracoes(uuid);
DROP FUNCTION IF EXISTS public.painel_acesso(uuid, date);
DROP FUNCTION IF EXISTS public.painel_perfis(uuid, date);
DROP FUNCTION IF EXISTS public.painel_adocao(uuid);
DROP FUNCTION IF EXISTS public.painel_pendencias(uuid, date);
DROP FUNCTION IF EXISTS public.painel_pendencia_das_excecoes(uuid, date);
DROP FUNCTION IF EXISTS public.painel_pendencia_do_ponto(uuid, date);
DROP FUNCTION IF EXISTS public.painel_pendencia_dos_precos(uuid);
DROP FUNCTION IF EXISTS public.painel_pendencia_dos_feriados(uuid, date);
DROP FUNCTION IF EXISTS public.painel_pendencia_da_aliquota(uuid, date);
DROP FUNCTION IF EXISTS public.painel_pendencia_do_das(uuid, date);
DROP FUNCTION IF EXISTS public.registrar_alteracao_de_configuracao();
DROP FUNCTION IF EXISTS public.gravar_alteracao_de_configuracao(text, text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_tenant(text, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_area(text);
DROP FUNCTION IF EXISTS public.alteracao_resumo(text, text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_de_cadastro(text, text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_do_lembrete(jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_de_alerta(text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_do_financeiro(text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_de_feriado(text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_da_empresa(jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_de_excecao(text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_de_perfil_da_pessoa(text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_resumo_de_capacidade_do_perfil(jsonb, jsonb);
DROP FUNCTION IF EXISTS public.alteracao_rotulo_da_capacidade(text);
DROP FUNCTION IF EXISTS public.alteracao_nome_da_pessoa(text, text);
DROP FUNCTION IF EXISTS public.alteracao_data_br(text);

DROP TABLE IF EXISTS public.alteracoes_de_configuracao;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202180000';

