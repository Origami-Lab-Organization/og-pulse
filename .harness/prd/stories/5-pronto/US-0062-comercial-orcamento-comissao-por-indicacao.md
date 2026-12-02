# US-0062 — Orçamento com comissão por indicação

- **Status:** Pronto (testado pelo Victor em 02/12/2026; PR #140)
- **Tipo:** história
- **Prontidão:** PRONTA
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
  - valor do pleito, percentual do parceiro e percentual da Origami; só a receita cheia;
  - só receita: sem equipe, custos, markup nem aprovação de margem.
- Não inclui: as parcelas liberadas e o acompanhamento (épico 6.4).

## Critérios de aceite

**Cenário 1: a conta da comissão**

- **Dado** uma Oportunidade qualificada da PIN e o componente de comissão por indicação com o pleito de
  R$ 5 mi, 5% do parceiro e 20% da Origami;
- **Então** o orçamento mostra a receita de R$ 50 mil;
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

## Decisões antes do desenvolvimento (Victor Couto, 30/11/2026)

- A comissão por indicação mostra só a receita cheia, sem ponderar pela chance (a chance pondera só a
  forma percentual).

## Contexto técnico

- **Comportamento atual:**
  - PROVADO: modelo "Comissão por indicação" (`indication`) já existe no catálogo de Acesso a Capital.
  - PROVADO: o cadastro de empresa nova da Prospecção consulta o CNPJ
    (`src/components/prospeccao/ProspectCompanySelect.tsx`, `CnpjLookupField.tsx`).
  - PROVADO: marca Parceiro em `prospect_marcas_da_empresa` (US-0051), opcional aqui.
- **Provas esperadas:** cenários 1 e 2 no localhost.

## Implementação

- Migration `20261130140000_orcamento_comissao_por_indicacao` (aplicada em produção; no PR #131):
  `budgets.empresa_atendida_id` (FK `prospect_companies`, mesmo tenant por gatilho), `valor_do_pleito`,
  `percentual_do_parceiro` e `percentual_da_origami`.
- O modelo com a forma `indication` abre o formulário em dois passos: Dados Básicos › Comissão. A
  empresa atendida vem do seletor da Prospecção (empresa do Pulse, cliente ou CNPJ novo, que nasce no
  Pulse com os dados da Receita). Quem paga é a empresa da Oportunidade.
- Regra em `src/lib/budget/comissaoPorIndicacao.ts`; tela em `src/components/budgets/ComissaoPorIndicacao.tsx`.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1. A conta da comissão | R$ 5 mi × 5% × 20% = R$ 50 mil, gravado em `final_total`; sem equipe, custos nem aprovação de margem (localhost, a conferir) |
| 1. Atendida de outra organização | Recusada pelo gatilho (ensaio BEGIN/ROLLBACK, 3/3) |
| 2. Parceiro fora da Base | Cadastro da Prospecção com CNPJ (US-0053), sem mudança nesta história (localhost, a conferir) |
