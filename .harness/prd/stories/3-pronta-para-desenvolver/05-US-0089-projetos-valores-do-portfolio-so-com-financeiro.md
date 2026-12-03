# US-0089 — Portfólio para todos, com valores só para quem lê o financeiro

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Portfólio de projetos
- **Prioridade:** 5
- **Aprovada por / em:** Victor Couto, 03/12/2026
- **Relacionadas:** US-0087, US-0086, US-0035, US-0037, ADR-0002, ADR-0027, ADR-0024, ADR-0046 (e a
  ADR-0059, que chega com a US-0086)

## Descrição

**Como** pessoa da equipe de um projeto,
**quero** abrir o Portfólio e ver os projetos de que faço parte,
**para** acompanhar meus projetos pelo mesmo quadro que o resto do time usa, sem ver valores que
não são para mim.

### Contexto

Achado da US-0087 (02/12/2026): o Portfólio soma valores que a RLS esconde de quem não tem
`financeiro:ler` e mostraria R$ 0 onde há dinheiro. Levantamento em produção (03/12/2026): hoje
ninguém tem `portfolio:ler` sem `financeiro:ler`. Nos três tenants, Admin e Gerente têm as duas, e
Colaborador e DP não têm nenhuma. Nenhuma exceção individual muda isso. As Análises já estão
cobertas: as telas com valor exigem `financeiro:ler` (`/analises/financeiro`) e as de horas
(`/analises/meu-time`, `horas-nao-lancadas`, `horas-por-projeto`) não mostram dinheiro.

Decisão do Victor Couto (03/12/2026): todas as pessoas têm acesso ao Portfólio. Quem não tem o
financeiro não vê os indicadores de valor do topo, e o Colaborador vê por lá os projetos de que faz
parte.

**Por que não basta dar `portfolio:ler` a todos.** No banco, `portfolio:ler` é o alcance a **todos**
os projetos da empresa (ADR-0002), não só a tela. Produção, 03/12/2026, a usa em nove lugares:

- funções `email_readable_project_ids` e `transcription_readable_project_ids` (e-mails e reuniões
  de qualquer projeto);
- policies de `project_edit_logs`, `project_gpo_actions`, `project_gpo_action_reviews`,
  `project_gpo_reports`, `project_ritos`, `project_rito_occurrences` e `portfolio_goals`.

Dada ao Colaborador, ela abriria os e-mails, as reuniões, os ritos, o GPO e o log de qualquer
projeto. Por isso a tela se separa da capacidade: o Portfólio abre para quem lê projetos, e
`portfolio:ler` continua sendo o alcance a todos.

## Critérios de aceite

**Cenário 1: o Colaborador vê os projetos dele no Portfólio**

- **Dado** uma pessoa sem `portfolio:ler` que está na equipe de dois projetos (alocada ou membro) ou
  é a GP deles;
- **Quando** abre Projetos › Portfólio;
- **Então** vê o quadro por fase e a tabela só com esses dois projetos, com os mesmos filtros; os
  outros projetos da empresa não aparecem;
- **E** abrir um card leva à tela do projeto que ela já tem (a visão do membro, US-0086, ou a tela
  completa, se gere o projeto).

**Cenário 2: sem `financeiro:ler`, nenhum valor**

- **Dado** uma pessoa sem `financeiro:ler`;
- **Quando** abre o Portfólio;
- **Então** não aparecem os indicadores do topo (carteira ativa, receita esperada, recebido no ano,
  margem bruta e as metas), nem o olho de ocultar valores;
- **E** o card mostra nome, cliente, GP, datas e fase, sem o valor do contrato e sem o sino de
  pendências (as pendências são de NF e margem);
- **E** a tabela não tem a coluna de valor;
- **E** em nenhum lugar da tela aparece R$ 0 no lugar de um valor escondido.

**Cenário 3: com `financeiro:ler`, nada muda**

