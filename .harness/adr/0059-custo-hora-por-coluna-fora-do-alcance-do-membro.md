# ADR 0059: Custo/hora fora do alcance do membro, por privilégio de coluna e views para quem lê o financeiro

- Status: proposto
- Data: 2026-12-02
- Decisores: Victor Couto (produto, decisão de 02/12/2026 na US-0086); revisão técnica pendente
- Revê: ADR-0025 (PUL-164, `20260817250000_project_hours_without_cost`) no ponto "o funcionário lê
  o próprio `cost_per_hour`"
- Relacionados: ADR-0020 (projeção fixa em vez de policy de linha), ADR-0022 (financeiro de projeto
  com o predicado da escrita), ADR-0027 (capacidade e RLS; expandir/contrair), ADR-0046 (RLS sem
  custo por linha)

## Contexto

Na PUL-164 (ADR-0025) o custo/hora deixou de ser legível por colega, mas a própria linha continuou
legível pela pessoa: "ver o próprio `cost_per_hour` não é vazamento". Em 02/12/2026 o Victor decidiu
o contrário para a visão do membro (US-0086, cenário 4): **o membro não vê custo/hora de ninguém,
nem o próprio, na tela nem pela API**; o GP e quem lê o financeiro continuam vendo como hoje.

Onde o custo/hora mora, e quem lê a linha hoje:

| Coluna | Linha legível por | Quem precisa do custo |
|---|---|---|
| `project_timesheets.cost_per_hour` | `financeiro:ler` + a própria pessoa | custos do projeto, forecast, P&L, análises, custo por centro |
| `project_member_months.cost_per_hour` | `financeiro:ler` + a própria pessoa | custos do projeto e forecast (modelo legado) |
| `project_role_allocations.cost_per_hour` | `alocacao:ler` + a própria pessoa | aba Equipe do GP, evolução financeira, simulação de margem |
| `project_members.hourly_rate` | a empresa inteira | custo de fallback de papel sem pessoa (custos do projeto, relatório) |

`hourly_rate` é custo: vem do `hourly_rate` do papel do orçamento (tabela de custo da hora por cargo,
`role_rates`) no fechamento da venda, e `projectCostSummary` o usa como custo/hora quando o papel não
tem pessoa.

A RLS é por linha. O membro **precisa** ler e gravar as próprias linhas de `project_timesheets`: o
timesheet grava por `upsert` (`ON CONFLICT DO UPDATE`), e o Postgres confere a policy de SELECT na
linha existente nesse caminho, e também em `UPDATE`/`DELETE` com `WHERE`. Tirar a linha do alcance
dele quebra o timesheet.

### Alternativas

**(a) View sem as colunas de custo para o membro, e a linha própria sai da policy.** Resolve
`project_member_months` e `project_role_allocations` (o membro não grava nelas), mas não
`project_timesheets`: sem a policy de SELECT na linha própria, o `upsert` do timesheet do próprio
membro passa a falhar. Exigiria levar toda escrita de hora do membro para RPC — reescrever o
timesheet (semanal, mensal, envio, MCP `log_project_hours`) numa história de visão de projeto.
**Recusada** pelo tamanho e pelo risco na escrita de hora.

**(b) Mover o custo para tabela própria** (ex.: `project_timesheet_costs`). Estruturalmente a mais
limpa, mas o custo é gravado por gatilhos `BEFORE` nas três tabelas e recalculado em lote
(`recalculate_employee_cost_snapshots`, `recalcular_custo_por_hora_desde`). Mexer nisso é mexer na
matemática de custo — exatamente o que a PUL-164 evitou, porque erro ali é silencioso e contamina a
margem. Também exige expandir/contrair (o front de hoje lê a coluna). **Recusada** pelo risco
financeiro.

**(c) Privilégio por coluna, e o custo servido por views a quem lê o financeiro.** O ADR-0020 recusou
privilégio por coluna em `employees` porque todo usuário é `authenticated` e quebraria `select('*')`
das telas de admin. Aqui os dois problemas têm resposta: quem precisa do custo é um conjunto pequeno e
enumerável de leituras (12 pontos no front), que passam a ler de views com o predicado de hoje; e os
`select('*')`/`.select()` nessas quatro tabelas (14 pontos) passam a listar colunas, com uma varredura
de teste que impede a volta. **Escolhida.**

## Decisão

1. **Views `*_com_custo`** (`20261203121000`), uma por tabela, com a tabela inteira (custo incluído),
   dono da migration como dono (lê a coluna que `authenticated` não lê) e o filtro no `WHERE` com o
   predicado da policy de hoje **menos o ramo "a própria linha"**:
   - `project_timesheets_com_custo`, `project_member_months_com_custo` → `financeiro:ler` no tenant do projeto;
   - `project_role_allocations_com_custo` → `alocacao:ler` no tenant (o predicado de leitura de hoje);
   - `project_members_com_custo` → `financeiro:ler` ou `can_manage_project`.

   Predicado avaliado por projeto/tenant em subconsulta de conjunto (ADR-0046), `security_barrier`.
   `simulate_allocation_margin_impact` (INVOKER) passa a ler a view.
