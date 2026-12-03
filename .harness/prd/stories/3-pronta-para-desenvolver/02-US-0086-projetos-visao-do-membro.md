# US-0086 — Visão do membro: o projeto sem dado financeiro

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Portfólio de projetos
- **Prioridade:** 3
- **Aprovada por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0085, US-0087, US-0043; protótipo `prototipos/portfolio-de-projetos.html`,
  tela "Visão do membro"; PUL-164 (revista aqui)

## Descrição

**Como** pessoa alocada num projeto, sem ser o GP nem admin,
**quero** ver o projeto, os próximos marcos, as minhas horas e a equipe,
**para** saber onde o projeto está e o que é meu, sem acesso a dado financeiro.

### Contexto (comparativo de 02/12/2026)

- O membro tem duas telas diferentes do mesmo projeto: `/my-projects/:id` (só Atividades, E-mails
  e Reuniões; esconde Visão Geral, OKRs, Cronograma, Equipe e Stakeholders) e `/projects/:id`
  (Atividades, Arquivos, E-mails e Reuniões).
- O card de "Meus Projetos" mostra as horas planejadas e lançadas da equipe inteira
  (`useMyProjects.ts:99-116`, `MyProjectCard.tsx:293-360`), e as RPCs `get_member_planned_hours` e
  `get_member_actual_hours` devolvem as horas de cada colega.
- O membro lê o próprio custo/hora pela API (`project_member_months`, `project_timesheets`,
  `project_role_allocations`), por decisão da PUL-164 (agosto). **Decisão de 02/12/2026: nem o
  próprio** (protótipo).
- Provável: `project_members.hourly_rate` legível pela empresa inteira (confirmar no banco se está
  preenchida e se é custo).
- O caminho no topo do projeto aponta para "Portfólio", que o membro não abre.

## Critérios de aceite

**Cenário 1: uma tela só**

- **Dado** um membro alocado no projeto;
- **Quando** abre o projeto, por "Meus Projetos" ou pelo endereço `/projects/:id`;
- **Então** vê a mesma tela, com as abas Visão Geral, Objetivos, Roadmap, Equipe, Stakeholders,
  Atividades, Arquivos, E-mails (para quem tem `email-projeto:ler`) e Reuniões, todas só de leitura
  (menos o que já é dele: as próprias horas e atividades);
- **E** o caminho no topo leva a "Meus Projetos".

**Cenário 2: a Visão Geral do membro**

- **Então** mostra "O projeto" (descrição, fase e data de fim), "Próximos marcos" (a lista),
  "Minhas horas no projeto" (planejado × lançado do mês, só dele) e a equipe com o papel de cada
  um.

**Cenário 3: sem horas dos colegas**

- **Então** a equipe aparece sem horas nem custo dos outros;
- **E** o card de "Meus Projetos" mostra só as horas da própria pessoa (a página sai com a US-0089,
  que leva a pessoa ao Portfólio; a regra que fica é a das RPCs, abaixo);
- **E** pela API o membro não lê as horas por membro dos colegas (as RPCs devolvem só as dele, a
  menos que ele gerencie o projeto ou leia o financeiro).

**Cenário 4: nenhum custo/hora, nem o próprio**

- **Então** o membro não vê, na tela nem pela API, o custo/hora de ninguém, inclusive o próprio,
  nem valor do contrato, parcelas, recebimentos, comissão, custo da equipe, custos, margem,
  forecast, P&L ou orçamento;
- **E** o GP do projeto e quem lê o financeiro continuam vendo como hoje.

**Cenário 5: projeto em planejamento**

- **Dado** um projeto em Planejamento;
- **Então** o membro vê a mesma tela, com o aviso de que o projeto está sendo planejado (o bloqueio
  de hoje na lista sai, para as duas entradas darem no mesmo).

## Contexto técnico

- Esconder o próprio custo/hora exige separar, na RLS, as colunas de custo das linhas do próprio
  membro (`cost_per_hour` em `project_member_months` e `project_timesheets`; custo em
  `project_role_allocations`): caminho padrão é a view sem as colunas de custo para o membro. Mover
  o custo para tabela própria foi REJEITADO no ADR-0025 (triggers BEFORE e
  `recalculate_employee_cost_snapshots`: "cirurgia em matemática de custo"); só entra se o ADR novo
  responder por que aquela rejeição não vale mais. Registrar ADR (revisa a PUL-164/ADR-0025).
- `projectService.getById` embute `employees` com `total_monthly_cost_estimated` e lê
  `project_members.*` (com `hourly_rate`): a visão do membro não pode pedir esses campos.
- RPCs de horas por membro (`get_member_planned_hours`, `get_member_actual_hours`): restringir ao
  próprio para quem não gerencia nem lê o financeiro. O card de "Meus Projetos" hoje soma o
  realizado por `get_project_actual_hours` (total do projeto, `useMyProjects.ts:116`): precisa de
  uma fonte por pessoa no lugar dela.
- O lançamento de horas do próprio membro lê `project_timesheets` com `select('*')`
  (`useTimesheetData.ts:218`, usado por `WeeklyTimesheetGrid` e `EmployeeTimesheetPage`): é por onde
  o `cost_per_hour` próprio sai hoje e é o que quebra se a tabela deixar de entregar a coluna. Entra
  no inventário e nas provas (o membro continua vendo e lançando as próprias horas).
- **Provas:** ensaio em produção impersonando um membro (não lê custo/hora nem horas de colegas);
  testes de tela da visão do membro; e2e do caminho por "Meus Projetos" e por `/projects/:id`;
  `capability-matrix.md` atualizada (`horas-projeto:ler` do Colab. passa de `alocado` para
  `proprio`; linha nova para o custo da hora nas tabelas de projeto — `project_member_months`,
  `project_timesheets`, `project_role_allocations` — com Colab. "—", revisando a PUL-164).