- **Dado** o Admin ou o Gerente (`portfolio:ler` e `financeiro:ler`);
- **Quando** abre o Portfólio;
- **Então** vê todos os projetos, os indicadores, as metas, os valores e o sino, como hoje.

**Cenário 4: um caminho só para os projetos**

- **Dado** qualquer pessoa;
- **Quando** olha o menu;
- **Então** "Meus Projetos" não aparece mais: Projetos › Portfólio é o caminho para os projetos;
- **E** o endereço antigo `/my-projects` abre o Portfólio, e `/my-projects/:id` continua abrindo o
  projeto (redireciona para `/projects/:id`, US-0086);
- **E** o tour de boas-vindas aponta para o Portfólio.

**Cenário 5: o alcance a todos os projetos não muda**

- **Dado** uma pessoa sem `portfolio:ler`;
- **Quando** pede pela API os e-mails, as reuniões, os ritos, o GPO, o log de edição ou as metas do
  portfólio de um projeto de que não faz parte;
- **Então** o banco não entrega nada, como hoje;
- **E** as metas do portfólio (receita e margem) passam a ser lidas só com `financeiro:ler`, além de
  `portfolio:ler`.

## Decisões (Victor Couto, 03/12/2026)

1. Todas as pessoas têm acesso ao Portfólio; o Colaborador vê por lá os projetos de que faz parte
   (na equipe ou como GP).
2. Sem `financeiro:ler`: sem os indicadores de valor do topo, sem valor no card e na tabela, sem o
   sino e sem o olho.
3. O Portfólio substitui "Meus Projetos" no menu de todos; `/my-projects` abre o Portfólio.

## Contexto técnico

- **Rota e menu:** `/projetos/portfolio` passa de `portfolio:ler` para `projeto:ler` (Colaborador já
  tem), em `App.tsx`, `nav-config.ts`, `sidebar-nav.ts`, `helpTopics.ts` e `tour.ts`. Sai o item
  "Meus Projetos" (`hiddenWhenCan: 'portfolio:ler'`); `/my-projects` redireciona. Conferir quem usa
  `can('portfolio:ler')` para escolher caminho (`MyProjects.tsx:81`, `ProjectDetail.tsx:126`,
  `MessageReader.tsx:86`, `ProjetoVistoPeloMembro.tsx:168`, `visaoDoMembro.ts`) e trocar o destino
  "Meus Projetos" pelo Portfólio.
- **Escopo sem `portfolio:ler`:** a policy de `projects` deixa a empresa inteira ler nome, datas e
  fase (Meus Projetos, timesheet, atividades). O filtro "só os meus" fica no `usePortfolioProjects`
  (equipe por `project_members`/`project_role_allocations` ou `manager_id`), pela mesma regra do
  `is_project_team_member`. Não é proteção de dado: é a lista certa para a pessoa.
- **Valores:** a tela decide por `can('financeiro:ler')`, a mesma regra da US-0087. A RLS já
  protege `project_financials`, parcelas e custos. Sem a capacidade, o hook não pede valor nem
  margem (não há R$ 0 calculado). Inventário: `PortfolioKPIBar`, `PortfolioCard` (valor e
  `AlertBell`), `PortfolioTable` (coluna de valor), o olho, `usePortfolioProjects.ts:123`.
- **Metas:** a policy de `portfolio_goals` (20261124120000) passa a exigir também `financeiro:ler`
  (migration nova; compatível com o front de hoje, porque todo `portfolio:ler` em produção tem
  `financeiro:ler`). Linha na `capability-matrix.md`.
- **Capacidade:** nenhuma nova. Matriz: a tela do Portfólio passa a `projeto:ler`; `portfolio:ler`
  segue como o alcance a todos os projetos.
- **Provas:** testes de tela por capacidade (Colaborador, Gerente, `portfolio:ler` sem
  `financeiro:ler`); e2e do Colaborador sem nenhum R$ e só com os projetos dele; ensaio em produção
  da policy das metas (BEGIN…ROLLBACK) e do Cenário 5.
