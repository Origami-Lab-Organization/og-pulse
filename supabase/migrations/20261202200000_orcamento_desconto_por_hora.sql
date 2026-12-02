-- US-0076 (02/12/2026): orçamento por hora calculado pelo Custo da Hora.
--
-- O preço da hora deixa de ser digitado: sai do Custo da Hora do cargo com o markup do orçamento
-- (impostos, despesas administrativas, comissão e margem líquida). Quem cria pode dar um desconto em
-- reais no preço da hora de cada cargo, para arredondar o valor enviado ao cliente.
--
-- budget_roles.desconto_hora: o desconto em reais por hora do cargo, nunca negativo (padrão 0).
-- budget_roles.tarifa (US-0061) passa a guardar o preço da hora enviado (com o desconto), calculado
-- pela tela ao gravar.
--
-- Só acrescenta: o front de hoje não lê nem grava a coluna nova.
-- Acesso: nenhuma capacidade nova; a RLS de budget_roles (orcamento:ler / orcamento:editar) vale.

ALTER TABLE public.budget_roles
  ADD COLUMN IF NOT EXISTS desconto_hora numeric(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.budget_roles
  DROP CONSTRAINT IF EXISTS budget_roles_desconto_hora_check,
  ADD CONSTRAINT budget_roles_desconto_hora_check CHECK (desconto_hora >= 0);

COMMENT ON COLUMN public.budget_roles.desconto_hora IS
  'US-0076: desconto em reais no preço da hora do cargo (cobrança por hora). O preço vem do Custo da Hora com o markup.';
