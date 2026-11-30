# US-0063 — Custos do orçamento revistos

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Orçamento composto (épico 3), 3.3
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026; pendências respondidas em 30/11/2026
- **Depende de:** US-0058, US-0059 (composição de custos e markup)

## Descrição

**Como** pessoa do comercial,
**quero** lançar no orçamento os custos que de fato acontecem no projeto e a comissão paga, em
percentual ou valor,
**para** que a margem do orçamento seja a que o projeto vai ter.

### Contexto

Os custos continuam únicos, do projeto como um todo, mesmo com várias formas de receita. O refino
decidiu que viagem já cobre por enquanto, mais um "Outros" para o GP, e que a comissão paga pode ser
percentual ou valor. Hoje o orçamento tem materiais, fornecedores e assinaturas, que ficam.

A comissão paga é a que a Origami paga a um parceiro que indicou o cliente (o contrário da US-0062, em
que a Origami recebe por indicar).

### Escopo

- Inclui:
  - equipe (cargos e horas), materiais, fornecedores e assinaturas, como hoje;
  - viagem e "Outros", novos;
  - comissões pagas, uma por beneficiário: o parceiro que indicou (empresa do Pulse) e quem vendeu
    (comercial, GP ou admin), cada uma em percentual ou valor; a soma até o máximo da configuração
    (hoje 5% da receita), acima disso com a aprovação do admin;
  - impostos e despesas administrativas como percentuais da configuração financeira, como hoje, sem
    ajuste no orçamento.
- Não inclui: lançar os custos reais no projeto; o "Outros" real o GP lança no projeto, nos custos do
  projeto (épico de custos do projeto).

## Critérios de aceite

**Cenário 1: viagem e Outros**

- **Dado** um orçamento;
- **Então** o comercial prevê viagem e "Outros", ao lado de equipe, materiais, fornecedores e
  assinaturas;
- **E** todos entram na composição de custos e no markup (US-0059).

**Cenário 2: comissões pagas**

- **Dado** um orçamento;
- **Quando** o comercial informa as comissões, cada uma com o beneficiário (o parceiro que indicou ou
  quem vendeu: comercial, GP ou admin) e o percentual ou o valor;
- **Então** a margem considera a soma das comissões;
- **E** com a soma acima do máximo da configuração (hoje 5% da receita), o orçamento pede a aprovação do
  admin e não vai para Enviado enquanto ela estiver pendente.

**Cenário 3: impostos e despesas administrativas**

- **Dado** um orçamento;
- **Então** impostos e despesas administrativas vêm da configuração financeira vigente, sem ajuste.

## Decisões (Victor Couto)

1. Custos únicos, do projeto como um todo (24/11/2026).
2. Viagem já cobre por enquanto, mais "Outros" para o GP (25/11/2026).
3. Comissão paga em percentual ou valor (24/11/2026).

4. Custos: viagem, "Outros" e os de hoje (materiais, fornecedores, assinaturas) (30/11/2026).
5. O "Outros" real o GP lança no projeto; no orçamento, o comercial prevê (30/11/2026).
6. Comissão paga registrada para o parceiro, com o nome (30/11/2026).
7. Impostos e despesas administrativas como hoje, da configuração financeira (30/11/2026).

## Decisões antes do desenvolvimento (Victor Couto, 30/11/2026)

- A comissão paga vai para quem indicou ou vendeu: o parceiro (empresa do Pulse) e quem vendeu o projeto
  (comercial, GP ou admin). Um orçamento pode pagar a vários ao mesmo tempo.
- A soma das comissões respeita o máximo da configuração (hoje 5% da receita), em percentual ou em valor
  convertido; acima disso, o orçamento pede a aprovação do admin e não vai para Enviado enquanto ela
  estiver pendente, como a margem.

## Contexto técnico

- **Comportamento atual:** PROVADO: `budget_materials`, `budget_suppliers`, `budget_subscriptions`;
  `budgets.commission_percent`, `taxes_percent`, `admin_expenses_percent`.
- **Restrições:** percentuais financeiros com vigência, sem reescrever o passado (ADR-0036).
- **Provas esperadas:** cenários 1 a 3 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
