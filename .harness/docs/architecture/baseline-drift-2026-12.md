# Drift do baseline da migração para o Supabase próprio (dezembro de 2026)

Diff de catálogo feito em 02/12/2026 para a US-0077 (TD-0033). Fonte do problema: na migração
do ADR-0026, o baseline gravou em `supabase_migrations.schema_migrations` todas as versões do
repositório com `statements` vazio. As 55 de 17/07 a 31/08/2026 (`created_by =
'baseline-migracao-supabase-proprio'`) e 2 de desduplicação na mesma faixa (`created_by =
'baseline-desduplicacao'`: 20260722130001 e 20260722150001) foram conferidas aqui: 57 versões.

## Método

Nada heurístico: cada objeto foi comparado com o **estado final que o repositório inteiro
pretende**, não com a migration isolada.

1. Script de réplica (scratchpad, não versionado) separa os 610 comandos das 57 versões e de
   todas as outras migrations do repositório, e monta o histórico de cada objeto (função por
   nome e tipos dos argumentos, policy, índice, gatilho, constraint, coluna, tabela, comentário,
   grant, job do cron). O último comando do repositório sobre o objeto é o estado esperado. Se
   ele é de uma migration posterior a 31/08 (aplicada de verdade pelo `db push`), o objeto é
   **substituído depois**.
2. Produção lida pelo catálogo (`npx supabase db query --linked`), agregado num SELECT só:
   - função: `prosrc` comparado ao corpo da última definição, primeiro byte a byte, depois sem
     comentários e espaços; `SECURITY DEFINER`, volatilidade e `search_path` também;
   - policy, índice: a definição esperada foi criada com nome temporário dentro de um bloco
     desfeito (`RAISE EXCEPTION`) e comparada com a real por `pg_policies` /
     `pg_get_indexdef` (mesma forma canônica dos dois lados);
   - constraint e gatilho: `pg_get_constraintdef` / `pg_get_triggerdef`;
   - coluna: tipo, `NOT NULL` e presença de default (`information_schema` + `format_type`);
   - grant: ACL (`proacl`, `relacl`);
   - comentário: `obj_description` / `col_description`;
   - cron: `cron.job_run_details`. **Atenção:** `cron.job` tem RLS por `username` e esconde
     jobs criados por outro usuário (os jobs 1, 2 e 10 não aparecem em `cron.job`, mas rodam
     todo dia); execução registrada é a prova;
   - dado (seed, backfill, UPDATE): efeito conferido no dado, inclusive no esquema
     `legado_oportunidades` para as tabelas de Oportunidade removidas em 20260929120000.
3. Achado do caminho: a migration consolidada do Lovable `20260717203954_08b53855-…` já
   trazia o ponto inteiro (até a falta de 21/07), por isso o ponto existe em produção mesmo com
   as versões dele vazias no histórico — só sem os comentários.

## Resultado

**16 das 55 versões tinham drift** (nenhuma das 2 de desduplicação):

- **10 com objeto funcional faltando:** 20260721150000, 20260721190000, 20260721200000,
  20260721210000, 20260721220000, 20260721230000, 20260721240000, 20260721250000,
  20260729120000, 20260811190000. As colunas de 20260721190000/200000 já tinham sido
  devolvidas por 20261202190000 (US-0074).
- **6 só com comentário de catálogo faltando:** 20260717090000, 20260717090100,
  20260718090000, 20260719090000, 20260720090000, 20260721090000.

As outras 39 estão iguais ou foram substituídas depois.

### Objetos com drift

