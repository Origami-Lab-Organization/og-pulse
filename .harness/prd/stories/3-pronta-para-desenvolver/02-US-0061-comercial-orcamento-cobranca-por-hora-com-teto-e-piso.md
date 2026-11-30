# US-0061 — Orçamento com cobrança por hora: tarifa, teto e piso

- **Status:** Pronta para desenvolver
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

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
