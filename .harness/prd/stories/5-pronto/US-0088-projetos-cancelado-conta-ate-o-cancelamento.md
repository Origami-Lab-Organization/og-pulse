# US-0088 — Projeto cancelado conta nos números até o cancelamento

- **Status:** Pronto
- **Tipo:** correção
- **Prontidão:** PRONTA
- **Épico:** Portfólio de projetos
- **Prioridade:** 4
- **Aprovada por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0085, US-0035, ADR-0038

## Descrição

**Como** dono da conta,
**quero** que o projeto cancelado continue contando nos números com o que aconteceu até o
cancelamento,
**para** os custos, as horas e a receita recebida do ano não sumirem quando um cliente cancela um
projeto em andamento.

### Contexto

Regra do Victor Couto (02/12/2026), ao aprovar a US-0085: projeto só existe Cancelado. O status tem
efeito de arquivado: não aparece no portfólio ativo, mas conta para custos, horas, alocações e
receitas recebidas. Acontece quando o cliente cancela um projeto em andamento; o que ficou
registrado até o cancelamento permanece. Cancelar pede o motivo confirmado.

Hoje as Análises tiram o projeto cancelado de todos os números:

- `useRevenueAnalytics.ts:97` e `useAnalyticsData.ts:91`: `.neq('status', 'cancelled')`;
- `useAnalyticsData.ts:428` e `:433` (`useAnalyticsFilterOptions`, as opções do filtro de projeto e
  de gerente): `.not('status', 'in', '("cancelled","archived")')` (`archived` não existe no enum).

A US-0085 passou a cancelar o projeto com lançamento no lugar de excluí-lo ("Arquivar"), então o
efeito aparece mais: um projeto com parcelas recebidas cancelado some da receita do ano.

## Critérios de aceite

**Cenário 1: o realizado do cancelado conta**

- **Dado** um projeto cancelado, com horas lançadas, custos pagos e parcelas recebidas antes do
  cancelamento;
- **Quando** abro as Análises (receita, custos, margem, horas, custo por centro de custo);
- **Então** as horas, os custos realizados e as parcelas recebidas dele entram nos números do
  período em que aconteceram.

**Cenário 2: o que não aconteceu não conta**

- **Dado** o mesmo projeto;
- **Então** a receita prevista que não foi recebida (parcelas em aberto, valor do contrato a
  realizar) e o custo planejado a partir do cancelamento não entram em previsão, forecast nem
  metas.

**Cenário 3: alocações até o cancelamento**

- **Dado** pessoas alocadas no projeto cancelado (ex.: 80 h/mês, cancelado em 17/12);
- **Então** no custo do projeto contam só as horas e os custos lançados até a data do
  cancelamento: a alocação planejada não vira custo;
- **E** a equipe é desalocada a partir da data do cancelamento: no mês do cancelamento, a ocupação
  conta a alocação proporcional aos dias corridos até `projects.cancelled_at` (80 h × 17/31 ≈ 44 h);
  nos meses seguintes, nada (`project_role_allocations` e `project_member_months` guardam hora por
  mês, sem dia: a proporção é calculada na leitura);
- **E** a partir do cancelamento a pessoa fica livre para outra alocação.

**Cenário 4: fora do portfólio ativo**

- **Então** o projeto cancelado não aparece no portfólio ativo nem nas listas de lançamento de
  horas, como hoje;
- **E** nas Análises ele aparece no filtro de projeto e de gerente, porque os números dele contam
  (Cenário 1).

**Cenário 5: a data do cancelamento**

- **Dado** o GP ou o admin em "Marcar como cancelado";
- **Então** além do motivo, ele informa a data em que o cliente cancelou, já preenchida com hoje;
- **E** a data não pode ser futura nem anterior ao início do projeto (como a data de conclusão,
  US-0043);
- **E** é essa data, gravada em `projects.cancelled_at`, que corta o realizado e a alocação dos
  Cenários 1 a 3;
