# US-0062 — Orçamento com comissão por indicação

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA COM RESSALVAS
- **Épico:** Orçamento composto (épico 3), 3.2d
- **Pedida por / em:** Victor Couto, refino de 25/11/2026; pendências respondidas em 30/11/2026
- **Depende de:** US-0058, US-0059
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

Esta história é a comissão que a Origami **recebe** por indicar. Quando um parceiro indica um cliente
à Origami, a Origami **paga** comissão: isso é custo do orçamento do projeto do cliente (US-0063).

Parceiros costumam ser ME ou EPP, fora da Base (só médias e grandes). A Oportunidade do parceiro nasce
pelo cadastro da Prospecção, que consulta o CNPJ na Receita e cria a empresa no Pulse mesmo fora da
Base; a página da empresa já mostra empresas que só existem no Pulse (US-0053).

### Escopo

- Inclui:
  - a Oportunidade e o orçamento são do parceiro (o pagador), e seguem a regra de todas: orçamento só
    a partir de Oportunidade qualificada (US-0058);
  - a empresa atendida escolhida no orçamento, entre as empresas do Pulse ou da Base;
  - valor do pleito, percentual do parceiro e percentual da Origami; receita cheia e ponderada;
  - só receita: sem equipe, custos, markup nem aprovação de margem.
- Não inclui: as parcelas liberadas e o acompanhamento (épico 6.4).

## Critérios de aceite

**Cenário 1: a conta da comissão**

- **Dado** uma Oportunidade qualificada da PIN e o componente de comissão por indicação com o pleito de
  R$ 5 mi, 5% do parceiro e 20% da Origami;
- **Então** o orçamento mostra a receita cheia de R$ 50 mil e a ponderada pela chance;
- **E** mostra a Bry como empresa atendida e a PIN como quem paga;
- **E** não pede equipe, custos nem aprovação de margem.

**Cenário 2: parceiro fora da Base**

- **Dado** um parceiro ME ou EPP, que não está na Base;
- **Quando** o comercial cria a Oportunidade pelo cadastro da Prospecção, com o CNPJ;
- **Então** a empresa do parceiro nasce no Pulse com os dados da Receita, e o orçamento segue a mesma
  regra.

## Decisões (Victor Couto, 25/11/2026)

1. Comissão é percentual sobre o valor que o parceiro cobra.
2. Atendida e pagadora separadas; só acompanhamento financeiro, sem equipe nem horas.

3. A Oportunidade e o orçamento são do parceiro, que paga (30/11/2026).
4. Só receita: sem composição de custos nem margem mínima (30/11/2026).
5. Parceiros ME ou EPP entram pelo cadastro com CNPJ, fora da Base (30/11/2026).
6. A Oportunidade do parceiro passa pela qualificação, como as outras (30/11/2026).

## Decisões pendentes

- **Receita ponderada na indicação** (30/11/2026): a chance só pondera a parte em percentual, com a
  chance padrão do serviço. A comissão por indicação é um percentual do que o parceiro cobra, mas não é
  a forma "percentual": ela tem receita ponderada (pela chance padrão do serviço) ou só a cheia? Muda o
  cenário 1. Refinar antes de desenvolver.

## Contexto técnico

- **Comportamento atual:**
  - PROVADO: modelo "Comissão por indicação" (`indication`) já existe no catálogo de Acesso a Capital.
  - PROVADO: o cadastro de empresa nova da Prospecção consulta o CNPJ
    (`src/components/prospeccao/ProspectCompanySelect.tsx`, `CnpjLookupField.tsx`).
  - PROVADO: marca Parceiro em `prospect_marcas_da_empresa` (US-0051), opcional aqui.
- **Provas esperadas:** cenários 1 e 2 no localhost.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
