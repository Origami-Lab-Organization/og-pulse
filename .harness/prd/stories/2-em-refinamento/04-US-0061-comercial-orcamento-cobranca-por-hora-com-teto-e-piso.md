# US-0061 — Orçamento com cobrança por hora: tarifa, teto e piso

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** PRONTA COM RESSALVAS
- **Épico:** Orçamento composto (épico 3), 3.2c
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026
- **Depende de:** US-0059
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

- Inclui: cargos e tarifa por cargo; teto e piso de horas; o comportamento ao bater o teto.
- Não inclui: o alerta a 90% e no teto, dentro do projeto (épico 5.3); a cobrança mensal (faturamento).

## Critérios de aceite

**Cenário 1: cargos e tarifa**

- **Dado** o componente de cobrança por hora;
- **Quando** o comercial escolhe os cargos;
- **Então** a tarifa vem da tabela e pode ser trocada pela negociada.

**Cenário 2: teto, piso e o combinado**

- **Dado** um teto de horas;
- **Então** o comercial escolhe o que acontece ao bater o teto: bloquear, lançar sem faturar ou lançar
  cobrando com consentimento do cliente;
- **E** um piso de horas fatura o mínimo, mesmo com menos horas lançadas.

## Decisões (Victor Couto)

1. Tarifa travada no Ganho, negociada no contrato (24/11/2026).
2. Só as horas dos cargos do orçamento contam (24/11/2026).
3. Ao bater o teto: bloquear, lançar sem faturar ou lançar cobrando com consentimento (24/11/2026).
4. O piso fatura o mínimo e é informado no orçamento (24/11/2026).

## Decisões pendentes

- **Teto e piso por mês ou no projeto inteiro?**
- **Teto por cargo ou total?**

## Contexto técnico

- **Comportamento atual:** PROVADO: `budget_roles` (cargo, senioridade, `hourly_rate`) e
  `budget_role_months` (horas por mês) já existem.
- **Provas esperadas:** cenários 1 e 2 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
