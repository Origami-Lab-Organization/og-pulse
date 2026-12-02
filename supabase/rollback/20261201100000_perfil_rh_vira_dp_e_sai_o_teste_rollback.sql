-- Reversão de 20261201100000: "DP" volta a se chamar "RH". O perfil "TESTE" não volta (estava
-- vazio, e as capacidades dele saíram em cascata); recriar à mão se for mesmo preciso.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

INSERT INTO public.default_tenant_roles (name, is_default, position)
SELECT 'RH', is_default, position FROM public.default_tenant_roles WHERE name = 'DP'
ON CONFLICT (name) DO NOTHING;

UPDATE public.default_role_capabilities SET role_name = 'RH' WHERE role_name = 'DP';

DELETE FROM public.default_tenant_roles WHERE name = 'DP';

UPDATE public.tenant_roles tr
SET name = 'RH', updated_at = now()
WHERE tr.name = 'DP'
  AND NOT EXISTS (SELECT 1 FROM public.tenant_roles x WHERE x.tenant_id = tr.tenant_id AND x.name = 'RH')
  -- Mesma guarda da migration: conta bloqueada pelo plano (ninguém com pessoa:editar-papel) fica
  -- como está, senão trg_tenant_roles_keeps_admin derruba a reversão inteira no COMMIT.
  AND (
    NOT EXISTS (SELECT 1 FROM public.user_tenant_roles u WHERE u.tenant_id = tr.tenant_id)
    OR EXISTS (
      SELECT 1 FROM public.user_tenant_roles u
      WHERE u.tenant_id = tr.tenant_id AND public.has_capability(u.user_id, tr.tenant_id, 'pessoa:editar-papel')
    )
  );
