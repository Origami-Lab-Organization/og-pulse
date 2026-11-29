# US-0059 — Orçamento combina formas de receita: escopo fixo e cortesia

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** PRONTA COM RESSALVAS
- **Épico:** Orçamento composto (épico 3), 3.2a
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026; fatiamento por forma em 29/11/2026
- **Depende de:** US-0058
- **Relacionadas:** US-0060 (percentual), US-0061 (cobrança por hora), US-0062 (comissão por indicação)

## Descrição

**Como** pessoa do comercial,
**quero** montar o orçamento com uma ou mais formas de receita, conforme o modelo do serviço,
começando pelo escopo fixo e pela cortesia,
**para** propor exatamente o que foi combinado com o cliente, mesmo quando mistura formas.

### Contexto

Hoje o orçamento escolhe uma forma de cobrança só, e o assistente muda de passos conforme ela. O
refino decidiu que o orçamento combina formas (o modelo de receita do serviço diz quais e se são
exclusivas ou combinadas). Esta história cria a estrutura de componentes e entrega duas formas:
escopo fixo (parcelas com data) e cortesia (projeto de entrada, sem receita).

### Escopo

- Inclui:
  - o orçamento tem componentes de receita, um por forma do modelo escolhido;
  - escopo fixo: valor e parcelas com data;
  - cortesia: sem receita; o orçamento segue com equipe e custos; fica fora dos indicadores de
    receita e margem;
  - total do orçamento como soma dos componentes.
- Não inclui: percentual, cobrança por hora e comissão por indicação (US-0060 a US-0062).

## Critérios de aceite

**Cenário 1: as formas vêm do modelo**

- **Dado** um orçamento com um modelo de receita de duas formas (ex.: escopo fixo + percentual);
- **Então** ele mostra um componente para cada forma do modelo;
- **E** não deixa incluir forma que o modelo não aceita.

**Cenário 2: escopo fixo**

- **Dado** o componente de escopo fixo;
- **Quando** o comercial informa o valor e as parcelas com data;
- **Então** a soma das parcelas fecha o valor;
- **E** o orçamento mostra o total.

**Cenário 3: cortesia**

- **Dado** um orçamento de cortesia;
- **Então** ele não tem receita, mas tem equipe e custos como qualquer orçamento;
- **E** o projeto que nascer dele fica fora dos indicadores de receita e de margem.

## Decisões (Victor Couto)

1. Um orçamento combina formas; o comercial informa quais compõem, dentro do modelo do serviço
   (24 e 25/11/2026).
2. Escopo fixo: parcelas com data (24/11/2026).
3. Cortesia: forma de receita do projeto de entrada gratuito, com custos, fora dos indicadores de
   receita e margem (25/11/2026).
4. Uma história por forma (29/11/2026).

## Decisões pendentes

- **Parcelas que não fecham o valor:** o orçamento bloqueia ou só avisa?
- **Cortesia no catálogo:** vira um modelo de receita do serviço (como as outras formas) ou é uma
  marca que qualquer orçamento pode ter?

## Contexto técnico

- **Comportamento atual:** PROVADO: `budgets.billing_type` guarda uma forma só; o assistente
  `src/pages/BudgetForm.tsx` monta passos por `BillingType`; `service_revenue_models.formas` guarda
  as formas de cada modelo (US-0046).
- **Riscos para investigar:** orçamentos atuais (uma forma) lidos como um componente só; Análises e
  Portfólio que leem `final_total` e `billing_type`.
- **Provas esperadas:** cenários 1 a 3 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
