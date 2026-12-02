-- Rollback de 20261202212000_atividades_padrao (US-0079).
-- Sem BEGIN/COMMIT próprio: rodar com `psql --single-transaction` (ai-review-checklist).
--
-- Tira a guarda, a coluna-chave e as funções, e volta o seed de atividades da US-0067
-- (20261202130000). As atividades que a migration criou nas contas que não as tinham continuam,
-- como atividades comuns: apagá-las levaria junto as horas lançadas nelas depois.

DROP TRIGGER IF EXISTS trg_activity_types_guarda_padrao ON public.activity_types;
DROP FUNCTION IF EXISTS public.activity_types_guarda_padrao();
DROP FUNCTION IF EXISTS public.atividade_conferir_mudanca(public.activity_types, public.activity_types);
DROP FUNCTION IF EXISTS public.atividade_conferir_criacao(public.activity_types);
DROP FUNCTION IF EXISTS public.atividade_conferir_nome_livre(public.activity_types);

CREATE OR REPLACE FUNCTION public.seed_tenant_activity_types(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.activity_types WHERE tenant_id = _tenant_id) THEN
    RETURN;
  END IF;
  INSERT INTO public.activity_types (tenant_id, name, is_active, applies_to_all, cost_center_id)
  SELECT _tenant_id, a.nome, true, true, c.id
  FROM (VALUES
    ('Administrativo', 'Administrativo', 1), ('Atestado médico', 'Administrativo', 2), ('Férias', 'Administrativo', 3),
    ('Comercial', 'Comercial', 4), ('Marketing', 'Comercial', 5)
  ) AS a(nome, centro, ordem)
  CROSS JOIN LATERAL (
    SELECT cc.id FROM public.cost_centers cc
    WHERE cc.tenant_id = _tenant_id AND cc.is_active
    ORDER BY (cc.name = a.centro) DESC, (cc.name = 'Administrativo') DESC, cc.created_at
    LIMIT 1
  ) AS c
  ORDER BY a.ordem;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_tenant_activity_types(uuid) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.garantir_atividades_padrao(uuid);
DROP FUNCTION IF EXISTS public.eh_mexida_interna_em_atividade();
DROP FUNCTION IF EXISTS public.normalizar_nome_de_atividade(text);
DROP FUNCTION IF EXISTS public.atividades_padrao();

DROP INDEX IF EXISTS public.activity_types_uma_padrao_por_conta;
ALTER TABLE public.activity_types DROP CONSTRAINT IF EXISTS activity_types_atividade_padrao_valida;
ALTER TABLE public.activity_types DROP COLUMN IF EXISTS atividade_padrao;
