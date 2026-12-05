# US-0095 — Situação única do projeto: a fase manda, e Cancelado é marca com aba própria

- **Status:** Pronto
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Projetos
- **Pipe:** Projetos
- **Épico:** Portfólio de Projetos (épico 5 de 25/11, item 5.1)
- **Prioridade:** 2
- **Aprovada por / em:** Victor Couto, 03/12/2026
- **Relacionadas:** US-0034, US-0035, US-0043, US-0085, US-0088, US-0089, US-0090, US-0094

## Descrição

**Como** GP ou admin,
**quero** que o projeto tenha uma situação só, dada pela fase, e que o cancelado tenha a sua aba
no Portfólio,
**para** todas as telas concordarem sobre o que está em andamento e o cancelado não sumir.

### Contexto

Levantamento de 03/12/2026 (código e produção):

- **Duas colunas dizem a mesma coisa e discordam.** São `projects.status` (planning, active, paused,
  completed, cancelled) e `projects.portfolio_stage` (a fase). Só "Concluir planejamento" e
  "Reabrir" gravam `active`, e o arrasto no quadro não mexe no status. Por isso, em produção:
  - 10 projetos da Origami em Entrega de Valor estão com status "Em planejamento";
  - a Bry Discovery está na fase Concluído com status "Em planejamento".
- **"Projeto ativo" tem quatro definições no código.** Alocação, kanban pessoal, carteira e filtro
  de clientes usam o status. O recálculo do custo da hora usa `active`, que quase ninguém tem.
  Minha área, timesheet, Portfólio e forecasts usam a fase. Os lembretes de horas usam outra
  combinação.
- **Pausado** existe no enum e no rótulo, mas nada grava. Nenhum projeto está pausado.
- **Cancelado:**
  - é gravado com status `cancelled` **e** fase Concluído, e perde a fase em que estava;
  - some do Portfólio, inclusive do que já foi recebido dele;
  - só o admin cancela, pelo menu "Excluir";
  - `cancelled_by` guarda o id de login, não a pessoa;
  - o valor que deixou de ser recebido não é calculado em lugar nenhum.
- O status cru aparece em telas que contradizem a fase: a página do cliente, a carteira de clientes
  e os dois MCPs.

### Escopo

- **Inclui:**
  - a fase como situação única;
  - Cancelado como marca, com a fase guardada;
  - uma regra só de "projeto em andamento";
  - a ação de cancelar para o GP e o admin, e a de desfazer para o admin;
  - a aba Cancelados;
  - o recebido do cancelado no "Recebido no ano";
  - o fim do Pausado;
  - o de-para dos dados;
  - o status exibido nas outras telas e no MCP.
- **Não inclui:**
  - a remoção física da coluna `status` e do enum, que vai numa contração, num deploy seguinte
    (ADR-0026);
  - o Portfólio de Fomento e o de Governo.

## Critérios de aceite

**Cenário 1: a fase é a situação**

- **Dado** um projeto;
- **Quando** qualquer tela, relatório, aviso ou o MCP diz em que situação ele está;
- **Então** a resposta vem da fase: Planejamento, Entrega de Valor, Encerramento (pela data de fim,
  como no quadro) ou Concluído, mais a marca Cancelado quando houver;
- **E** nenhuma tela mostra mais o status antigo ("Em planejamento" num projeto em execução).

**Cenário 2: uma regra só de projeto em andamento**

- **Dado** um projeto que não está Concluído nem Cancelado;
- **Quando** a alocação, o kanban pessoal, a carteira e o filtro de clientes, a Minha área, o
  timesheet, o recálculo do custo da hora ou o MCP perguntam se ele está em andamento;
- **Então** todos respondem pela mesma regra, numa função só no front e numa função só no banco;
- **E** os lembretes de horas continuam fora do Planejamento, como hoje.

**Cenário 3: o GP ou o admin cancela**

- **Dado** um projeto em andamento que já começou;
- **Quando** o GP do projeto ou o admin o cancela, com a data, o motivo e a observação (o diálogo
  da US-0088);
- **Então** o projeto leva a marca Cancelado e guarda a fase em que estava;
- **E** sai do quadro do Portfólio e entra na aba Cancelados;
- **E** fica registrado quem cancelou (a pessoa) e quando;
- **E** o que já vale da US-0088 continua: conta até a data do cancelamento e desaloca a equipe
  dali em diante.

