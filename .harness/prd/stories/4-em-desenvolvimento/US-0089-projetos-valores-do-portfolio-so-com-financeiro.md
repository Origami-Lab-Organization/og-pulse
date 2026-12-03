# US-0089 — Portfólio para todos, com valores só para quem lê o financeiro

- **Status:** Em desenvolvimento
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

## Implementação

Branch `feat/us-0089-portfolio-para-todos` (da `feat/us-0087-telas-seguem-as-capacidades-expansao`, com
a US-0086 e a US-0087). Regra da tela em `src/lib/acessoAoPortfolio.ts` (`acessoAoPortfolio(can)`:
`todosOsProjetos` = `portfolio:ler`, `valores` = `financeiro:ler`, `metas` = as duas).

| Cenário | Como foi feito | Prova |
|---|---|---|
| 1 — o Colaborador vê os projetos dele | Sem `portfolio:ler`, `usePortfolioProjects` recorta a consulta por `or=(manager_id.eq.<pessoa>,id.in.(<equipe>))`: a equipe vem de `project_role_allocations` e `project_members` (`projetosDaEquipe`, a regra do `is_project_team_member`), concluídos inclusive; o GP do card vem do diretório (`get_employee_directory`), porque o Colaborador não lê `employees` de terceiros. O quadro por fase e os filtros de ano, cliente, linha/serviço e a busca ficam; o filtro "Meus projetos \| Todos" some (a lista já é só dos dele). O card abre `/projects/:id`, que escolhe a tela do membro ou a completa (US-0086/0087). A tela não tem tabela desde a US-0035: o `PortfolioTable` não está montado, mas também perdeu a coluna de valor sem `financeiro:ler` | `us-0089.portfolio-para-todos.tela` (Colaborador: Compete Minas e Plano 2027, sem a Rota Sul), `us-0089.consulta-do-portfolio` (filtro `or` e GP do diretório), `us-0089.acesso-ao-portfolio.logica`; ensaio c12–c14 (equipe, lista e clientes pelo papel da API); e2e `portfolio-para-todos.spec.ts`, `visao-do-membro.spec.ts` (abre o projeto pelo Portfólio) |
| 2 — sem `financeiro:ler`, nenhum valor | Sem a capacidade: sem `PortfolioKPIBar` (indicadores, metas e o olho, que mora nele), card sem o bloco de recebimento e sem o `AlertBell`, tabela sem "Valor do Contrato" e "Recebimento". A consulta não pede `project_financials` nem `project_installments` (`colunasDoPortfolio(false)`; `total_value` e `installments` ficam ausentes, não zero), as metas e os forecasts não são pedidos (`usePortfolioGoals` e `usePortfolioForecasts` com `ativo: false`, este sem ler a configuração financeira) | `us-0089.portfolio-para-todos.tela` (nenhum "R$", sem região de indicadores, olho, sino e recebimento), `us-0089.consulta-do-portfolio` (select sem financeiro; tabela sem as duas colunas); e2e: nenhum "R$" e nenhuma chamada a `project_financials`, `project_installments`, `portfolio_goals` ou `financial_settings`; ensaio c15 (o banco também não entrega o valor) |
| 3 — com `financeiro:ler`, nada muda | Gerente e Admin: mesma consulta de antes (com valor e parcelas), indicadores, metas, olho, sino e "Meus projetos \| Todos" (GP abre nos dele, admin em todos) | `us-0089.portfolio-para-todos.tela` (Gerente), `portfolio.permissions.test.tsx`, `portfolio.kanban.test.tsx`; ensaio g1 |
| 4 — um caminho só para os projetos | Rota `/projetos/portfolio` e itens de menu (lateral e superior) por `projeto:ler`; "Meus Projetos" saiu do menu e a página `MyProjects` (com o `MyProjectCard`) saiu do código; `/my-projects` → `<Navigate to="/projetos/portfolio">`, `/my-projects/:id` continua indo a `/projects/:id`. Trilha e "Voltar" do projeto (tela completa e do membro), link do e-mail salvo, ajuda (tópico do Portfólio por `projeto:ler`, sem o de Meus Projetos), tour (o passo "Onde você está alocado" aponta para Projetos › Portfólio), boas-vindas e os widgets do início apontam para o Portfólio. O que decide "alcança todos os projetos" continua em `portfolio:ler` | `us-0089.um-caminho-so` (menu, rota, redirecionamentos, ajuda e tour), `nav-config.test.ts`, `us-0086.visao-do-membro.logica` e `.tela` (trilha ao Portfólio); `check:tour`; e2e `portfolio-para-todos.spec.ts` (sem "Meus Projetos" no menu; `/my-projects` abre o Portfólio) |
| 5 — o alcance a todos não muda; metas com `financeiro:ler` | Nenhuma capacidade nova e `portfolio:ler` não foi dada ao Colaborador. Migration `20261203150000_metas_do_portfolio_so_com_financeiro`: a policy SELECT de `portfolio_goals` pede `portfolio:ler` **e** `financeiro:ler` no tenant da linha (rollback em `supabase/rollback/`) | ensaio c1–c11 (Colaborador: 0 de metas, e-mails, reuniões, ritos, ocorrências, relatórios, ações e revisões do GPO e log de projeto alheio), g1–g4 (Gerente lê), p1 (`portfolio:ler` sem `financeiro:ler`: 0 metas), p2–p3 (e continua lendo ritos e GPO de todos), k1 (catálogo) |

