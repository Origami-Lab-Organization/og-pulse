# US-0077 — O banco de produção passa a ter tudo o que as migrations do baseline registraram

- **Status:** Em desenvolvimento
- **Tipo:** bug
- **Prontidão:** PRONTA
- **Épico:** Correções
- **Prioridade:** alta (marco agendado e "Limpar" da timesheet quebrados em produção)
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0074 (onde o bug foi provado), TD-0033, ADR-0026

## Descrição

**Como** admin, DP ou pessoa que lança horas,
**quero** que tudo o que o histórico de migrations diz estar aplicado exista de fato no banco,
**para** que agendar e cancelar marco financeiro, e apagar o próprio lançamento, funcionem como
foram construídos.

### Contexto

Achado em 02/12/2026, na US-0074. Na migração para o Supabase próprio (ADR-0026), o baseline
gravou em `supabase_migrations.schema_migrations` 55 versões de 17/07 a 31/08/2026 (mais 2 de
desduplicação na mesma faixa) com `created_by = 'baseline-migracao-supabase-proprio'` e
`statements` vazio, supondo que o banco restaurado já as tinha. Parte não tinha. O `db push`
pula essas versões para sempre, e o drift fica invisível.

O que isso quebrava em produção:
- "Cancelar marco agendado" falha: a função que o botão chama não existe.
- Marco agendado para data futura nunca chega à ficha: o cron que o aplica não existe, e a
  função que ele chamaria estava numa versão antiga.
- O "Limpar" da timesheet semanal não apaga as horas de projeto da própria pessoa: falta a
  policy de DELETE, e o RLS filtra em silêncio.
- A linha do tempo de versões não tem a proteção contra sobreposição (já no ADR-0026).

### Escopo

- Inclui: diff completo do catálogo das 57 versões contra produção; migrations novas para o que
  é só esquema ou função; migrations preparadas (sem aplicar) para o que muda dado; verificação
  reexecutável em produção.
- Não inclui: as versões do baseline anteriores a 17/07 (o Lovable as aplicou); mudar o
  processo de deploy.

## Critérios de aceite

**Cenário 1: admin cancela marco agendado**

- **Dado** que o admin agendou um marco financeiro para uma data futura;
- **Quando** clica em "Cancelar marco agendado";
- **Então** o marco some e a versão anterior volta a valer sem data de fim;
- **E** quem não administra pessoas recebe uma mensagem clara, sem nada mudar.

**Cenário 2: só uma versão aberta por pessoa**

- **Dado** a linha do tempo de versões de qualquer pessoa;
- **Quando** algo tenta deixar duas versões sem data de fim;
- **Então** o banco recusa.

**Cenário 3: pessoa apaga o próprio lançamento destravado**

- **Dado** que a pessoa lançou horas num projeto e o período não está travado;
- **Quando** usa "Limpar" na timesheet;
- **Então** as horas de projeto somem junto com as de atividades;
- **E** lançamento travado ou de outra pessoa continua intocado.

**Cenário 4: o catálogo bate com o repositório**

- **Dado** o estado final que o repositório pretende para cada objeto das 57 versões;
- **Quando** `supabase/tests/us-0077-baseline.sql` roda em produção;
- **Então** `falhas` é vazio e só as correções pendentes de decisão aparecem em `pendentes`.

## Decisões (Victor Couto, 02/12/2026)

- Migrations só de esquema ou função podem ser aplicadas sem pedir uma a uma.
- Mudança de dado existente fica preparada em `supabase/pending/`, com relatório.
- O cron de marcos agendados só liga se a primeira execução não mudar ficha com data passada.

## Pontos em aberto

### Decisões pendentes

- **Ligar o cron `activate-scheduled-employee-versions-daily`**
  (`supabase/pending/20261202194000`). Não há marco futuro pendente. A primeira execução
  regrava 2 fichas com versão de data passada (1 Origami, 1 Pulse Demo), mas nenhum valor
  muda: a diferença é de arredondamento em `encargos`, e a coluna da ficha tem 2 casas. Efeito
  real: `updated_at` dessas 2 fichas muda todo dia. Sem o cron, marco agendado não chega à
  ficha.
- **Sobreposição e EXCLUDE** (`supabase/pending/20261202194500`). Uma pessoa da Origami tem
  duas versões cobrindo janeiro de 2026; a que começa antes da admissão é a primeira tentativa
  de cadastro. Apagá-la e recalcular muda o custo/hora congelado dessa pessoa nos projetos.
- **Contrato legado** (`supabase/pending/20261202194800`). Remover a coluna
  `projects.contract_url` apaga 5 URLs (os PDFs continuam no bucket). Gatilho e funções saem
  junto.

## Contexto técnico

- **Objetivo observável:** `supabase/tests/us-0077-baseline.sql` sem falhas em produção.
- **Comportamento atual:** PROVADO em 02/12/2026, diff de catálogo em
  `.harness/docs/architecture/baseline-drift-2026-12.md`.
- **Superfícies conhecidas:** `employeeVersionService.cancelScheduledVersion`
  (`cancel_scheduled_employee_version(p_version_id, p_today)`), `createVersion`,
  `WeeklyTimesheetGrid` ("Limpar"), `activate_scheduled_employee_versions`.
- **Restrições e padrões aplicáveis:** nunca editar migration antiga; reversão sem
  BEGIN/COMMIT próprio; trigger `prevent_employee_self_escalation` — fonte:
  `.harness/ai-review-checklist.md`.
- **Fora do escopo:** fechar o TD-0033 (está no branch da US-0074).

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | Ensaio em produção (`BEGIN … ROLLBACK`, admin da Origami): marco criado com os passos de `createVersion`, cancelado; versão anterior reaberta; data alcançada → `PU001`; funcionário sem `pessoa:administrar` → `PU001`, nada muda |
| 2 | Mesmo ensaio: reabrir a versão anterior com o marco ainda aberto → `23505` (por isso a RPC apaga antes de estender) |
| 3 | Mesmo ensaio: DELETE do próprio lançamento destravado = 1 linha; de outra pessoa = 0; próprio travado = 0 |
| 1 (contrato da tela) | `src/test/employee-version-cancel.test.ts › chama cancel_scheduled_employee_version com a versão e o dia local de hoje` |
| 4 | `supabase/tests/us-0077-baseline.sql` em produção: 409 itens, 401 ok, 0 falhas, 8 pendentes (as três decisões acima) |

- **Migrations aplicadas em 02/12/2026:** 20261202192000 (índice, corpo de
  `activate_scheduled_employee_versions`, RPC de cancelamento), 20261202192500 (policy de
  DELETE do próprio lançamento), 20261202193000 (11 comentários de catálogo do ponto).
- **Commits / PR:** branch `fix/us-0077-migrations-do-baseline`.
