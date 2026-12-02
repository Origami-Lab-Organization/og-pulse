-- Perfis: "RH" passa a se chamar "DP" (departamento pessoal) e o perfil "TESTE" sai.
-- Pedido do Victor Couto em 30/11/2026 (US-0066, padrões da conta nova).
--
-- Levantamento em produção (30/11/2026, só leitura): "RH" existe em 3 contas, todas com 0 pessoas;
-- "TESTE" só na conta da Origami (id 03d0408b-43cb-4f04-9e51-9c49b15107d6), com 0 pessoas.
--
-- 1. O padrão das contas novas. `default_tenant_roles.name` é chave e é referenciada por
--    `default_role_capabilities.role_name` sem ON UPDATE CASCADE: não dá para trocar o nome no
--    lugar. Cria "DP" com a mesma posição, move as capacidades e apaga "RH".
-- 2. As contas que já existem: renomeia o perfil, mantendo id, capacidades e pessoas.
--    Se uma conta já tiver um "DP" criado à mão, o "RH" dela fica como está (UNIQUE tenant+nome).
--    Conta bloqueada pelo plano (teste vencido, ADR-0028) também fica: lá `has_capability`
--    responde não para todo mundo, e a guarda do último admin (assert_tenant_keeps_profile_admin)
--    recusa QUALQUER mudança de perfil. Em 30/11/2026 era só a "8020 Consultoria em Gestão"
--    (teste vencido em 24/09, "RH" com 0 pessoas). Ela fica com "RH" até ser reativada.
-- 3. "TESTE": apaga só se ninguém tiver o perfil (user_tenant_roles é ON DELETE RESTRICT de
--    qualquer jeito); as capacidades dele saem em cascata.
--
-- A Edge Function `create-employee-user` resolve o perfil pelo nome ("rh" → "DP"); vai no mesmo PR.

INSERT INTO public.default_tenant_roles (name, is_default, position)
SELECT 'DP', is_default, position FROM public.default_tenant_roles WHERE name = 'RH'
ON CONFLICT (name) DO NOTHING;

UPDATE public.default_role_capabilities SET role_name = 'DP' WHERE role_name = 'RH';

DELETE FROM public.default_tenant_roles WHERE name = 'RH';

UPDATE public.tenant_roles tr
SET name = 'DP', updated_at = now()
WHERE tr.name = 'RH'
  AND NOT EXISTS (SELECT 1 FROM public.tenant_roles x WHERE x.tenant_id = tr.tenant_id AND x.name = 'DP')
  AND (
    NOT EXISTS (SELECT 1 FROM public.user_tenant_roles u WHERE u.tenant_id = tr.tenant_id)
    OR EXISTS (
      SELECT 1 FROM public.user_tenant_roles u
      WHERE u.tenant_id = tr.tenant_id AND public.has_capability(u.user_id, tr.tenant_id, 'pessoa:editar-papel')
    )
  );

DELETE FROM public.tenant_roles tr
WHERE tr.id = '03d0408b-43cb-4f04-9e51-9c49b15107d6'
  AND tr.name = 'TESTE'
  AND NOT EXISTS (SELECT 1 FROM public.user_tenant_roles utr WHERE utr.role_id = tr.id);
