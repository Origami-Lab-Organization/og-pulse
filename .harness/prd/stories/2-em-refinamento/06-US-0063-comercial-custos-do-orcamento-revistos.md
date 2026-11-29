# US-0063 — Custos do orçamento revistos

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** NÃO PRONTA
- **Épico:** Orçamento composto (épico 3), 3.3
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026
- **Depende de:** US-0058

## Descrição

**Como** pessoa do comercial,
**quero** lançar no orçamento os custos que de fato acontecem no projeto e a comissão paga, em
percentual ou valor,
**para** que a margem do orçamento seja a que o projeto vai ter.

### Contexto

Os custos continuam únicos, do projeto como um todo, mesmo com várias formas de receita. O refino
decidiu que viagem já cobre por enquanto, mais um "Outros" para o GP, e que a comissão paga pode ser
percentual ou valor. Hoje o orçamento tem materiais, fornecedores e assinaturas.

### Escopo

- Inclui: equipe (cargos e horas), viagem, "Outros" e comissão paga em percentual ou valor.
- Não inclui: a forma de lançar custos no projeto (épico de custos do projeto).

## Critérios de aceite

**Cenário 1: comissão em percentual ou valor**

- **Dado** a comissão paga do orçamento;
- **Então** o comercial informa um percentual ou um valor;
- **E** a margem considera a comissão.

## Decisões (Victor Couto)

1. Custos únicos, do projeto como um todo (24/11/2026).
2. Viagem já cobre por enquanto, mais "Outros" para o GP (25/11/2026).
3. Comissão paga em percentual ou valor (24/11/2026).

## Decisões pendentes

- **Materiais, fornecedores e assinaturas:** saem do orçamento, viram "Outros" ou ficam?
- **"Outros" para o GP:** o GP lança no orçamento ou só no projeto?
- **Impostos e despesas administrativas:** continuam percentuais fixos no orçamento?

## Contexto técnico

- **Comportamento atual:** PROVADO: `budget_materials`, `budget_suppliers`, `budget_subscriptions`;
  `budgets.commission_percent`, `taxes_percent`, `admin_expenses_percent`.
- **Provas esperadas:** a decidir com as pendências.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
