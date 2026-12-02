# US-0074 — Toda mudança na ficha do funcionário volta a gravar o marco financeiro

- **Status:** Pronto (PR aberto em 02/12/2026)
- **Tipo:** bug
- **Prontidão:** PRONTA
- **Épico:** Correções
- **Prioridade:** alta (grave: custo de projeto em produção)
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0070 (onde o bug foi achado), US-0025, US-0027, ADR-0026, TD-0033

## Descrição

**Como** admin ou DP que edita a ficha de uma pessoa,
**quero** que cada mudança de salário, vínculo, jornada ou benefício grave o marco financeiro,
**para** que o custo por hora dos projetos use o valor certo em cada mês.

### Contexto

Achado em 02/12/2026, durante a US-0070. Desde 15/07/2026 nenhuma versão de funcionário é
gravada em produção. A tela salvava a ficha, mostrava "Um novo marco financeiro foi criado" e
o marco não existia.

Pior que a falta do marco: antes de gravar a versão nova, o sistema fechava a versão vigente.
Como a nova falhava, a pessoa ficava sem versão a partir da data escolhida na tela, e o custo
por hora dela nos projetos passou a ser **zero** nesses meses. Quem foi cadastrado depois de
15/07 nunca teve versão, e o custo dele é zero desde a admissão.

Impacto medido em 02/12/2026 (consultas de leitura):

| Conta | Pessoas afetadas | Linha do tempo fechada sem sucessora | Sem nenhuma versão | Versão aberta diferente da ficha |
|---|---|---|---|---|
| Origami Lab | 8 | 6 | 1 | 1 |
| 8020 Consultoria em Gestão | 4 | 0 | 4 | 0 |
| Pulse Demo Consultoria | 3 | 0 | 0 | 3 |

Na Origami, 4 pessoas com projeto ficaram com custo por hora zero de agosto ou setembro em
diante, em 17 projetos e 102 projeto-meses. O valor e a lista estão no relatório de impacto da
etapa B (fora do repositório, por ser custo).

### Escopo

- Inclui: devolver as colunas que faltam em `employee_versions` (etapa A); fazer a falha do
  marco aparecer na tela; não deixar a linha do tempo sem versão vigente quando a gravação
  falha; recompor as versões que faltaram na Origami Lab e na 8020 Consultoria (etapa B).
- Não inclui: a conta Pulse Demo Consultoria; religar o cron de marcos agendados, a RPC de
  cancelamento e a constraint de sobreposição (TD-0033, vira a US-0077).

## Critérios de aceite

**Cenário 1: marco financeiro gravado**

- **Dado** que a pessoa tem uma versão vigente;
- **Quando** o admin muda o salário e confirma a data de vigência;
- **Então** a versão anterior fecha na data e uma nova abre nela, com todos os campos da ficha
  (dados pessoais, PJ/Sócio, custo anual e composição do custo).

**Cenário 2: falha do marco aparece na tela**

- **Dado** que o banco recusa a versão;
- **Quando** o admin salva a ficha com marco financeiro;
- **Então** aparece o toast de erro "Marco financeiro não salvo" com a mensagem do banco;
- **E** não aparece "Um novo marco financeiro foi criado".

**Cenário 3: falha não deixa a pessoa sem versão vigente**

- **Dado** que a versão nova é recusada depois de a vigente ter sido fechada;
- **Quando** a gravação falha;
- **Então** a versão vigente é reaberta com a data de fim que tinha.

**Cenário 4: benefício e ferramenta não mudam sem marco**

- **Dado** que o marco de benefício/ferramenta falha;
- **Quando** o admin adiciona, edita ou remove benefício ou ferramenta com recálculo;
- **Então** a mudança não é feita e o toast de erro mostra a mensagem do banco.

**Cenário 5: cadastro novo avisa quando a versão de abertura falha**

- **Dado** que o banco recusa a versão de abertura;
- **Quando** o admin cadastra a pessoa;
- **Então** o cadastro conclui e aparece o toast "Marco financeiro não salvo".

**Cenário 6: o dado que faltou é recomposto (etapa B, após decisão)**

- **Dado** o relatório de impacto aprovado pelo Victor;
- **Quando** o backfill é aplicado;
- **Então** cada pessoa afetada ganha a versão que faltou na data mais fiel disponível;
- **E** o custo por hora dos projetos dessas pessoas é recalculado.

## Decisões (Victor Couto, 02/12/2026)

- Bug grave: registrar e corrigir agora, em duas etapas.
- Etapa A (esquema) aplicada já; etapa B (dado) só depois de ver o impacto.
- Depois de ver o relatório de impacto: aplicar a etapa B agora, **sem a conta Pulse Demo
  Consultoria** (inteira fora). Ficam a Origami Lab (8 pessoas) e a 8020 Consultoria (4).

## Pontos em aberto

### Decisões pendentes

- Religar o cron de marcos agendados e reaplicar a RPC de cancelamento e o índice/constraint
  (TD-0033, segue na US-0077).

### Hipóteses para validar

- A ficha atual é o melhor retrato do que a tela tentou gravar. Não há log de edição de
  `employees`, e `updated_at` é sobrescrito por updates em lote (22/10 e 30/11).

## Contexto técnico