2. **Contração** (`20261203122000`): `REVOKE SELECT` da tabela inteira de `anon`/`authenticated` e
   `GRANT SELECT` por coluna para `authenticated`, de todas menos a de custo. A lista vem do catálogo
   (`information_schema.columns`), não do repositório. As policies não mudam. INSERT/UPDATE/DELETE
   não mudam (os gatilhos que gravam o custo são definer).
3. **Front**: quem lê custo lê da view (`leituraComCusto(FonteComCusto.X)`); as demais leituras e as
   voltas de gravação listam colunas sem custo. `getById` lê `project_members` sem `hourly_rate` e
   junta o `hourly_rate` da view pelo id (quem não pode ler fica com o vínculo e sem o custo). A visão
   do membro usa a projeção própria (`ProjecaoDoProjeto.DO_MEMBRO`), que não pede nada disso.
4. **Ordem de deploy — expandir e contrair em deploys separados.** `20261203120000` (horas) e
   `20261203121000` (views) são compatíveis com o front de antes; `20261203122000` **não**: com ela,
   o front antigo dá 42501 no timesheet do colaborador (`.select()` depois do upsert), nas abas de
   custo e nas análises financeiras. Ela só entra depois que o front que lê as views estiver no ar.

## Consequências

- Benefícios:
  - O membro não lê custo/hora de ninguém, nem o próprio, por nenhum caminho da API; continua lendo e
    gravando as próprias horas.
  - Nenhuma linha de cálculo de custo mudou: gatilhos, recálculos e snapshots ficam como estão.
  - `hourly_rate` deixa de ser legível pela empresa inteira.
- Custos:
  - Coluna nova nestas quatro tabelas nasce **sem** SELECT para `authenticated`: a migration que a
    criar precisa do `GRANT SELECT (coluna)` (e, se for custo, de entrar na view). Sem isso a coluna
    existe e o front recebe 42501 ao pedi-la.
  - `select('*')` e `.select()` sem colunas deixam de funcionar nessas tabelas para todo mundo. A
    varredura `src/test/us-0086.sem-custo-nas-tabelas.test.ts` falha se algum voltar.
  - As views não estão nos tipos gerados: a leitura passa pelo cliente sem genérico e quem chama
    tipa a linha.
- Riscos:
  - Leitura de custo que escape da varredura (seleção montada em variável, embed novo) só aparece em
    produção, como 42501. Mitigação: as seleções dinâmicas existentes foram conferidas à mão
    (`equipeService.getProjectAllocations`, as constantes `COLUNAS_*`), e o ensaio em produção cobre
    GP, financeiro e membro.
  - Quem gere o projeto sem `alocacao:ler`/`financeiro:ler` (GP com perfil de Colaborador) via, na
    linha própria, o custo da própria alocação; agora não vê custo nenhum — é o pedido.
- Como reverter:
  - `supabase/rollback/20261203122000_custo_hora_fora_do_alcance_do_membro_rollback.sql` devolve o
    SELECT da tabela inteira a `authenticated`; o front novo continua funcionando (lê as views e
    colunas explícitas). As views podem ficar.

## Evidências

- Migrations: `20261203120000_horas_so_da_propria_pessoa`, `20261203121000_custo_hora_por_views`,
  `20261203122000_custo_hora_fora_do_alcance_do_membro` (rollbacks em `supabase/rollback/`).
- Front: `src/services/custoDaHoraService.ts`, `src/types/custoDaHora.ts`,
  `src/services/projectService.ts` (`getById` nas duas projeções).
- Testes: `src/test/us-0086.sem-custo-nas-tabelas.test.ts` (varredura),
  `src/test/us-0086.visao-do-membro.*.test.ts(x)`, e2e `e2e/visao-do-membro.spec.ts`.
- Ensaio em produção (BEGIN … ROLLBACK, impersonando membro, GP e financeiro): no relatório da
  US-0086 e na tabela Implementação da história.

## Revisão de 02/12/2026 (US-0087): as condições comerciais de `projects` pelo mesmo caminho

### Contexto

Decisão do Victor (US-0087, cenário 2): a taxa de sucesso, o número de parcelas e a forma de
pagamento do projeto (`projects.success_fee_percent`, `installments_count`, `payment_method`) só
chegam, na tela e pela API, a quem tem `financeiro:ler`. As três moram em `projects`, que a empresa
inteira lê por linha (nome, datas, fase, GP: Meus Projetos, timesheet, atividades, portfólio).

### Alternativas

**(b) Mover as três para `project_financials`** — o caminho do ADR-0024 para `total_value`, e a
tabela já tem a leitura por `financeiro:ler`. Recusada porque mexe em toda a **escrita**, e não só na
leitura:
- a escrita passa a exigir `financeiro:editar` (a policy de `project_financials`), e hoje é
  `projeto:editar`: o formulário do projeto, o fechamento da Oportunidade (`useCloseBusinessDeal`
  cria o projeto) e quem gera parcelas mudariam de regra junto;
- `aplicar_aditivo` (definer, US-0064) grava `projects.installments_count`, e o Edge Function
  `seed-demo-tenant` insere as três em `projects` — o Edge Function tem deploy à parte da migration;