**Cenário 4: a aba Cancelados**

- **Dado** o Portfólio com um ano escolhido;
- **Quando** a pessoa abre a aba Cancelados;
- **Então** ela vê os cancelados naquele ano, com projeto, cliente, linha, serviço, data, quem
  cancelou, motivo e o valor que deixou de ser recebido (as parcelas não emitidas, pela regra da
  US-0088);
- **E** o total que deixou de ser recebido aparece no rodapé;
- **E** sem `financeiro:ler` a aba mostra tudo menos os valores (US-0089).

**Cenário 5: os números do Portfólio**

- **Dado** um projeto cancelado no ano;
- **Quando** o Portfólio calcula os indicadores;
- **Então** o que foi recebido dele até o cancelamento entra no "Recebido no ano", como nas
  Análises;
- **E** ele fica fora de "Em andamento", da carteira ativa, da margem, do forecast e de qualquer
  indicador de entrega.

**Cenário 6: o admin desfaz o cancelamento**

- **Dado** um projeto cancelado;
- **Quando** o admin desfaz o cancelamento;
- **Então** o projeto volta à fase em que estava, sem a marca, e volta ao quadro;
- **E** fica registrado quem desfez e quando;
- **E** o GP não vê a ação.

**Cenário 7: não existe projeto pausado**

- **Dado** qualquer tela, filtro ou o MCP;
- **Quando** lista situações de projeto;
- **Então** "Pausado" não aparece nem é aceito.

**Cenário 8: os dados que já existem**

- **Dado** os projetos em produção;
- **Quando** a história entra no ar:
  - o projeto cancelado continua cancelado; a fase de origem dele, que não foi guardada, passa a
    ser a última fase conhecida (Entrega de Valor quando não houver outra);
  - o `cancelled_by` passa a apontar para a pessoa;
  - o status de todos os outros passa a seguir a fase. A Bry Discovery fica Concluída, e os 10 em
    execução deixam de aparecer como "Em planejamento".

## Decisões (Victor Couto)

1. (25/11/2026) Status e fase viram uma marcação só. Pausado e Cancelado não são colunas; são
   marcas dentro da coluna, aplicadas pelo GP ou pelo admin.
2. (25/11/2026) Os cancelados ficam numa aba "Cancelados" no Portfólio, fora do quadro, com
   projeto, cliente, linha, serviço, data, quem cancelou, motivo e o valor que deixou de ser
   recebido. Ficam fora dos indicadores de entrega.
3. (03/12/2026) Não haverá projeto pausado.
4. (03/12/2026) Só o admin desfaz um cancelamento, e o projeto volta à fase em que estava.
5. (03/12/2026) O recebido do cancelado entra no "Recebido no ano" do Portfólio, como nas Análises.
6. (03/12/2026) A aba Cancelados mostra os cancelados do ano escolhido.
7. (04/12/2026) As quatro Edge Functions que leem a situação (`notify-timesheet-pending`,
   `timesheet-alert-managers`, `timesheet-reminder-employees`, `empresas-receita`) são publicadas
   logo depois do merge.
8. (04/12/2026) A edição do cancelado pela API entra na TD-0037, com o concluído; corrigida antes
   de lançar.
9. (04/12/2026) As horas não lançadas até a data do cancelamento viram uma história pequena à
   parte; hoje o cancelado não cobra horas não lançadas.
10. (04/12/2026) No Portfólio, as abas são "Quadro" e "Cancelados"; a faixa do cancelado mostra só
    o motivo. Desfazer não devolve as horas planejadas zeradas, como o Reabrir: o GP replaneja.

## Pontos em aberto

### Decisões pendentes

- Nenhuma.

### Hipóteses para validar

- O status continua existindo por um deploy, preenchido a partir da fase e da marca, para o front
  antigo não quebrar. A contração (apagar a coluna e o enum) vai num PR seguinte.
- Desfazer o cancelamento usa a capacidade `projeto:reabrir`, que já é do admin (US-0043).

### Provocações para produto

- Um projeto que nunca começou não pode ser cancelado (US-0088). Ele é apagado ou fica parado em
  Planejamento? Impacto possível: projetos esquecidos em Planejamento. O sino da US-0037 já avisa
  "planejamento parado há mais de 30 dias".