| Versão | Objeto | Esperado (repositório) | Produção em 02/12 | Situação |
|---|---|---|---|---|
| 20260721150000 | índice `employee_versions_one_open_per_employee` | `UNIQUE (employee_id) WHERE effective_until IS NULL` | ausente | falta → **aplicado** (20261202192000) |
| 20260721150000 | cron `activate-scheduled-employee-versions-daily` | `0 3 * * *` | ausente (nunca rodou) | falta → **aprovado em 02/12** (20261202194000) |
| 20260721190000 | 14 colunas de dados pessoais em `employee_versions` | presentes | presentes | falta → corrigido por 20261202190000 (US-0074) |
| 20260721200000 | 4 colunas PJ/Sócio e derivados em `employee_versions` | presentes | presentes | falta → corrigido por 20261202190000 (US-0074) |
| 20260721200000/210000/220000 | corpo de `activate_scheduled_employee_versions()` | corpo de 20260721220000 (vigente que contém hoje; copia dados pessoais e PJ) | corpo de 20260721180000 (só a versão aberta; sem dados pessoais) | falta → **aplicado** (20261202192000) |
| 20260721230000 | `cancel_scheduled_employee_version(uuid)` | removida por 20260721240000 | ausente | igual |
| 20260721240000 | `cancel_scheduled_employee_version(uuid, date)` + `GRANT EXECUTE … TO authenticated` | presente | ausente — o botão "Cancelar marco agendado" falha | falta → **aplicado** (20261202192000, ver nota 1) |
| 20260721250000 | extensão `btree_gist` | presente | ausente | falta → **aprovado em 02/12** (20261202194500) |
| 20260721250000 | constraint `employee_versions_no_overlap` (`EXCLUDE USING gist`) | presente | ausente; 1 sobreposição na base impede criar | falta → **aprovado em 02/12** (20261202194500, ver nota 2) |
| 20260729120000 | policy `Employees can delete own timesheets` em `project_timesheets` | presente | ausente — "Limpar" não apaga hora de projeto | falta → **aplicado** (20261202192500) |
| 20260811190000 | gatilho `project_files_clear_contract_url` | removido | presente | falta → **aprovado em 02/12** (20261202194800) |
| 20260811190000 | funções `clear_project_contract_url()` e `attach_project_contract(uuid, uuid, text, bigint, text)` | removidas | presentes (nenhum código as chama) | falta → **aprovado em 02/12** (20261202194800) |
| 20260811190000 | coluna `projects.contract_url` | removida | presente, 5 projetos preenchidos | falta → **aprovado em 02/12** (20261202194800) |
| 20260811190000 | comentário de `project_files` | texto "category=contract … historicas" | texto antigo de 20260811150000 | falta → **aprovado em 02/12** (20261202194800) |
| 20260717090000 | comentário da tabela `time_adjustment_requests` | presente | ausente | falta → **aplicado** (20261202193000) |
| 20260717090100 | comentário da tabela `time_tracking_period_locks` | presente | ausente | falta → **aplicado** (20261202193000) |
| 20260718090000 | comentários de `time_entries.selfie_path`, `time_tracking_settings.exigir_selfie` | presentes | ausentes | falta → **aplicado** (20261202193000) |
| 20260719090000 | comentários de `time_punch_face_profiles` (tabela, `descriptor`, `consentimento_versao`), `time_entries.face_match_status`, `time_tracking_settings.exigir_reconhecimento_facial` | presentes | ausentes | falta → **aplicado** (20261202193000) |
| 20260720090000 | comentário de `time_adjustment_requests.data_fim` | presente | ausente | falta → **aplicado** (20261202193000) |
| 20260721090000 | comentário de `apply_absence_period(…)` | presente | ausente | falta → **aplicado** (20261202193000) |

**Nota 1 — desvio deliberado na RPC de cancelamento.** O corpo de 20260721240000 estende a
versão anterior (`effective_until = NULL`) **antes** de apagar o marco. Com o índice de uma
versão aberta por pessoa, cancelar o último marco agendado deixaria duas versões abertas por um
instante, e o índice recusa (provado no ensaio: `23505`). A constraint `EXCLUDE` recusaria pelo
mesmo motivo. 20261202192000 apaga primeiro e estende depois (mesmo resultado final) e marca as
mensagens com `ERRCODE 'PU001'`. É o único corpo que não é cópia do repositório.

