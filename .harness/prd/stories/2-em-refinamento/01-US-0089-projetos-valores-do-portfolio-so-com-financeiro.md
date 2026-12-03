# US-0089 — Portfólio e Análises sem valores para quem não lê o financeiro

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** A REFINAR
- **Épico:** Portfólio de projetos
- **Prioridade:** 1
- **Aprovada por / em:** —
- **Relacionadas:** US-0087, US-0086, ADR-0027, ADR-0024, ADR-0046 (e a ADR-0059, que chega com a US-0086)

## Descrição

**Como** dono da conta,
**quero** que o Portfólio e as Análises mostrem valores só para quem lê o financeiro,
**para** quem acompanha os projetos sem `financeiro:ler` não ver um número errado (R$ 0) nem um
valor que não deveria.

### Contexto

Achado da US-0087 (02/12/2026). O valor do contrato já está em `project_financials`, protegido por
`financeiro:ler` desde a PUL-164, e o Portfólio lê o que a RLS esconde como zero
(`usePortfolioProjects.ts:123`); a US-0087 acrescenta a esse grupo os dados comerciais do projeto.
O Portfólio e as Análises continuam abertos a quem tem `portfolio:ler` e somam esses valores: sem
a capacidade, mostram R$ 0 onde há dinheiro — hoje, não a partir da US-0087. Decisão do Victor
Couto (02/12/2026): fica fora da US-0087, numa história própria.

## Para refinar

- Quem tem hoje `portfolio:ler` sem `financeiro:ler`, em produção e nos perfis padrão?
- No Portfólio (cards, colunas, indicadores e metas de receita e margem): esconder os valores ou
  mostrar mascarado, como o olho de ocultar valores?
- Nas Análises: quais telas ficam inteiras só para `financeiro:ler` (receita, margem, P&L, custo
  por centro) e quais seguem abertas sem valores (horas, alocação, OKRs)?
- As metas do portfólio (receita e margem) aparecem para quem não lê o financeiro?

## Contexto técnico

- Inventário: hooks do Portfólio (`usePortfolioProjects`, indicadores e metas) e das Análises
  (`useRevenueAnalytics`, `useAnalyticsData`, `useFinancialEvolution`, `useProjectHealthData`), e as
  RPCs de relatório que somam valor.
- A regra de tela é a mesma da US-0087: valor só para quem tem `financeiro:ler` (abas e campos de
  valor somem sem a capacidade); a RLS já protege os valores.
- **Provas:** testes de tela por capacidade; e2e sem `financeiro:ler` sem nenhum R$ 0 enganoso.