## Contexto técnico

- **Mapa completo** no levantamento de 03/12/2026: escrita e leitura de `status` e de
  `portfolio_stage`, as quatro definições de "ativo" e as funções do banco que recebem o status.
  Pontos principais:
  - escrita: `projectService.ts` (create, update, archive), `projectPlanningService.ts:110`,
    `usePortfolioProjects.ts:218`, `concluir_projeto` e `reabrir_projeto` (20261203112000),
    `validate_project_completion`, `validar_data_do_cancelamento` e
    `zerar_planejado_ao_concluir_projeto` (20261203140000);
  - leitura: `usePortfolioProjects.ts:92`, `projetoCancelado.ts`, `allocationService.ts:262`,
    `personalKanbanService.ts:23`, `clientService.ts`, `useTimesheetData.ts:159`,
    `unloggedHoursService.ts:182`, `carteira_de_clientes`,
    `recalculate_employee_cost_snapshots_for_active_projects`, `project_emails`,
    `fracao_do_mes_ate_o_cancelamento`, `lancamento_conta_no_cancelado`, os MCPs
    (`apps/mcp-drive/src/cancelado.ts`, `reads.ts`; `apps/mcp-prospeccao` `data.ts`/`format.ts`);
  - fase crua em `VisaoGeralDoMembro.tsx:20`, `MeusProjetosWidget.tsx:84` e no MCP, com rótulos
    antigos: passam a usar `faseDoProjeto`.
- **Restrições:**
  - expandir e contrair (ADR-0026);
  - recriar função a partir da versão em produção (`pg_get_functiondef`);
  - mesma regra na tela e no MCP (TD-0022);
  - valores só com `financeiro:ler` (US-0089);
  - CHECK em `portfolio_stage`, que hoje é texto livre;
  - nenhum texto explicativo na tela.
- **Riscos:**
  - o baseline de funções definer (`supabase/tests/us-0077-baseline.sql`) guarda o md5 do corpo e
    precisa ser atualizado;
  - testes que travam o comportamento atual: `projeto-cancelado.*`, `portfolio.kanban`,
    `encerramento.*`, `us-0089.*`, `allocation.overview`.
- **Provas esperadas:**
  - ensaio em produção, em BEGIN…ROLLBACK, de cada cenário, inclusive o de-para e o front antigo;
  - testes do quadro, da aba e das ações;
  - teste do MCP;
  - e2e de cancelar e desfazer.

## Implementação

> Preenchido ao implantar. Todo cenário aponta para a prova.

Migration `20261204100000_situacao_unica_do_projeto.sql` (expand: `status` fica, derivado da fase e
da marca pelo gatilho `a_status_segue_a_situacao` e travado pelo CHECK `projects_status_segue_a_situacao`;
a remoção da coluna e do enum é a contração) e rollback em `supabase/rollback/`. Ensaio em produção
sem gravar nada: `supabase/tests/us-0095-situacao-unica.sql`, **53/53 ok** (04/12/2026, com a US-0094
já em produção), conferido depois que `projeto_em_andamento` não ficou no banco.