- a contração seria `DROP COLUMN` (perde o dado se o rollback não o reconstruir) e exigiria
  gatilho de espelho `projects → project_financials` durante a transição para o front antigo e para
  a função do aditivo.

**(c) Privilégio por coluna + view, como o custo/hora desta ADR.** Escolhida: a escrita não muda
(UPDATE/INSERT não exigem SELECT da coluna gravada; funções definer, views e a service role não são
afetadas) e a contração se desfaz com um GRANT.

### Decisão

1. **View `projects_condicoes_comerciais`** (`20261203130000`): `project_id`, `tenant_id` e as três
   colunas, dono da migration como dono, `security_barrier`, filtro
   `has_capability(auth.uid(), p.tenant_id, 'financeiro:ler')` por tenant — o mesmo predicado da
   leitura de `project_financials`.
2. **Contração** (`20261203131000`): `REVOKE SELECT ON projects FROM anon, authenticated` e
   `GRANT SELECT (todas menos as três)` a `authenticated`, com a lista do catálogo.
3. **Front**: toda leitura de `projects` lista as colunas (`COLUNAS_DO_PROJETO`, em
   `src/services/condicoesComerciaisService.ts`); `getById` junta as condições da view (nulas para
   quem não lê o financeiro); refazer parcelas sem o número novo lê o gravado pela view.

### Custo assumido — maior que nas quatro tabelas da US-0086

`projects` é a tabela mais lida e a que mais ganha coluna (20 migrations de 2026 acrescentam coluna nela). Daqui
em diante:
- `select('*')`, `.select()` depois de gravar e `projects(*)` embutido dão 42501 **para todo mundo**;
- coluna nova em `projects` nasce sem SELECT para `authenticated`: a migration que a cria leva o
  `GRANT SELECT (coluna) ON public.projects TO authenticated`, e a coluna entra em `COLUNAS_DO_PROJETO`.

Mitigação: a varredura `src/test/us-0087.condicoes-comerciais.test.ts` barra os três padrões no front
(`src/`, `apps/`) **e** a migration posterior à contração que acrescenta coluna em `projects` sem o
GRANT; o ensaio confere o catálogo (função ou view `security_invoker` que leia a tabela inteira ou as
três colunas, policy que as cite) e roda a lista do front como membro e como GP.

### Inventário de quem lia as três colunas (02/12/2026)

- **Front (`src/`)**: Visão Geral (`ProjectOverviewTab`, "Informações Financeiras"), formulário do
  projeto (prefill), gerar parcelas (`GenerateInstallmentsWizard`), `projectService.update`
  (refazer parcelas) e `ProjectDetailDialog` (sem uso). Todos recebem o projeto de `getById`, que
  passou a juntar a view.
- **`select('*')`/`.select()` em `projects`**: `projectService.getAll`, `getByClient`, `search`,
  `getById`, o retorno de `create` e de `update`, e o retorno de `useUpdatePortfolioStage`. Nenhum
  `projects(*)` embutido.
- **MCP (`apps/`)**: `mcp-drive` e `mcp-prospeccao` leem `projects` com colunas explícitas, sem as três.
- **Edge Functions**: `seed-demo-tenant` grava as três com a service role (não afetada); as demais
  (`empresas-receita` com a sessão do usuário, `notify-*`, `timesheet-alert-managers`,
  `transcription-enqueue`, `teams-meeting-register`) leem colunas explícitas, sem as três.
- **Funções SQL**: só `aplicar_aditivo` (definer, grava `installments_count`). As de projeto da
  US-0043 (`projects%ROWTYPE`) também são definer. O ensaio lista do catálogo qualquer função invoker
  que leia a tabela inteira ou as três.
- **Relatórios e portfólio**: nenhum lê as três (o portfólio lê `project_financials`).

### Ordem de deploy

`20261203130000` é compatível com o front de antes. `20261203131000` **não**: o front antigo pede
`select('*')` em `projects` ao abrir o projeto, na lista, na busca e nos projetos do cliente, e
`.select()` ao criar, editar e mudar a fase — tudo daria 42501. Ela vai num deploy posterior ao do
front da US-0087 (commit próprio, o último da história).

Rollback: `supabase/rollback/20261203131000_condicoes_comerciais_fora_do_alcance_rollback.sql` devolve o
SELECT da tabela inteira; o front da US-0087 continua funcionando.

## Nota de 04/12/2026: as contrações renumeradas

As duas contrações nunca foram aplicadas com os números acima e entraram depois da última migration de
produção (`20261204100000`), porque o `db push` recusa versão anterior à última aplicada:
`20261203122000` → `20261204110000_custo_hora_fora_do_alcance_do_membro` e `20261203131000` →
`20261204110500_condicoes_comerciais_fora_do_alcance` (rollbacks com os mesmos números). O conteúdo é o
mesmo. O inventário foi refeito contra o código e o banco de 04/12 (depois das US-0088 a 0095) e não
achou leitura a corrigir; ensaio `supabase/tests/contracao-us-0086-0087.sql`, 112 de 112 em produção.
