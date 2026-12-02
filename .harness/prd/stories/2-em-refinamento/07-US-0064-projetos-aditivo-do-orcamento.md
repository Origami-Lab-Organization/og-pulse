# US-0064 — Aditivo do orçamento, registrado pelo GP

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** PRONTA COM RESSALVAS
- **Épico:** Orçamento composto (épico 3), 3.4
- **Pedida por / em:** Victor Couto, refino de 25/11/2026
- **Depende de:** US-0058; épico 4 (o projeto nasce do orçamento aceito)

## Descrição

**Como** GP do projeto,
**quero** registrar e aprovar um aditivo que muda valor, prazo ou horas no mesmo orçamento,
**para** manter o projeto e a receita certos quando o escopo muda, sem abrir uma Oportunidade nova.

### Contexto

Mudança de escopo depois do Ganho é aditivo no mesmo orçamento; orçamento novo é para expansão
(novas fases ou outros projetos, por Oportunidade de expansão). O GP conduz, por ter a relação com o
cliente, e o comercial da conta precisa saber para expandir.

### Escopo

- Inclui: aditivo de valor, prazo ou horas no orçamento aceito; registro e aprovação pelo GP; aviso
  no sino ao comercial da conta; conta como venda de expansão para o comercial e para o GP.
- Não inclui: Oportunidade de expansão (fluxo normal da Prospecção).

## Critérios de aceite

**Cenário 1: o GP registra o aditivo**

- **Dado** um projeto com orçamento aceito;
- **Quando** o GP registra e aprova um aditivo de valor, prazo ou horas;
- **Então** o orçamento ganha uma versão com o aditivo, e o projeto passa a valer por ela;
- **E** o comercial da conta recebe o aviso no sino;
- **E** o aditivo conta como venda de expansão para o comercial da conta e para o GP.

## Decisões (Victor Couto, 25/11/2026)

1. Aditivo muda valor, prazo ou horas do mesmo projeto; orçamento novo é expansão.
2. O GP registra e aprova; o comercial da conta é avisado no sino.
3. Conta como venda de expansão para o comercial da conta e para o GP.

## Decisões pendentes

- **Aditivo que reduz valor:** também conta como expansão (negativa) ou fica fora dos indicadores?

## Contexto técnico

- **Comportamento atual:** PROVADO: versões em `budget_versions`; sino de notificações (ADR-0051).
- **Provas esperadas:** cenário 1 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