A linha de base da US-0094 passa a olhar a marca: o gatilho `trg_projects_linha_de_base_ao_concluir_planejamento`
dispara com `NEW.cancelled_at IS NULL`, `fixar_linha_de_base` fixa só com o projeto em andamento pela
regra única (fora do Planejamento), e a pendência do sino (`linhaDeBasePendente`) lê a marca. Ensaio
l1 (concluir o Planejamento sem orçamento fixa), l2 (o cancelado não fixa), l3 (fixar recusa o
cancelado), l4 (o desfeito passa da regra), l5 e z2 (rollback devolve a versão da 0094);
`us-0094.linha-de-base.logica.test.ts`.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | `rotuloDaSituacao` (`src/lib/situacaoDoProjeto.ts`) em Meus Projetos, visão do membro, cliente, relação da empresa e carteira; `list_projects` do MCP diz a situação. `us-0095.situacao-unica.test.ts` (fase do quadro com Encerramento pela data, Cancelado como marca, chat = tela), `us-0086.visao-do-membro.tela.test.tsx`; ensaio d3, d4 |
| 2 | `emAndamento`/`soEmAndamento` (`src/lib/projetoEmAndamento.ts`) e `projeto_em_andamento` no banco, usados por alocação, kanban pessoal, filtro de clientes, carteira, Minha área, timesheet, férias, ritos, forecast, saúde, recálculo do custo da hora e MCP; lembretes de horas seguem fora do Planejamento e tiram a marca. `us-0095.situacao-unica.test.ts`, `projeto-cancelado.filtro-de-cliente.test.tsx`, `allocation.overview.test.tsx`; ensaio r1, r2, r3, c13, c14 |
| 3 | "Marcar como cancelado" no menu do projeto para o GP do projeto e o admin, pela definer `cancelar_projeto` (fase guardada, `cancelled_by` = pessoa). `project-detail.pm-permissions.test.tsx`, `projeto-cancelado.servico.test.ts`, `project-remove-dialog.test.tsx`; e2e `cancelar-e-desfazer.spec.ts` (escrito, não rodado); ensaio c1–c12, c15 |
| 4 | Aba Cancelados (`PortfolioCancelados`, `canceladosDoPortfolio.ts`): ano pela data do cancelamento em São Paulo, quem cancelou pelo diretório, valor das parcelas não emitidas e total só com `financeiro:ler`. `us-0095.portfolio-cancelados.test.tsx`, `us-0089.portfolio-para-todos.tela.test.tsx`; ensaio a1, a2 |
| 5 | `portfolioKpis`: carteira ativa e Em andamento pela regra; recebido do cancelado no ano; esperado do cancelado só com NF emitida; sem pendência; forecast e margem só do quadro. `us-0095.portfolio-cancelados.test.tsx` |
| 6 | "Desfazer cancelamento" só com `projeto:reabrir` (`desfazer_cancelamento_do_projeto`, quem e quando em `cancelamento_desfeito_*` e no log). `us-0095.cancelar-e-desfazer.tela.test.tsx`, `project-detail.pm-permissions.test.tsx`; e2e `cancelar-e-desfazer.spec.ts`; ensaio u1–u6 |
| 7 | Pausado sai dos tipos, rótulos, constantes e do MCP; o CHECK recusa status fora da situação. `us-0095.situacao-unica.test.ts` ("nenhuma situação é Pausado"); ensaio d5 |
| 8 | De-para na migration: Nuno.io fica cancelado em Entrega de Valor, `cancelled_by` vira a pessoa, Bry Discovery Concluída, os 10 em execução com status `active`. Ensaio d1–d6, f1–f4 (front antigo na janela do deploy), z1 (rollback) |

### Contração (ADR-0026), em dois passos

A migration roda no build da Vercel antes de o front novo subir, e o front de hoje ainda pede
`status` em `COLUNAS_DO_PROJETO` e `COLUNAS_DO_PROJETO_PARA_O_MEMBRO` (o DROP daria 42703). Além disso,
`empresas-receita` lê e `seed-demo-tenant` grava a coluna, e as duas são publicadas à parte. Por isso
a contração tem dois passos.

**Passo 1, migration `20261204120000_situacao_unica_sem_ler_o_status.sql`.** Nenhuma leitura do status:

- Front: sem `status` nas listas de colunas, nos tipos e na carteira; `MyProjectsWidget.tsx` removido.
- `ProjetoDaRelacao` passa a ter `fase` e `cancelado`, sem o fallback pelo status.
- `list_projects` do MCP filtra por `situacao` (Planejamento, Entrega de Valor, Encerramento,
  Concluído, Cancelado) no lugar de `stage`, que aceitava fases antigas e não separava o cancelado.
- O seed do demo grava a fase.
- No banco, a guarda da marca sai da ponte para o gatilho `cancelado_guarda_a_marca`: só
  `projeto:reabrir` tira a marca, e `cancelled_by` recebe a pessoa.
- O corte do cancelado passa a ler `cancelled_at`, pelas novas `fracao_do_mes_ate_o_cancelamento` e
  `lancamento_conta_no_cancelado`, nas quatro funções de alocação e horas.
- `validate_project_completion`, `exigir_financeiro_para_concluir_planejamento`,
  `avisar_parcelas_da_conta` e `_ganho_insere_projeto` deixam de olhar o status.
- `internal_products_overview` e `carteira_de_clientes` saem sem a coluna; a carteira ganha
  `assert_tenant_access`.

