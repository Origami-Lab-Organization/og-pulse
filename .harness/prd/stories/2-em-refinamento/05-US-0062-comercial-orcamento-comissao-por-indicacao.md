# US-0062 — Orçamento com comissão por indicação

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** PRONTA COM RESSALVAS
- **Épico:** Orçamento composto (épico 3), 3.2d
- **Pedida por / em:** Victor Couto, refino de 25/11/2026
- **Depende de:** US-0059, US-0051 (marca Parceiro)
- **Relacionadas:** épico 6.4 (indicação a parceiro no portfólio de Fomento)

## Descrição

**Como** pessoa do comercial,
**quero** orçar a comissão que a Origami recebe por indicar um cliente a um parceiro,
**para** prever essa receita e acompanhá-la depois no portfólio de Fomento.

### Contexto

Exemplo do refino: a Origami indica a Bry para a PIN; a PIN submete um pleito de R$ 5 mi à FINEP e
cobra 5% se der certo; a Origami recebe 20% desses 5%, à medida que a Bry recebe a verba (às vezes
parcelada) e repassa à PIN. A Bry aparece como atendida e a PIN como pagadora. Só acompanhamento
financeiro: sem equipe nem horas.

### Escopo

- Inclui: empresa atendida e parceiro pagador (com a marca Parceiro); valor do pleito, percentual do
  parceiro e percentual da Origami; receita cheia e ponderada.
- Não inclui: as parcelas liberadas e o acompanhamento (épico 6.4).

## Critérios de aceite

**Cenário 1: a conta da comissão**

- **Dado** o componente de comissão por indicação com o pleito de R$ 5 mi, 5% do parceiro e 20% da
  Origami;
- **Então** o orçamento mostra a receita cheia de R$ 50 mil e a ponderada pela chance;
- **E** mostra a empresa atendida e o parceiro que paga.

## Decisões (Victor Couto, 25/11/2026)

1. Comissão é percentual sobre o valor que o parceiro cobra.
2. Atendida e pagadora separadas; só acompanhamento financeiro, sem equipe nem horas.

## Decisões pendentes

- **De quem é a Oportunidade:** da empresa atendida (Bry) ou do parceiro (PIN)?

## Contexto técnico

- **Comportamento atual:** PROVADO: modelo "Comissão por indicação" (`indication`) já existe no
  catálogo de Acesso a Capital; marca Parceiro em `prospect_marcas_da_empresa` (US-0051).
- **Provas esperadas:** cenário 1 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