- **E** o botão que fecha o diálogo sem cancelar se chama "Voltar", não "Cancelar" (PR #168).

## Decisões (Victor Couto, 02/12/2026)

- Parcela não recebida e alocação depois do cancelamento não contam (Cenários 2 e 3), leitura da
  regra "o que ficou registrado até o cancelamento permanece", confirmada.
- O botão que cancela o projeto com lançamento se chama "Marcar como cancelado" (US-0085).
- Alocação no mês do cancelamento (Victor Couto, 03/12/2026): "conta apenas os custos e horas
  lançadas até a data de cancelamento e desaloca equipe a partir da data de cancelamento". A
  ocupação do mês é proporcional aos dias até o cancelamento (Cenário 3).
- A data do cancelamento é informada por quem marca, não a do clique (Cenário 5), aprovado em
  03/12/2026. Ao lado de uma ação que cancela, o botão de sair é "Voltar" (padrão de botões).
- NF emitida e não recebida de projeto cancelado (Victor Couto, 03/12/2026): continua no faturado, no
  a receber e nas atrasadas até ser recebida ou baixada — o cliente deve. Só a parcela não emitida (nem
  NF nem recebimento) sai da receita prevista e do saldo em aberto.
- Parcela recebida depois da data do cancelamento (Victor Couto, 03/12/2026): conta, no mês em que foi
  recebida.
- Projeto que ainda não começou (início depois de hoje) não pode ser marcado como cancelado (Victor
  Couto, 03/12/2026): sem lançamento, o diálogo é Excluir; com lançamento, "Marcar como cancelado"
  aparece travado, com o porquê numa dica (Tooltip); o banco recusa com PU001.

## Contexto técnico

- Inventário antes de mudar: todos os filtros por `status` de projeto nas Análises (hooks acima),
  nas funções SQL de relatório (P&L, custo por centro, horas por pessoa) e no MCP (`apps/`).
  Comando de partida: `git grep -nE "cancelled|STATUS_EM_ANDAMENTO|status\.(in|eq)\." -- src supabase/migrations apps`
  (`clientService.comProjetoRecente` filtra pelos status em andamento, sem a palavra `cancelled`).
- Data do cancelamento: `projects.cancelled_at`, informada por quem marca (Cenário 5). Hoje
  `projectService.archive` grava `new Date()` e o diálogo só pede motivo e observação.
- **Provas:** testes das regras por período (realizado antes do cancelamento entra; previsto não);
  ensaio em produção comparando os totais das Análises antes e depois para um projeto cancelado.

## Implementação

Inventário (comando de partida + catálogo de produção de 03/12/2026): as Análises tiravam o cancelado
só em `useRevenueAnalytics` e `useAnalyticsData` (e nos filtros); `useFinancialEvolution`,
`useProjectFinancials` e o custo por centro já o contavam **inteiro, com o previsto**; as RPCs de
ocupação e horas (`get_allocation_employee_month_summary_unguarded`, `get_allocation_employee_detail`,
`get_allocation_type_kpis`, `project_hours_by_person_unguarded`) não filtravam status: a alocação do
cancelado ocupava a pessoa em todos os meses; o MCP (`list_project_team`) somava o planejado inteiro.
E o "Marcar como cancelado" **falhava em produção**: o gatilho `validate_project_completion` exige data
de conclusão quando `portfolio_stage = 'completed'` ("Informe a data real de conclusão", 23514) e ainda
trocaria o status para `completed`.

A regra mora em `src/lib/projetoCancelado.ts` (front), em `fracao_do_mes_ate_o_cancelamento` e
`lancamento_conta_no_cancelado` (banco) e em `apps/mcp-drive/src/cancelado.ts` (MCP). A data do
cancelamento é o dia de `cancelled_at` em São Paulo; a tela grava meio-dia UTC do dia escolhido.

| Cenário | Como foi feito | Prova |
|---|---|---|
| 1. O realizado conta | Horas até `cancelled_at`; custo realizado com dia (comissão paga) até o dia, com só mês (fornecedor, material, outras categorias) até o mês do cancelamento; parcela recebida conta sempre, no mês em que foi recebida (mesmo depois do cancelamento). Receita, evolução, finanças por projeto, custo por centro, ocupação, horas por pessoa e KPI de alocação. | `projeto-cancelado.regras.test.ts` (cenário 1); `projeto-cancelado.analises.test.tsx` ("horas até o cancelamento, parcela recebida…"); ensaio 25, 26, 28, 30–32, 34 |
| 2. O que não aconteceu não conta | Parcela do cancelado só conta emitida (status de NF emitida, enviada ou recebida; a data da NF é a prevista e não prova emissão): a não emitida sai da receita prevista e do saldo em aberto; a NF emitida e não recebida segue no faturado, no a receber e nas atrasadas. Custo planejado (fornecedor, material, comissão, categorias) na fração do mês: 0 depois do cancelamento. | `projeto-cancelado.regras.test.ts` (cenário 2); `projeto-cancelado.analises.test.tsx` ("do cancelado contam a recebida e a NF emitida…", "horas até o cancelamento…") |
| 3. Alocação até o cancelamento | Planejado × fração do mês (1 antes, dias/dias do mês no mês, 0 depois) nas quatro RPCs, na evolução e no MCP; ao cancelar, o planejado dos meses abertos depois do mês do cancelamento é zerado (`zerar_planejado_ao_concluir_projeto` usa a data do cancelamento). A disponibilidade ao alocar (`useEmployeeMonthlyLoad`) lê as RPCs: a pessoa fica livre. | `projeto-cancelado.regras.test.ts` (cenário 3, 80 h × 17/31); `projeto-cancelado.mcp.test.ts`; ensaio 1–6, 20–24, 27, 29 |
| 4. Fora do portfólio ativo | Portfólio e listas de horas já tiravam (`status`/`portfolio_stage = 'completed'`, que o cancelamento grava). Nas Análises, o filtro de projeto e de gerente passa a trazer o cancelado. | `projeto-cancelado.analises.test.tsx` ("o cancelado aparece no filtro…"); ensaio 19 (fica `cancelled / completed`), 33 (GP não lança hora: PU001) |
| 5. A data do cancelamento | "Marcar como cancelado" (componente `MarcarComoCancelado`) pede a data, já com hoje, `min` = início, `max` = hoje, com o erro na tela; vai para `projectService.archive` → `cancelled_at`. No banco, o gatilho `validar_data_do_cancelamento` recusa futura ou antes do início com PU001; o gatilho de conclusão não dispara para o cancelado. Botão de sair: "Voltar". Projeto que ainda não começou: sem lançamento, Excluir; com lançamento, o verbo travado com o porquê numa dica (`motivoDesativado` do `ConfirmarAcao`), sem campos; o banco recusa com PU001 ("O projeto ainda não começou e não pode ser marcado como cancelado."). | `project-remove-dialog.test.tsx` ("a data do cancelamento vem com hoje…", "data futura ou antes do início…", "projeto que ainda não começou…" e "…sem lançamento cai em Excluir"); `projeto-cancelado.servico.test.ts`; `projeto-cancelado.regras.test.ts` (cenário 5); ensaio 13–18 |

**Migration:** `20261203140000_projeto_cancelado_conta_ate_o_cancelamento.sql` (rollback em
`supabase/rollback/`). Só expande: as RPCs mantêm assinatura e colunas; o front em produção grava
`cancelled_at = agora`, passa pela guarda nova e volta a conseguir cancelar (ensaio 17). O gatilho de
conclusão ganhou só um `WHEN` (a função não mudou), então a versão da função da US-0043 (#166) continua
valendo quando entrar.

**Ensaio em produção** (`supabase/tests/us-0088-cancelado.sql`, BEGIN…ROLLBACK, migration colada,
impersonando GP e admin): **35 de 35** (03/12/2026, depois das decisões do dia). Ida e volta migration → rollback conferida na mesma transação.

**Correção de produção (achada na revisão do bot, 03/12/2026):** os filtros de gerente e de projeto
das Análises estão vazios em produção. O `.not('status','in','("cancelled","archived")')` de
`useAnalyticsFilterOptions` dá 22P02 (`archived` não existe no enum `project_status`) e o
`.data || []` engolia o erro. Além disso, o embed `manager:employees(id, nome)` ficou ambíguo
(PGRST201) desde que `projects` ganhou a FK `onedrive_linked_by` — conferido em produção: há
`projects_manager_id_fkey` e `projects_onedrive_linked_by_fkey`; o tipo gerado já acusava o erro.
O mesmo embed estava na receita (`useRevenueAnalytics`) e nas finanças por projeto
(`useProjectFinancials`). Correção: o filtro de status sai (o cancelado entra, Cenário 4), as duas
consultas lançam o erro, o embed usa `employees!projects_manager_id_fkey` nas três e a tela mostra
"Não foi possível carregar os filtros. Tente de novo em instantes." no lugar da lista vazia
(`mensagemParaUsuario`). Prova: `projeto-cancelado.analises.test.tsx` — o PostgREST falso recusa
`archived` (22P02) e o embed sem dica (PGRST201) como a produção, e "consulta de projetos que falha
vira erro na tela"; os dois testes de filtro falham com o hook do main. `analytics-erro-dos-filtros.test.tsx`
(o alerta aparece; sem erro, não).

**Fora desta história (cada um vira história própria, sem código aqui):**
- Os avisos de parcela (`avisar_parcelas_da_conta`) seguem avisando parcela não emitida de projeto
  cancelado.
- O filtro de cliente das Análises (`comProjetoRecente`, US-0048) não traz cliente cujo projeto recente
  foi cancelado.
