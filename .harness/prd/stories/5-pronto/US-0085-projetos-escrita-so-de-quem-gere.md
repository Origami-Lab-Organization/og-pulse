# US-0085 — Custos, parcelas, horas e exclusão do projeto só por quem pode

- **Status:** Pronto (aprovada pelo Victor na 8080 em 02/12/2026)
- **Tipo:** bug de permissão
- **Prontidão:** PRONTA
- **Épico:** Permissões por capacidade (ADR-0027)
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Aprovada por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** ADR-0002 (PM edita só o que gere), ADR-0021 (guarda de tenant em definer),
  ADR-0027 (capacidade), US-0030 (lançamento no período do projeto), US-0080 (padrão de botões)

## Descrição

**Como** dono do Pulse,
**quero** que só quem gere o projeto grave o financeiro e as horas dele, e que só o admin exclua projeto,
**para** que um Gerente não mexa, pela API, no projeto de outro GP, e que projeto com histórico não
suma com tudo o que foi lançado.

### Contexto

A matriz e a tela dizem que `financeiro:editar` vale só no projeto que a pessoa gere (ADR-0002), mas
as policies de escrita das tabelas financeiras, desde a virada para capacidade (20260902230000),
conferem só a capacidade. Qualquer Gerente gravava custo, parcela, comissão, fornecedor, material,
valor do contrato e hora no projeto de outro GP, direto pela API. E o GP excluía o próprio projeto
mesmo com horas e parcelas recebidas, levando o histórico junto no CASCADE.

### Escopo

- Inclui: escrita de `project_costs`, `project_cost_months`, `project_installments`,
  `project_commissions`, `project_materials`, `project_suppliers`, `project_supplier_months`,
  `project_supplier_actuals`, `project_subscriptions`, `project_member_months` e `project_financials`
  (INSERT/UPDATE); as policies "Admins and managers" de `project_timesheets`; o DELETE de `projects`;
  o diálogo de excluir/arquivar e o item do menu do projeto; projeto arquivado fora do portfólio.
- Não inclui: o DELETE de `project_financials` (segue `lancamento:desfazer`); as policies de leitura;
  as policies "Employees can ... own timesheets".

## Critérios de aceite

**Cenário 1: financeiro só de quem gere**

- **Dado** um Gerente que não é o GP do projeto X;
- **Quando** ele tenta gravar (INSERT/UPDATE/DELETE) custo, parcela, comissão, fornecedor, material
  ou o valor do contrato do projeto X pela API;
- **Então** o banco recusa;
- **E** o GP do projeto X (com `financeiro:editar`) e o admin continuam gravando.

**Cenário 2: horas só de quem está no projeto ou o gere**

- **Dado** alguém que não está alocado no projeto X e não o gere, mesmo com `financeiro:editar`;
- **Quando** tenta lançar hora em X pela API;
- **Então** o banco recusa;
- **E** quem gere o projeto continua lançando e corrigindo as horas da equipe dele pela tela, como hoje.

**Cenário 3: só o admin exclui, e projeto com lançamento é marcado como cancelado**

- **Dado** o menu do projeto;
- **Então** só o admin vê "Excluir", e só ele consegue excluir no banco;
- **E** com lançamento (horas, custos ou parcelas recebidas) o diálogo não exclui e oferece
  "Marcar como cancelado", com motivo obrigatório;
- **E** sem lançamento, o admin exclui com a justificativa, como hoje;
- **E** o projeto cancelado sai do portfólio ativo e das listas de lançamento sem perder o histórico.

**Cenário 4: nada muda para o GP e o admin no que já faziam pela tela**

## Decisões

- **Admin de projetos = `projeto:gerir-qualquer`** (com `projeto:editar`). É a capacidade que já
  diz "alcança projeto que não gere": nasceu espelhando `pessoa:editar-papel` (só-admin), é a metade
  de `can_manage_project` que não é ser GP e é quem lança em projeto concluído (US-0030).
  `pessoa:editar-papel` responde outra pergunta (editar perfis de pessoas).
- **Lançamento** = hora > 0; custo pago (`status = 'paid'`, não excluído) ou mês de custo com
  realizado > 0; parcela faturada ou recebida. Custo e parcela só planejados não contam: o projeto
  aberto por engano a partir de um orçamento ainda pode ser excluído. A parcela faturada (NF emitida)
  conta junto com a recebida, porque a nota existe fora do Pulse.
- **A regra mora no banco** (`projeto_tem_lancamento`), e a tela pergunta a ele: o gatilho e o
  diálogo não divergem. Sem conseguir confirmar, o diálogo fica no caminho que não apaga (Marcar como cancelado).
