# US-0061 — Orçamento com cobrança por hora: tarifa, teto e piso

- **Status:** Pronto (testado pelo Victor em 02/12/2026; PR #140)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Orçamento composto (épico 3), 3.2c
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026; pendências respondidas em 30/11/2026
- **Depende de:** US-0059 (componentes e composição de custos)
- **Relacionadas:** épico 5.3 (alerta do teto de horas no projeto)

## Descrição

**Como** pessoa do comercial,
**quero** orçar a cobrança por hora com os cargos, a tarifa negociada, o teto e o piso de horas e o
que fazer ao bater o teto,
**para** que o projeto já nasça com a regra combinada com o cliente.

### Contexto

Cobrança por hora: horas aprovadas no timesheet × tarifa do cargo, por mês. A tarifa é a do contrato,
travada no Ganho, e não segue a tabela. Só contam as horas dos cargos do orçamento. Pode haver teto ou
piso de horas; o piso fatura o mínimo. Ao bater o teto, o combinado com o cliente decide: bloquear,
lançar sem faturar ou lançar cobrando com consentimento (ex.: na 99 há um mínimo, e o excedente
pequeno não é cobrado).

### Escopo

- Inclui:
  - cargos e tarifa negociada por cargo;
  - teto e piso de horas por mês, para cada cargo;
  - o comportamento ao bater o teto;
  - a composição de custos (equipe e outros custos), como em todo orçamento (US-0059);
  - receita do orçamento só pelo piso (horas do piso × tarifa, por cargo e mês), para a margem
    mínima e a aprovação fora da regra.
- Não inclui: o alerta a 90% e no teto, dentro do projeto (épico 5.3); a cobrança mensal (faturamento).

## Critérios de aceite

**Cenário 1: cargos e tarifa**

- **Dado** o componente de cobrança por hora;
- **Quando** o comercial escolhe os cargos;
- **Então** a tarifa vem da tabela e pode ser trocada pela negociada.

**Cenário 2: teto, piso e o combinado, por cargo e por mês**

- **Dado** um cargo do orçamento;
- **Então** o comercial informa o teto e o piso de horas por mês daquele cargo;
- **E** escolhe o que acontece ao bater o teto: bloquear, lançar sem faturar ou lançar cobrando com
  consentimento do cliente;
- **E** o piso fatura o mínimo do mês, mesmo com menos horas lançadas.

**Cenário 3: receita pelo piso**

- **Dado** um orçamento de cobrança por hora;
- **Então** a receita considerada é a do piso (horas do piso × tarifa, por cargo e mês);
- **E** a margem líquida sobre ela abaixo do mínimo pede a aprovação do admin, como na US-0059.

## Decisões (Victor Couto)

1. Tarifa travada no Ganho, negociada no contrato (24/11/2026).
2. Só as horas dos cargos do orçamento contam (24/11/2026).
3. Ao bater o teto: bloquear, lançar sem faturar ou lançar cobrando com consentimento (24/11/2026).
4. O piso fatura o mínimo e é informado no orçamento (24/11/2026).

5. Teto e piso por mês (30/11/2026).
6. Teto e piso por cargo (30/11/2026).
7. A receita do orçamento é só a do piso, a garantida (30/11/2026).

## Decisões antes do desenvolvimento (Victor Couto, 30/11/2026)

- O que acontece ao bater o teto (bloquear, lançar sem faturar ou lançar cobrando com consentimento) é
  uma escolha do orçamento todo, não de cada cargo.

## Contexto técnico

- **Comportamento atual:** PROVADO: `budget_roles` (cargo, senioridade, `hourly_rate`) e
  `budget_role_months` (horas por mês) já existem.
- **Provas esperadas:** cenários 1 e 2 no localhost.

## Hipóteses para validar no teste

- A "tabela" de onde vem a tarifa é a **Tabela de preços** (Admin › Preços, Valor/Hora por cargo e
  senioridade), a mesma que o orçamento já usa como custo da equipe. Assim, a tarifa sugerida é igual ao
  custo do cargo e a margem só aparece depois que o comercial informa a tarifa negociada. Se a tabela
  de preço de venda for outra, ajustar a sugestão.

## Implementação

- Migration `20261130130000_orcamento_cobranca_por_hora` (aplicada em produção; no PR #131):
  `budget_roles.tarifa`, `piso_horas_mes`, `teto_horas_mes` (piso ≤ teto) e `budgets.ao_bater_o_teto`.
- O modelo com a forma `hourly` abre o formulário de cobrança por hora: Dados Básicos › Composição
  (equipe com as horas previstas, que dão o custo; fornecedores; materiais) › Cobrança por hora.
- Regra em `src/lib/budget/cobrancaPorHora.ts`; tela em `src/components/budgets/CobrancaPorHora.tsx`.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1. Cargos e tarifa | Tarifa sugerida = Valor/Hora da Tabela de preços, editável por cargo (localhost, a conferir) |
| 2. Teto, piso e o combinado | Piso e teto por cargo; piso acima do teto e o combinado em branco travam o salvar; o banco recusa piso > teto (ensaio BEGIN/ROLLBACK, 4/4) |
| 3. Receita pelo piso | `final_total` = Σ piso × tarifa × meses; margem abaixo do mínimo pede aprovação (localhost, a conferir) |
