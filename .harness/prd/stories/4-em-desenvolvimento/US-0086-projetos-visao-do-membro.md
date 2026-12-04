# US-0086 — Visão do membro: o projeto sem dado financeiro

- **Status:** Em desenvolvimento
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
  Atividades, Arquivos e Reuniões, todas só de leitura (menos o que já é dele: as próprias horas e
  atividades);
- **E** o caminho no topo leva a "Meus Projetos".

**Cenário 2: a Visão Geral do membro**

- **Então** mostra "O projeto" (descrição, fase e data de fim), "Próximos marcos" (a lista),
  "Minhas horas no projeto" (planejado × lançado do mês, só dele) e a equipe com o papel de cada
  um.

**Cenário 3: sem horas dos colegas**

- **Então** a equipe aparece sem horas nem custo dos outros;
- **E** o card de "Meus Projetos" mostra só as horas da própria pessoa;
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

## Decisões (Victor Couto, 03/12/2026)

- O membro continua enviando arquivos na aba Arquivos do projeto, como hoje; o resto da tela é só
  de leitura.

## Contexto técnico

- Esconder o próprio custo/hora exige separar, na RLS, as colunas de custo das linhas do próprio
  membro (`cost_per_hour` em `project_member_months` e `project_timesheets`; custo em
  `project_role_allocations`): view sem as colunas de custo para o membro, ou mover o custo para
  tabela própria. Decidir no desenvolvimento e registrar ADR (revisa a PUL-164).
- `projectService.getById` embute `employees` com `total_monthly_cost_estimated` e lê
  `project_members.*` (com `hourly_rate`): a visão do membro não pode pedir esses campos.
- RPCs de horas por membro: restringir ao próprio para quem não gerencia nem lê o financeiro.
- **Provas:** ensaio em produção impersonando um membro (não lê custo/hora nem horas de colegas);
  testes de tela da visão do membro; e2e do caminho por "Meus Projetos" e por `/projects/:id`.

## Implementação

Branch `feat/us-0086-visao-do-membro` (do main). ADR-0059 (custo/hora por coluna; revê a PUL-164).

| Parte | O que entrou | Onde |
|---|---|---|
| Cenário 1 — uma tela só | `/projects/:id` abre a **tela do membro** para quem não tem `projeto:editar` nem `pessoa:editar-papel`; `/my-projects/:id` redireciona (com `?tab=`); Meus Projetos e os dois widgets do painel abrem `/projects/:id`. Abas: Visão Geral, Objetivos, Roadmap, Equipe, Stakeholders, Atividades, Arquivos, E-mails (`email-projeto:ler`) e Reuniões (`transcricao:ler`). Só leitura, menos atividades (as dele), arquivos (sobe arquivo, como hoje), e-mails e reuniões (regras de hoje). Trilha: Produtos (produto interno com `produto:ler`) › Portfólio (`portfolio:ler`) › senão Meus Projetos | `src/components/projects/membro/`, `src/pages/ProjectDetail.tsx`, `src/lib/visaoDoMembro.ts`, `src/App.tsx` |
| Cenário 2 — Visão Geral | "O projeto" (descrição, fase, fim), "Próximos marcos" (em aberto, de hoje em diante, 3), "Minhas horas no projeto" (planejado × lançado do mês, dele), equipe com o papel (GP, papel no projeto ou cargo; "você") | `VisaoGeralDoMembro.tsx`, RPCs `minhas_horas_nos_projetos` e `equipe_do_projeto` |
| Cenário 3 — sem horas dos colegas | Card de Meus Projetos com as horas da pessoa ("Minhas horas", planejado das alocações dela × lançado dela). `can_read_project_hours` = `financeiro:ler` ou `can_manage_project`; `get_member_planned_hours`, `get_member_actual_hours`, `get_project_actual_hours` e `project_hours_by_person` dão ao membro só as dele | `20261203120000_horas_so_da_propria_pessoa` |
| Cenário 4 — nenhum custo/hora | Projeção do membro no `getById` (sem `hourly_rate`, sem `total_monthly_cost_estimated`, sem parcelas/fornecedores/materiais/valor). Views `*_com_custo` para quem lê o financeiro (`20261203121000`) e o SELECT da coluna de custo revogado de `authenticated` nas 4 tabelas (contração `20261204110000`, escrita como `20261203122000`). Front: 12 leituras de custo pelas views, 14 `select('*')`/`.select()` com colunas | ADR-0059, `src/services/custoDaHoraService.ts` |
| Cenário 5 — planejamento | Mesma tela com o aviso "Este projeto está sendo planejado."; sai o bloqueio (toast) da lista e a borda tracejada do card. Lançar horas no card continua esperando o projeto começar | `ProjetoVistoPeloMembro.tsx`, `MyProjects.tsx`, `MyProjectCard.tsx` |

**Migrations e o front em produção**

