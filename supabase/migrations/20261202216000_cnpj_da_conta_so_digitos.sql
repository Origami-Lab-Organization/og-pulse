-- PR #136 (revisão): o CNPJ da conta (public.tenants.cnpj) passa a ficar só com dígitos.
--
-- O autocadastro (Edge Function register-tenant) grava o CNPJ só com dígitos e procura conta
-- repetida com `.eq('cnpj', <dígitos>)`. A tela Configurações › Empresa gravava com máscara
-- ("12.345.678/0001-90"); a partir daí a conta não era mais achada e o mesmo CNPJ podia abrir uma
-- segunda conta. A tela agora grava só dígitos; esta migration normaliza o que já foi gravado.
--
-- Unicidade: nenhuma migration cria índice único em tenants.cnpj, mas a normalização não depende
-- disso. Só muda a linha cujo valor em dígitos ainda não está gravado em outra conta e, entre
-- contas com o mesmo CNPJ mascarado, só a mais antiga. As que sobram ficam como estão para revisão
-- manual (o CNPJ delas já está bloqueado para o autocadastro pela linha em dígitos). Valor sem
-- nenhum dígito vira NULL, como a tela grava campo vazio.

UPDATE public.tenants
   SET cnpj = NULL
 WHERE cnpj IS NOT NULL
   AND regexp_replace(cnpj, '\D', '', 'g') = '';

WITH mascarados AS (
  SELECT id, created_at, regexp_replace(cnpj, '\D', '', 'g') AS digitos
    FROM public.tenants
   WHERE cnpj ~ '\D'
),
escolhidos AS (
  SELECT DISTINCT ON (m.digitos) m.id, m.digitos
    FROM mascarados m
   WHERE NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.cnpj = m.digitos)
   ORDER BY m.digitos, m.created_at, m.id
)
UPDATE public.tenants t
   SET cnpj = e.digitos
  FROM escolhidos e
 WHERE t.id = e.id;

COMMENT ON COLUMN public.tenants.cnpj IS
  'CNPJ da conta, só dígitos (o autocadastro compara assim). A máscara é só da tela.';
