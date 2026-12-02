# US-0059 — Orçamento de escopo fixo em parcelas, e cortesia

- **Status:** Pronto (testado pelo Victor em 02/12/2026; PR #140)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Orçamento composto (épico 3), 3.2a
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026; fatiamento por forma em 29/11/2026;
  escopo fixo, aprovação e cortesia respondidos em 30/11/2026
- **Depende de:** US-0058
- **Relacionadas:** US-0060 (percentual), US-0061 (cobrança por hora), US-0062 (comissão por indicação)

## Descrição

**Como** pessoa do comercial,
**quero** orçar o escopo fixo pela composição de custos, dividido nas parcelas combinadas, e a
cortesia sem receita,
**para** propor ao cliente o valor e as parcelas que a Origami pode cumprir.

### Contexto

Hoje o orçamento escolhe uma forma de cobrança só, e o assistente muda de passos conforme ela. O
refino decidiu que o orçamento combina formas (o modelo de receita do serviço diz quais e se são
exclusivas ou combinadas). Esta história cria a estrutura de componentes e entrega duas formas:
escopo fixo e cortesia (projeto de entrada, sem receita).

Toda composição de custo de projeto é feita do mesmo jeito: as horas da equipe e os outros custos,
com a fórmula de markup (despesas administrativas, impostos, comissão e margem líquida) que o
orçamento já usa. No escopo fixo, o valor que sai dessa conta é dividido pelo número de parcelas que
o comercial aponta.

### Escopo

- Inclui:
  - escopo fixo: valor pela composição de custos com o markup, dividido em parcelas iguais pelo
    número de parcelas informado; sem datas no orçamento;
  - comissão (até o máximo da configuração, hoje 5%) e margem líquida (com o mínimo da configuração,
    hoje 20%) abertas para o comercial, como hoje;
  - aprovação do admin só fora da regra (margem abaixo do mínimo ou comissão acima do máximo), como
    hoje; com a aprovação pendente, o orçamento não vai para Enviado;
  - cortesia: modelo de receita do serviço; o orçamento tem equipe e custos, sem receita, e fica fora
    dos indicadores de receita e margem; o projeto de cortesia só fica ativo no portfólio com a
    aprovação do admin;
  - total do orçamento como soma dos componentes.
- Não inclui:
  - percentual, cobrança por hora e comissão por indicação (US-0060 a US-0062);
  - combinar formas num orçamento (componentes de receita), que vai para a US-0060, com o primeiro
    modelo combinado com formulário (escopo fixo + percentual) (30/11/2026);
  - as datas das parcelas, que entram no Ganho, quando o projeto abre no portfólio (épico 4);
  - a aprovação do admin para o projeto de cortesia ficar ativo e a saída dele dos indicadores, que
    entram no épico 4, quando o projeto herdar o modelo de receita do orçamento (30/11/2026).

## Critérios de aceite

**Cenário 1: escopo fixo pela composição de custos**

- **Dado** o componente de escopo fixo com a equipe (cargos e horas) e os outros custos;
- **Então** o valor sai da composição com o markup (despesas administrativas, impostos, comissão e
  margem líquida);
- **Quando** o comercial informa o número de parcelas;
- **Então** o orçamento mostra o valor de cada parcela, igual, sem datas.

**Cenário 2: aprovação fora da regra**

- **Dado** um orçamento com margem líquida abaixo do mínimo ou comissão acima do máximo da
  configuração;
- **Então** ele pede a aprovação do admin, como hoje;
- **E** enquanto a aprovação estiver pendente, não vai para Enviado;
- **E** dentro da regra, vai direto para Enviado.

**Cenário 3: cortesia**

- **Dado** um serviço com o modelo de receita "Cortesia";
- **Então** o orçamento de cortesia tem equipe e custos, sem receita (o formulário sem receita, pelo
  modelo, US-0058).

## Decisões (Victor Couto)

1. Um orçamento combina formas; o comercial informa quais compõem, dentro do modelo do serviço
   (24 e 25/11/2026).
2. Escopo fixo: parcelas com data (24/11/2026).
3. Cortesia: forma de receita do projeto de entrada gratuito, com custos, fora dos indicadores de
   receita e margem (25/11/2026).
4. Uma história por forma (29/11/2026).

5. **Escopo fixo pela composição de custos** (30/11/2026): horas da equipe e outros custos com o
   markup; o valor é dividido pelo número de parcelas apontado pelo comercial; comissão (máx. 5%) e
   margem líquida (mín. 20%) abertas, como hoje.
6. **Aprovação do admin só fora da regra**, como hoje (30/11/2026).
7. **Sem datas de parcela no orçamento** (30/11/2026): as datas entram quando o orçamento é aceito, a
   Oportunidade vai a Ganho e o projeto abre no portfólio.
8. **Cortesia é modelo de receita** (30/11/2026); o projeto de cortesia só fica ativo no portfólio com
   a aprovação do admin.
9. **Combinar formas vai para a US-0060** (30/11/2026): só há modelo combinado com formulário quando o
   percentual existir.
10. **Aprovação e indicadores da cortesia no épico 4** (30/11/2026), com a herança do modelo de receita
    pelo projeto no Ganho; a regra (decisão 8) continua valendo.

## Contexto técnico

- **Comportamento atual:**
  - PROVADO: `budgets.billing_type` guarda uma forma só; o assistente `src/pages/BudgetForm.tsx`
    monta passos por `BillingType`; `service_revenue_models.formas` guarda as formas de cada modelo
    (US-0046).
  - PROVADO: comissão máxima e margem mínima vêm da configuração financeira
    (`financialSettings.commission_percent` e `net_margin_percent` em `BudgetForm.tsx`); abaixo do
    mínimo, `margin_override_pending` pede a aprovação dos admins.
  - PROVADO: o tipo `no_revenue` já existe no assistente (markup zero), base para a cortesia.
- **Riscos para investigar:** orçamentos atuais (uma forma) lidos como um componente só; Análises e
  Portfólio que leem `final_total` e `billing_type`.
- **Provas esperadas:** cenários 1 a 3 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