- **"Marcar como cancelado" não é vermelho**: o histórico fica (padrão de botões: vermelho só para destrutivo).
- **Arquivar é cancelar** (Victor Couto, 02/12/2026): projeto só existe Cancelado. O botão se chama
  "Marcar como cancelado" (era "Arquivar" até a aprovação na 8080) e grava
  `status = 'cancelled'` com o motivo confirmado (obrigatório), pelo `projectService.archive` que já
  existia. O Cancelado tem efeito de arquivado: sai do portfólio ativo, mas o que ficou registrado
  até o cancelamento continua contando em custos, horas, alocações e receitas recebidas. É o caso do
  cliente que cancela um projeto em andamento. Hoje as Análises tiram o projeto cancelado de todos
  os números (`useRevenueAnalytics.ts:97`, `useAnalyticsData.ts:91`), para qualquer cancelado e não
  só para os desta história: a correção é a US-0088.
- **Parcelas e o financeiro** (Victor Couto, 02/12/2026): a pessoa do financeiro controla a conta
  corrente e registra no Pulse quando o cliente pagou, em qualquer projeto. O UPDATE de
  `project_installments` aceita `financeiro:editar` com `can_manage_project` **ou**
  `conciliacao:receber` (a capacidade de quem confere o contas a receber, que o Gerente não tem desde
  20261001140000). Criar e apagar parcela seguem só de quem gere. Ensaio: o Gerente de outro projeto
  é recusado; com `conciliacao:receber` registra a parcela, mas não cria parcela nem grava custo.
- **Horas:** a policy "Admins and managers" de UPDATE aceita também a própria linha de quem está
  alocado. O envio da semana trava as próprias horas (`is_locked = true`) e a policy da própria
  pessoa recusa linha nova travada; o Gerente alocado no projeto de outro GP trava a própria semana
  por esta policy hoje. Sem o termo, o envio dele quebraria (cenário 4).

## Contexto técnico

- **Caminho da tela para o GP corrigir hora da equipe:** grava direto em `project_timesheets`
  (`useAdminEditTimesheet`, `useAdminBatchEditTimesheets`, `useAllocationActualEdits`) e passa pelas
  policies "Admins and managers"; o log em `timesheet_edit_logs` já exigia `can_manage_project`.
- **CASCADE do DELETE de `projects`:** horas (e `timesheet_edit_logs`), submissões de semana, custos
  (e meses), parcelas (e comissões, matches do Conta Azul), comissões, fornecedores, materiais,
  assinaturas, valor do contrato, equipe (`project_members`, meses, `project_role_allocations`,
  `project_roles`, `project_team_rows`), marcos, OKRs, stakeholders, cards e sprints de atividade,
  arquivos e pastas, e-mails, transcrições e reuniões vinculadas, ritos, aprovações de
  planejamento, aditivos e o log de edição. Reembolso referencia projeto sem ação (bloqueia) e a
  aprovação de férias fica com o projeto nulo.
- **Projeto arquivado:** `status = cancelled`, `portfolio_stage = completed`. As listas de
  lançamento já filtravam `portfolio_stage <> completed` e o banco já recusa lançamento em projeto
  concluído (US-0030); o portfólio passou a filtrar `status <> cancelled`.

## Implementação

**Banco:** `supabase/migrations/20261203100000_escrita_do_projeto_so_de_quem_gere.sql`
(rollback em `supabase/rollback/20261203100000_escrita_do_projeto_so_de_quem_gere_rollback.sql`).

**Front:** `ProjectRemoveDialog` ("Marcar como cancelado" com motivo quando há lançamento), `ProjectDetail` ("Excluir"
só com `projeto:editar` + `projeto:gerir-qualquer`), `useChecagemDeRemocao`,
`projectService.temLancamento`, erros de excluir/arquivar por `mensagemParaUsuario`,
`usePortfolioProjects` sem os arquivados.

**Testes:**

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | `supabase/tests/us-0085-escrita-do-projeto.sql` (N recusado em INSERT de custo e no UPDATE do valor do contrato; GP e admin aceitos) — rodado em produção em 02/12/2026 (BEGIN…ROLLBACK): 17 de 17 |
| 2 | `supabase/tests/us-0085-escrita-do-projeto.sql` (N recusado ao lançar hora em X; GP e admin aceitos) — rodado em produção em 02/12/2026 (BEGIN…ROLLBACK): 17 de 17 |
| 3 | `src/test/project-remove-dialog.test.tsx` (com lançamento: Marcar como cancelado com motivo, sem vermelho; sem lançamento: Excluir vermelho; justificativa com atividade; sem confirmar, Marcar como cancelado); `src/test/project-detail.pm-permissions.test.tsx` (GP não vê Excluir; admin de projetos vê; `pessoa:editar-papel` sozinho não); `us-0085-escrita-do-projeto.sql` (DELETE recusado para N e GP; admin recusado com PU001 em projeto com lançamento e aceito sem) |
| 4 | `project-detail.pm-permissions.test.tsx` (GP segue com Editar); suíte inteira do vitest verde; ensaio (GP e admin aceitos) |

- **Commits / PR:** branch `fix/us-0085-escrita-so-de-quem-gere`; PR aberto em 02/12/2026, a mesclar depois do orçamento (#151), pela ordem das migrations.
- **Implantada em:** —