- **Objetivo observável:** INSERT em `employee_versions` volta a funcionar e falhas aparecem.
- **Comportamento atual (antes da correção):** PROVADO.
  - `employee_versions` em produção tinha 22 colunas e não tinha as 14 de
    `20260721190000_employee_versions_personal_data.sql` nem as 4 de
    `20260721200000_employee_versions_pj_socio_and_derived_fields.sql`.
  - As duas versões constam em `schema_migrations` com `statements` vazio e
    `created_by = 'baseline-migracao-supabase-proprio'`, como todas as 55 de 17/07 a 31/08: o
    baseline do ADR-0026 registrou sem executar. Não foi falha parcial nem coluna removida por
    outra migration. O ADR-0026 já registrava que o Lovable parou de gravar o histórico em 17/07.
  - INSERT como o front faz, como usuário autenticado: `42703 column "nome" of relation
    "employee_versions" does not exist` (PostgREST responde PGRST204).
  - Última versão gravada: 15/07/2026 21:03 UTC.
  - `src/services/employeeVersionService.ts:192-263` (createVersion): fechava a versão vigente
    (UPDATE) antes do INSERT; com o INSERT falhando, a linha do tempo ficava sem versão.
  - `src/services/employeeService.ts:413-567` (update): `catch` com "Don't throw"; o UPDATE de
    congelamento da versão substituída (`:482-508`) não conferia erro. A mutation
    (`src/hooks/useEmployees.ts:198-218`) mostrava "Um novo marco financeiro foi criado".
  - `src/services/employeeService.ts:860-998` (snapshotVersionForBenefitsToolsChange): mesmo
    `catch` silencioso (`:997`), e o congelamento em `:928` também sem conferir erro.
  - `src/pages/EmployeeCreate.tsx:550-556`: `createInitialVersion` com `catch` silencioso.
  - `calculate_employee_hourly_cost_for_month_unguarded` só soma meses cobertos por versão: mês
    sem versão dá custo por hora 0, que `recalculate_employee_cost_snapshots` grava em
    `project_member_months`, `project_role_allocations` e `project_timesheets`.
- **Superfícies:** ficha do funcionário (marco financeiro, benefícios, ferramentas), cadastro,
  Custos do projeto (US-0025/US-0027). Orçamento (`role_rates`) e aditivo não leem
  `employee_versions`.
- **Restrições:** custo e salário não vão para log nem relatório individual (boundaries).
- **Fora do escopo:** TD-0033.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | `src/test/employee-versions.service.test.ts › fecha a versão vigente e grava a nova com todas as colunas do cadastro`; ensaio em produção (transação desfeita): INSERT como admin da Origami grava e relê `nome` e `breakdown_json` |
| 2 | `src/test/employee-version-toast.test.tsx › mostra toast de erro com a mensagem do banco…` e `› não anuncia marco criado quando ele não foi gravado`; `employee-versions.service.test.ts › lança EmployeeVersionNotSavedError…` (2 testes) |
| 3 | `employee-versions.service.test.ts › reabre a versão fechada e lança o erro quando o INSERT falha` |
| 4 | `employee-versions.service.test.ts › snapshotVersionForBenefitsToolsChange › lança EmployeeVersionNotSavedError em vez de seguir sem marco` |
| 5 | `src/pages/EmployeeCreate.tsx` (toast no `catch` de `createInitialVersion`); sem teste de página |
| 6 | Ensaio sem a Pulse Demo (transação desfeita): 12 versões criadas (51 → 63); a Demo não muda (versões idênticas por md5, 0 linhas de custo alteradas em pmm, alocação e horas lançadas); somas e os 102 projeto-meses da Origami iguais ao ensaio anterior; segunda execução acha 0 pessoas; migration + rollback voltam às mesmas 51 versões. Aplicada em produção em 02/12/2026: 51 → 63 versões (Origami 41 → 49, 8020 0 → 4, Pulse Demo intacta em 10); totais reais iguais ao ensaio, com diferença de até R$ 0,03 por arredondamento |

- **Etapa A:** `supabase/migrations/20261202190000_employee_versions_colunas_que_faltavam.sql`
  (rollback em `supabase/rollback/`), aplicada em produção em 02/12/2026 e registrada em
  `schema_migrations` com o texto da migration (md5 conferido).
- **Etapa B:** `supabase/migrations/20261202191000_employee_versions_backfill_das_versoes_que_faltaram.sql`
  (rollback em `supabase/rollback/`, ensaiado), sem a Pulse Demo por decisão do Victor.
  Aplicada em produção em 02/12/2026 por Claude, com o OK do Victor, e registrada em
  `schema_migrations` (md5 de `statements` igual ao do arquivo; o `db push` do merge a pula).
  Impacto real na Origami Lab (depois − antes, todas as datas, total do projeto no mês): horas
  lançadas +R$ 41.223,69, mão de obra planejada (`project_member_months`) +R$ 23.247,86,
  alocação planejada +R$ 124.158,23 (inclui meses futuros até 2028), em 94 projeto-meses. Bate
  com o ensaio (41.223,68 / 23.247,84 / 124.158,26). 8020 Consultoria e Pulse Demo: zero. O
  maior efeito é Prumo Obras – Fase 3, de agosto a dezembro. A lista projeto × mês está no
  relatório de impacto, fora do repositório por ter custo.
- **Commits / PR:** branch `fix/us-0074-versoes-do-funcionario`: c86bfc11 (registro), 1ff85f14
  (etapa A e front), 72f3cb61 (etapa B preparada), 07c6ef00 (etapa B sem a Pulse Demo), mais os
  commits de docs. PR ainda não aberto.
- **Verificação:** `npx vitest run` com as mesmas 8 suítes falhando que no `main` (ambiente sem
  Supabase e testes de navegação); 14 testes novos passam e 7 deles falham no código antigo.
  `tsc` só com o erro preexistente do TD-0030; `eslint` sem problema novo (um `any` antigo de
  `useEmployees.ts` saiu; o de `cancelScheduledVersion` fica com o TD-0033).
- **Implantada em:** etapas A e B no banco em 02/12/2026; front aguarda PR.
