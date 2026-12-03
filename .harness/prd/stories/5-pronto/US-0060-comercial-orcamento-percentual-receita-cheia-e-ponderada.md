# US-0060 — Orçamento com percentual: receita cheia e ponderada

- **Status:** Pronto (testado pelo Victor em 02/12/2026; PR #140)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Orçamento composto (épico 3), 3.2b
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026; pendências respondidas em 30/11/2026
- **Depende de:** US-0059 (componentes e composição de custos)
- **Relacionadas:** épico 6 (Lei do Bem e Acesso a Capital no portfólio de Fomento)

## Descrição

**Como** pessoa do comercial,
**quero** orçar a taxa de sucesso como percentual sobre o benefício potencial, vendo a receita cheia
e a ponderada pela chance,
**para** propor o percentual ao cliente e prever a receita sem contar com ela inteira.

### Contexto

Na Lei do Bem e no Acesso a Capital a Origami recebe um percentual do benefício gerado. Na Lei do Bem
a receita acompanha o uso do benefício pelo cliente (mensal ou trimestral, conforme o recolhimento de
impostos). Projeto baseado em sucesso guarda o valor que geramos e o valor que recebemos.

### Escopo

- Inclui:
  - combinar formas num orçamento (vinda da US-0059, 30/11/2026): um componente de receita por forma
    do modelo escolhido, a começar por escopo fixo + percentual, que passa a aparecer na lista de
    modelos; o total é a soma dos componentes;
  - benefício potencial e percentual;
  - receita cheia (potencial × percentual) e ponderada (cheia × chance padrão do serviço, do catálogo; a chance não fica no orçamento, US-0058), só o
    total, sem distribuir no tempo;
  - a composição de custos (equipe e outros custos), como em todo orçamento (US-0059);
  - margem líquida calculada sobre a receita ponderada; abaixo do mínimo da configuração, pede a
    aprovação do admin, como na US-0059.
- Não inclui:
  - valor mínimo ou teto: a receita é sempre benefício × percentual;
  - quando a receita entra, o benefício utilizado e a receita pela NF (portfólio de Fomento, épico 6);
  - a revisão do percentual antes de renovar (épico 6).

## Critérios de aceite

**Cenário 1: receita cheia e ponderada**

- **Dado** o componente de percentual com benefício potencial e percentual;
- **Então** o orçamento mostra a receita cheia e a ponderada pela chance, só os totais.

**Cenário 1b: escopo fixo + percentual**

- **Dado** um serviço com o modelo "Escopo fixo + Percentual";
- **Então** o orçamento mostra um componente de escopo fixo (US-0059) e um de percentual;
- **E** o fixo sai da composição de custos com o markup e o percentual vem por cima;
- **E** a margem mostrada soma o fixo e o percentual ponderado.

**Cenário 2: margem pela receita ponderada**

- **Dado** a composição de custos do orçamento (equipe e outros custos);
- **Então** a margem líquida é calculada sobre a receita ponderada;
- **E** abaixo do mínimo da configuração, o orçamento pede a aprovação do admin e não vai para Enviado
  enquanto ela estiver pendente.

## Decisões (Victor Couto)

1. Percentual sobre o potencial benefício gerado (24/11/2026).
2. Receita ponderada pela chance: aceita (25/11/2026). A chance é a padrão do serviço, do catálogo,
   e só pondera a parte em percentual; não fica no orçamento (30/11/2026).
3. O GP lança depois o benefício potencial e o utilizado, pelo valor real da NF (24/11/2026).

4. Só o total no orçamento; quando a receita entra é lançado no projeto (30/11/2026).
5. Sem mínimo nem teto: só o percentual (30/11/2026).
6. A margem compara os custos com a receita ponderada; fora da regra, aprovação do admin
   (30/11/2026).

## Decisões antes do desenvolvimento (Victor Couto, 30/11/2026)

- No modelo "Escopo fixo + Percentual", o fixo sai da composição de custos com o markup, como no escopo
  fixo puro, e cobre os custos; o percentual vem por cima. A margem mostrada soma o fixo e o percentual
  ponderado pela chance padrão do serviço.

## Decisão depois do teste (Victor Couto, 02/12/2026)

- No modelo "Escopo fixo + Percentual", a **comissão em percentual incide só sobre a parte de escopo
  fixo**. A parte em percentual (êxito) não paga comissão: dela saem só os impostos e as despesas
  administrativas. Assim, mudar a comissão mexe no preço e na margem do fixo, e a contribuição do
  percentual para a margem do conjunto não muda. As comissões pagas em percentual (US-0063) entram no
  markup do fixo; as em valor são custo.

## Contexto técnico

- **Comportamento atual:** PROVADO: `budgets.success_fee_percent`, `success_fee_type` e
  `expected_revenue_12m` existem para a forma única de hoje.
- **Riscos para investigar:** orçamentos de taxa de sucesso de hoje (`billing_type = success_fee`)
  lidos como um componente de percentual.
- **Provas esperadas:** cenários 1 e 2 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1. Receita cheia e ponderada | `src/test/orcamento.percentual.test.ts` (ponderada pela chance; sem chance, a cheia) |
| 1b. Escopo fixo + percentual | Mesmo teste: a margem do conjunto soma o fixo e 74% da ponderada (sem comissão sobre o percentual, decisão de 02/12/2026) |
| 2. Margem pela ponderada | Mesmo teste: `margemDaRegra` confere a ponderada (percentual) e o conjunto (combinado) |