**Nota 2 — a sobreposição.** Um colaborador da Origami Lab (`employee_id 665d431d-…`) tem a
versão `5518ea75-…` (02/01 → 01/02/2026) sobreposta à `103e4476-…` (05/01 → 02/02/2026). A
primeira começa antes da admissão, foi gravada duas horas antes da cadeia que começa na
admissão e tem salário zerado: é a tentativa de cadastro que a cadeia seguinte substituiu sem
fechar. Uma versão aberta duplicada não existe (por isso o índice entrou).

### Correções que mudam dado (aprovadas pelo Victor em 02/12/2026)

| Migration | O que faz | Impacto medido em ensaio (`BEGIN … ROLLBACK`) | Decisão do Victor |
|---|---|---|---|
| `20261202194000_baseline_cron_ativa_marcos_agendados.sql` | liga o cron diário das 03:00 UTC | marcos futuros pendentes: 0. Primeira execução regrava 2 fichas (1 Origami, 1 Pulse Demo) com versão de data passada (18/05 e 19/06/2026); **nenhum valor muda**: a diferença é de arredondamento de `encargos` e a coluna da ficha é `numeric(12,2)`. Só `updated_at` das 2 fichas muda, e muda todo dia enquanto a diferença existir | aprovado: ligar |
| `20261202194500_baseline_linha_do_tempo_sem_sobreposicao.sql` | apaga a versão `5518ea75-…`, recalcula os instantâneos de custo/hora da pessoa, cria `btree_gist` e o `EXCLUDE` | custo/hora de jan/2026 da pessoa muda; o recálculo altera 48 instantâneos (3 meses de mão de obra, 2 alocações, 43 lançamentos), parte deles por recálculo atrasado de outros meses; o `EXCLUDE` entra sem erro | aprovado: a 5518ea75 é tentativa descartada |
| `20261202194800_baseline_remove_contrato_do_projeto.sql` | texto de 20260811190000: tira gatilho, 2 funções, `projects.contract_url` e troca o comentário de `project_files` | 5 URLs apagadas (3 Pulse Demo, 2 Origami); PDFs ficam no bucket `project-contracts` e as 3 linhas `category = 'contract'` de `project_files` seguem com o `storage_path`. Nenhuma função, policy ou view referencia o que sai | aprovado: apagar as URLs; os PDFs ficam no bucket |

### Versões iguais ou substituídas depois