O rollback fica em `supabase/rollback/`. O ensaio em produção sem gravar nada,
`supabase/tests/contracao-us-0095.sql`, deu **67/67 ok** (04/12/2026). Ele cobre:

- as RPCs do front iguais antes e depois;
- o corte novo igual ao antigo em todas as alocações e lançamentos;
- cancelar, desfazer (com a recusa do gatilho novo), concluir e reabrir;
- concluir o Planejamento com linha de base;
- horas do cancelado até a data;
- parcelas e avisos, carteira, produtos internos e Ganho;
- o front de hoje;
- o passo 2 e os dois rollbacks.

Testes: `us-0095.situacao-unica.test.ts` (colunas sem status, Edge Functions, filtro do MCP),
`projects-embed-do-gerente.test.ts` (nenhuma consulta filtra pela coluna `status`).

O passo 1 foi mesclado no PR #192 e está em produção. `empresas-receita` e `seed-demo-tenant` foram
republicadas do main, e o Victor conferiu na 8080.

**Passo 2, migration `20261204130000_situacao_unica_apaga_o_status.sql`.** Ela faz o DROP de:

- coluna `status` (com o GRANT de leitura), enum `project_status` (com o Pausado) e CHECK
  `projects_status_segue_a_situacao`;
- ponte `a_status_segue_a_situacao` / `status_segue_a_situacao()`;
- auxiliares antigas `fracao_do_mes_ate_o_cancelamento(text, …)` e `lancamento_conta_no_cancelado(text, …)`.

`validar_data_do_cancelamento` passa a disparar por `cancelled_at`. A guarda da marca
(`cancelado_guarda_a_marca`, do passo 1) fica. Antes de qualquer DROP, uma trava aborta o deploy se
alguma função ainda ler o status.

O rollback fica em `supabase/rollback/`. Ele recria a coluna e a preenche pela fase e pela marca, com o
valor que o CHECK garantia, sem mexer no `updated_at`.

O ensaio em produção sem gravar nada, `supabase/tests/contracao-us-0095-passo-2.sql`, deu **51/51 ok**
(04/12/2026, sobre a produção com o passo 1):

| Prova | O que confere |
|---|---|
| t1–t3 | A trava passa. A busca larga não acha função plpgsql que leia o status. As 149 funções SQL de `public` recompilam sem a coluna (uma função de controle que a lê dá 42703). |
| s1 | Coluna, enum, CHECK, ponte e auxiliares fora; a guarda da marca fica. |
| f1–f4 | `COLUNAS_DO_PROJETO`, `COLUNAS_DO_PROJETO_PARA_O_MEMBRO` e a view das condições comerciais leem. O front de antes do passo 1 daria 42703. |
| b1–b6 | Carteira, produtos internos, horas por pessoa, detalhe, resumo e KPIs da alocação: iguais antes e depois. |
| c1–c2, w1–w2, h1–h2 | Cancelar pela RPC; carteira; horas e alocação do cancelado até a data. |
| u1–u5 | O GP não tira a marca (UPDATE direto: gatilho; RPC: PU001); o admin desfaz. |
| v1–v3 | `validar_data_do_cancelamento` recusa data futura, data antes do início e projeto que não começou. |
| e1–e4, l1–l5 | Concluir e reabrir; concluir o Planejamento com linha de base; sem `financeiro:ler` recusa; o cancelado não ganha linha de base. |
| p0–p1, i1, g1–g2, n1 | Avisos de parcela, produtos internos, Ganho e projeto novo sem a coluna. |
| z1–z4 | Rollback: o mesmo status e `updated_at` nos 46 projetos de produção; status pela regra em todos; catálogo igual ao de antes; o front antigo volta a ler; a marca continua guardada. |

Testes: `us-0095.situacao-unica.test.ts` ("contração, passo 2": a trava antes do DROP, o que sai, o
rollback sem BEGIN/COMMIT e preenchido pela fase e pela marca).

Em produção: passo 1 em 04/12/2026 (#192, 20261204120000; `empresas-receita` e `seed-demo-tenant`
republicadas) e passo 2 em 04/12/2026 (#195, 20261204130000). Conferido pelo Victor Couto na 8080 em
05/12/2026: Portfólio com a aba Cancelados, projeto como GP, relação da empresa e Alocação, sem mudança
na tela.