- `20261203120000_horas_so_da_propria_pessoa` — compatível (mesmas assinaturas; o card antigo passa a mostrar as horas da pessoa).
- `20261203121000_custo_hora_por_views` — compatível (só acrescenta; `simulate_allocation_margin_impact` lê a view, mesmo resultado para o GP).
- `20261204110000_custo_hora_fora_do_alcance_do_membro` (escrita como `20261203122000`) — **não compatível** com o front anterior: vai num deploy **posterior** ao front desta história (timesheet do colaborador, abas de custo e análises do front antigo dariam 42501). O front desta história está no ar desde o PR #167.

**Provas**

- Vitest: `us-0086.visao-do-membro.logica`, `.servico`, `.tela`, `us-0086.meus-projetos`, `us-0086.sem-custo-nas-tabelas` (varredura) e `project-detail.pm-permissions` ajustado.
- E2E (Supabase falso): `e2e/visao-do-membro.spec.ts` — por Meus Projetos, por `/projects/:id`, pelo link antigo e projeto em Planejamento; confere que nenhuma chamada pede custo nem horas da equipe.
- Ensaio em produção (BEGIN … ROLLBACK, membro, GP e financeiro): `supabase/tests/us-0086-membro.sql`, rodado em 02/12/2026 com as três migrations: os 32 casos passaram (o membro recebe 42501 no custo/hora, inclusive o próprio, e as RPCs só devolvem as horas dele; GP e financeiro leem o custo pelas views).

**Contração** (04/12/2026, branch `feat/contracao-us-0086-0087`, junto da contração da US-0087)

- **Número novo.** A `20261203122000` nunca foi aplicada e entra como
  `20261204110000_custo_hora_fora_do_alcance_do_membro` (rollback
  `supabase/rollback/20261204110000_custo_hora_fora_do_alcance_do_membro_rollback.sql`), depois da última
  de produção (`20261204100000`): o `db push` recusa versão anterior à última aplicada. Mesmo conteúdo.
- **O que revoga.** De `anon` e `authenticated`, o SELECT da tabela inteira em `project_timesheets`,
  `project_member_months`, `project_role_allocations` e `project_members`; `authenticated` recebe de volta
  o SELECT por coluna de todas menos `cost_per_hour` (as três primeiras) e `hourly_rate` (a última), com a
  lista do catálogo. Policies, INSERT/UPDATE/DELETE e gatilhos (definer) não mudam.
- **Inventário refeito contra o código e o banco de 04/12** (depois das US-0088 a 0095). Front (`src/`),
  MCPs (`apps/`) e Edge Functions que leem com a sessão da pessoa (`empresas-receita`,
  `teams-meeting-register`, `transcription-enqueue`): nenhum `select('*')`, `.select()` vazio, embed com `*`
  ou coluna de custo nas quatro tabelas; as seleções por constante (`COLUNAS_DO_LANCAMENTO`,
  `COLUNAS_DO_VINCULO`) conferidas à mão. Banco de produção (`pg_get_functiondef`/`pg_get_viewdef`): das
  funções invoker que a API ou um gatilho executam, só `simulate_allocation_margin_impact` cita custo, e lê
  pela view; `get_allocation_employee_detail`, `get_allocation_type_kpis`, `deallocate_project_member` e
  `assign_employee_to_vacancy_row` (invoker) leem as quatro tabelas só por colunas sem custo;
  `_ganho_cria_papeis` (US-0093) grava `hourly_rate`, mas roda dentro de `criar_projeto_do_ganho` (definer)
  e `authenticated` não a executa; nenhuma view `security_invoker`, nenhuma policy cita as colunas, e o
  front não assina o Realtime de nenhuma delas. **Nada a corrigir.**
- **Varredura ampliada** (`us-0086.sem-custo-nas-tabelas`): também as Edge Functions da sessão, embed com
  dica de chave (`tabela!fk(...)`) e a guarda de coluna nova sem `GRANT SELECT (coluna)` nas quatro
  tabelas depois da contração.
- **Ensaio em produção** (`supabase/tests/contracao-us-0086-0087.sql`: as duas contrações e os dois
  rollbacks colados no BEGIN…ROLLBACK, pessoas por consulta, exceções só na transação), 04/12/2026:
  **112 de 112**. Desta história: catálogo k1–k8; m1–m20 e g1–g7/f1–f4 do ensaio de 02/12; e os caminhos
  de hoje como `authenticated` depois da revogação — o timesheet do colaborador por upsert, como o
  PostgREST (insere e, no mesmo dia, o `ON CONFLICT DO UPDATE`), a tela do membro, a lista do Portfólio
  sem `portfolio:ler`, a alocação dele e do GP (`get_allocation_employee_detail`,
  `get_allocation_type_kpis`), gravar alocação, desalocar e simular a margem; o papel herdado do Ganho
  (US-0093) com o custo pela view para o GP e 42501 para o Colaborador; o rollback devolve o SELECT da
  tabela. Sem as migrations, só os 19 casos que dependem delas mudam de resultado.
