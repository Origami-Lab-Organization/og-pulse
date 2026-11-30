# US-0060 — Orçamento com percentual: receita cheia e ponderada

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** NÃO PRONTA
- **Épico:** Orçamento composto (épico 3), 3.2b
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026
- **Depende de:** US-0059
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

- Inclui: benefício potencial, percentual, receita cheia (potencial × percentual) e ponderada (cheia
  × chance do orçamento, US-0058).
- Não inclui: o benefício utilizado e a receita pela NF (portfólio de Fomento, épico 6).

## Critérios de aceite

**Cenário 1: receita cheia e ponderada**

- **Dado** o componente de percentual com benefício potencial e percentual;
- **Então** o orçamento mostra a receita cheia e a ponderada pela chance.

## Decisões (Victor Couto)

1. Percentual sobre o potencial benefício gerado (24/11/2026).
2. Receita ponderada pela chance: aceita (25/11/2026).
3. O GP lança depois o benefício potencial e o utilizado, pelo valor real da NF (24/11/2026).

## Decisões pendentes

- **Distribuição no tempo:** o orçamento estima quando a receita entra (mensal, trimestral, ao fim)
  ou só o total?
- **Teto ou piso do percentual:** existe valor mínimo ou máximo combinado com o cliente?
- **Revisão antes de renovar:** o percentual revisto fica no orçamento ou só no card do Fomento?

## Contexto técnico

- **Comportamento atual:** PROVADO: `budgets.success_fee_percent`, `success_fee_type` e
  `expected_revenue_12m` existem para a forma única de hoje.
- **Provas esperadas:** a decidir com as pendências.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