**Migration e o front em produção.** `20261203150000_metas_do_portfolio_so_com_financeiro` é compatível
com o front de hoje: em produção todo `portfolio:ler` tem `financeiro:ler` (Admin e Gerente nos três
tenants; nenhuma exceção individual), então ninguém que lê as metas deixa de ler; e o front trata "sem
linha" como "meta não definida". Versão maior que a `20261203140000` da US-0088, que mescla antes.

**Ensaio em produção** (`supabase/tests/us-0089-portfolio-para-todos.sql`, a migration colada dentro de
BEGIN…ROLLBACK, elenco por consulta, uma meta de 2099, um e-mail e um log de edição em Y gravados só na
transação), 03/12/2026: **23 de 23** casos passaram. Sem a migration, k1 e p1 falham (o `portfolio:ler`
sem `financeiro:ler` lia a meta).

**`capability-matrix.md`**: `projeto:ler` ganha a tela do Portfólio; `portfolio:ler` passa a ser descrita
como o alcance a todos os projetos (e as metas só com `financeiro:ler`); a linha "Ver o portfólio" da
tabela "Quem pode o quê" vira "todos / só os dele", com as provas desta história.

## Para decidir

1. **Produto interno de quem não tem `produto:ler`.** O Portfólio não lista produto interno (ADR-0049);
   "Meus Projetos" listava. Em produção (03/12/2026), 1 pessoa está na equipe de 1 produto interno sem
   `produto:ler`: ela continua abrindo o produto por `/projects/:id`, no timesheet e nas atividades, mas
   perdeu a entrada na lista. **Recomendação:** no Portfólio de quem não tem `portfolio:ler`, incluir os
   produtos internos de que a pessoa faz parte (o recorte já é só dos dela); não dar `produto:ler` ao
   Colaborador, que abriria a tela Produtos com todos os produtos da empresa.
2. **`financeiro:ler` sem `portfolio:ler`** (ninguém em produção hoje). A pessoa vê os valores e os
   indicadores dos projetos dela, mas não lê as metas (a policy pede as duas), e os indicadores dizem "Meta
   não definida". **Recomendação:** nesse caso, esconder as linhas de meta dos indicadores em vez de dizer
   que não há meta.
3. **DP e RH sem `projeto:ler`** (0 pessoas nos dois papéis hoje). "Meus Projetos" não pedia capacidade; o
   Portfólio pede `projeto:ler`, então quem tiver esses papéis não tem mais o caminho para projetos.
   **Recomendação:** manter; se alguém do DP ou do RH for alocado em projeto, ligar `projeto:ler` no papel
   (um clique, ADR-0027).
