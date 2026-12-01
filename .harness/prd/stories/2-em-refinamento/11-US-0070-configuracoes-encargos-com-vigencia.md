# US-0070 — Encargos com vigência

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** NÃO PRONTA
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, refino da US-0066 parte 3, 01/12/2026
- **Relacionadas:** US-0066 (regime tributário); ADR-0036 (configuração financeira tem vigência)

## Descrição

**Como** admin de uma empresa que mudou de regime ou de alíquota,
**quero** que os encargos novos valham a partir de uma data,
**para** o custo e a margem dos meses que já passaram não mudarem quando eu ajusto a folha.

### Contexto

Hoje existe um perfil de encargos por conta (`payroll_profiles`). A análise de folha, o custo da pessoa,
a rescisão e a função `recalculate-employee-costs` usam sempre o perfil atual, inclusive para meses
passados. Se a empresa sai do Simples para o Presumido em janeiro, o custo de 2026 inteiro muda junto.
O Financeiro já resolveu isso com vigência (ADR-0036).

## Decisões pendentes

- Versão por mês de início (como o Financeiro) ou por data.
- O que fazer com custos já gravados (`employees` com custo calculado, custos de projeto).
- Mudança de regime cria uma versão nova sozinha, com a data escolhida pelo admin.

## Contexto técnico

- **Consumidores do perfil de encargos (PROVADO):** `src/lib/payrollHistory.ts`,
  `src/lib/payrollAnalysis.ts`, `src/lib/employeeCostCalculator.ts`, `src/lib/terminationCalcs.ts`,
  `supabase/functions/recalculate-employee-costs`.
- **Restrições:** vigência sem reescrever o passado — ADR-0036; dado de custo e salário não é público.
