# US-0064 — Aditivo do orçamento, registrado pelo GP

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Orçamento composto (épico 3), 3.4
- **Pedida por / em:** Victor Couto, refino de 25/11/2026; pendências respondidas em 30/11/2026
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

- Inclui:
  - aditivo de valor, prazo ou horas no orçamento aceito, pela mesma composição de custos e markup
    (US-0059);
  - registro e aprovação pelo GP; fora da regra (margem abaixo do mínimo ou comissão acima do
    máximo), também a aprovação do admin, como no orçamento;
  - aviso no sino ao comercial da conta;
  - conta como venda de expansão para o comercial e para o GP; o aditivo que reduz o valor conta como
    expansão negativa.
- Não inclui: Oportunidade de expansão (fluxo normal da Prospecção).

## Critérios de aceite

**Cenário 1: o GP registra o aditivo**

- **Dado** um projeto com orçamento aceito;
- **Quando** o GP registra e aprova um aditivo de valor, prazo ou horas;
- **Então** o orçamento ganha uma versão com o aditivo, e o projeto passa a valer por ela;
- **E** o comercial da conta recebe o aviso no sino;
- **E** o aditivo conta como venda de expansão para o comercial da conta e para o GP.

**Cenário 1b: aditivo dentro do prazo**

- **Dado** um projeto com parcelas recebidas e a receber;
- **Quando** o GP registra um aditivo de valor sem mudar o prazo;
- **Então** o valor se divide igualmente entre as parcelas ainda não recebidas;
- **E** as já recebidas não mudam.

**Cenário 1c: aditivo com mais prazo**

- **Dado** um projeto;
- **Quando** o GP registra um aditivo de escopo e prazo, com o número de parcelas novas;
- **Então** as parcelas novas entram com o valor das combinadas no orçamento, ou com o valor que o GP
  informar;
- **E** as datas delas são mensais depois da última parcela, editáveis;
- **E** o prazo do projeto vai até a última.

**Cenário 2: aditivo fora da regra**

- **Dado** um aditivo que deixa a margem líquida abaixo do mínimo da configuração;
- **Então** ele só passa a valer depois da aprovação do admin.

**Cenário 3: aditivo que reduz o valor**

- **Dado** um aditivo que corta escopo e reduz o valor;
- **Então** ele conta como expansão negativa nos indicadores do comercial da conta e do GP.

## Decisões (Victor Couto, 25/11/2026)

1. Aditivo muda valor, prazo ou horas do mesmo projeto; orçamento novo é expansão.
2. O GP registra e aprova; o comercial da conta é avisado no sino.
3. Conta como venda de expansão para o comercial da conta e para o GP.

4. Aditivo que reduz o valor conta como expansão negativa (30/11/2026).
5. Aditivo fora da regra precisa também da aprovação do admin, como o orçamento (30/11/2026).

## Decisões antes do desenvolvimento (Victor Couto, 30/11/2026)

- O GP registra o aditivo no projeto ("Registrar aditivo" na Visão Geral), com valor, prazo ou horas e
  o motivo; o projeto lista os aditivos; o orçamento aceito ganha uma versão com ele.
- Aditivo de valor dentro do prazo: só aumenta o valor das parcelas; o valor se divide igualmente entre
  as parcelas ainda não recebidas. Na redução de escopo, o mesmo, para menos.
- Aditivo de escopo e prazo: acrescenta parcelas, do mesmo valor das combinadas no orçamento ou de outro
  valor; as datas das novas são mensais depois da última parcela, já preenchidas e editáveis pelo GP; o
  prazo do projeto vai até a última.

## Contexto técnico

- **Comportamento atual:** PROVADO: versões em `budget_versions`; sino de notificações (ADR-0051).
- **Provas esperadas:** cenários 1 a 3 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