| Versão | Objetos | Situação |
|---|---|---|
| 20260717090200, 20260718090100 | buckets `time-adjustment-attachments` e `time-punch-selfies`; 12 policies de storage | igual. Os buckets já existiam quando o Lovable rodou (comentário da 20260717203954), então o `INSERT … ON CONFLICT DO NOTHING` seria sem efeito: em produção eles não têm limite de tamanho nem de tipo, como na origem |
| 20260717120000 | cron `notify-time-tracking-reminders-daily` | substituído depois (20260831120000); job 2 roda todo dia às 09:00 UTC |
| 20260717203747 | `app_role` ganha `rh` | substituído depois (`app_role` aposentado em 20260904280000) |
| 20260717203954 | ponto consolidado: 8 tabelas, 88 colunas, 4 funções, 4 gatilhos, 8 índices, 32 policies, 17 grants, tipo `time_entry_type`, coluna `financial_settings.margin_tolerance_pp` | igual (policies de leitura substituídas depois por 20260902250000) |
| 20260717090000 a 20260721090000 (ponto) | tabelas, colunas, funções (`apply_absence_period` com a mesma lógica, outra formatação), constraints de `tipo`/`status`, índices | igual, exceto os comentários acima |
| 20260720120000 | 9 policies de `project_role_allocations` | igual / substituído depois (20260902220000) |
| 20260721160000, 20260721165000 | 6 funções de custo/hora, índice `idx_employee_terminations_employee_id_active` | igual |
| 20260721170000 | `_backup_cost_per_hour_20260721` e backfill | igual (66 linhas de backup; backfill rodou). Tabela sem RLS e com grant para `anon` já registrada no ADR-0026 |
| 20260721180000 | colunas `bolsa_auxilio`; corpo de `activate_…` | colunas iguais; o corpo é o que produção tinha (substituído por 20260721220000) |
| 20260722000000, 20260722120000, 20260722140000, 20260722150000 | onboarding da timesheet, `nf_emission_lead_days`, `project_team_rows.deleted_at`, `ensure_project_membership` | igual |
| 20260722090000 | gatilhos `enforce_aloca_em_projetos_*`, coluna `aloca_em_projetos` | igual; `enforce_aloca_em_projetos_admin_only` substituída depois (20260904250000) |
| 20260722130000, 20260722150001 | `get_allocation_employee_month_summary` | substituído depois (20260817210000 + 20260908180000, `…_unguarded`) |
| 20260722130001 | 2 policies de `project_role_allocations` | substituído depois (20260902220000) |
| 20260724100000, 20260724110000, 20260725120000 | período de experiência (4 colunas, 3 CHECKs); valores de enum de desligamento | igual |
| 20260805220000 | `project_ritos`, `project_rito_occurrences`, tipo, 3 índices, 2 UNIQUE, policies | igual (policies de leitura substituídas depois) |
| 20260806120000 a 20260811120000 | Oportunidade (`leads`, `lead_activity_log`, `lead_follow_ups`), ticket médio (`service_*_avg_tickets`) e seus crons | substituído depois: tabelas removidas por 20260929120000 e 20260811120000. O legado (`legado_oportunidades`) prova colunas `lost_at`/`stand_by_*` e os UPDATEs de etapa aplicados |
| 20260811150000, 20260811160000, 20260811170000, 20260811180000 | arquivos de projeto, acesso de membro, pastas, raiz no OneDrive | igual |
| 20260817200000 a 20260817250000 | diretório de funcionários, guarda de tenant (`*_unguarded`), financeiro só para gestor, 114 policies, `project_financials`, horas sem custo | igual / substituído depois (policies pelas `switch_*_to_capability`) |
| 20260831120000 | publicação realtime, `replica identity full`, `cron_secret`, 3 crons pelo Vault | igual (jobs 1 e 2 rodam; o 3 foi removido por 20260929120000) |

## Verificação reexecutável

`supabase/tests/us-0077-baseline.sql` confere 413 itens desta tabela em produção, dentro de
`BEGIN … ROLLBACK` (função por md5 do corpo esperado, índice e constraint pela definição
canônica, o resto por presença/ausência, mais a versão descartada e a ausência de
sobreposição). Em 02/12/2026:
- produção com 20261202192000/192500/193000 aplicadas: 400 ok e 13 falhas, exatamente os itens
  de 20261202194000/194500/194800 (aprovadas, a aplicar);
- ensaio com as três aprovadas na mesma transação desfeita: 413 ok, 0 falhas.

Ensaio das três aprovadas, em sequência e desfeito: cron criado (`0 3 * * *`, ativo); primeira
execução de `activate_scheduled_employee_versions` com 0 fichas com valor mudado e 2 com
`updated_at` regravado; versão 5518ea75 apagada; 0 sobreposições; `EXCLUDE` ativo e recusando
inserção sobreposta (`23P01`); custo/hora de jan/2026 da pessoa recalculado sem a versão descartada; coluna
`contract_url` (5 preenchidas), gatilho e 2 funções removidos; objetos do bucket
`project-contracts` e as 3 linhas `category = 'contract'` intocados. Os três rollbacks, rodados
em seguida na mesma transação, devolvem cron, constraint, coluna, funções e gatilho ao estado
anterior (sem o dado apagado).
