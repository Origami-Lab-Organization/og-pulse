# US-0073 — Alertas configuráveis

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA (refino de 01/12/2026)
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, 01/12/2026, ao aprovar a releitura das Configurações
- **Relacionadas:** US-0066 (lembretes de timesheet no fuso da empresa), US-0071 (tolerância)
- **Ordem no épico:** 1ª de 5 (73 → 71 → 70 → 67 → 68)

## Descrição

**Como** admin,
**quero** configurar num lugar só os alertas automáticos do Pulse,
**para** decidir o que sai, quando e para quem, sem depender de suporte.

### Contexto

A releitura criou Configurações › Alertas: os lembretes de timesheet se configuram ali, e os outros
avisos aparecem num mapa, sempre ligados. Esta história deixa cada aviso da conta ligável, com horário
no fuso da empresa e com quem recebe.

### Escopo

- Inclui, por aviso da conta:
  - **ligado / desligado**;
  - **horário**, no fuso da empresa (`tenants.fuso_horario`);
  - **quem recebe:** o responsável do contexto (gestor do projeto, responsável da oportunidade), que
    pode ser desligado, e perfis de acesso a mais. O padrão reproduz quem recebe hoje.
- Avisos:

  | Aviso | Responsável do contexto | Padrão a mais | Horário padrão |
  |---|---|---|---|
  | NF a emitir em 3 dias e no dia | gestor do projeto | Admin | 05:00 |
  | Pagamento previsto no dia | gestor do projeto | — | 05:00 |
  | Fechamento do ponto (3 últimos dias do mês) | — | quem tem `ponto:ler-terceiro` | 06:00 |
  | Ajuste de ponto parado há 2 dias | — | quem tem `ponto:aprovar` | 06:00 |
  | Empresa para retomar | responsável da oportunidade (ou quem decidiu) | — | 08:00 |
  | Mudança em empresa acompanhada | responsáveis e quem cadastrou | — | sem horário (consulta diária) |
  | Lembretes de timesheet (US-0066) | — | — | como já estão |

- Os avisos de NF, pagamento e ponto deixam de ser Edge Function e viram funções SQL com `pg_cron` a
  cada 15 minutos, no fuso de cada conta, como o lembrete de timesheet (o deploy de Edge Function pela
  CLI dá 403). "Empresa para retomar" passa a usar o fuso da conta.
- "Mudança em empresa acompanhada" continua na Edge Function (consulta a BrasilAPI): ganha ligado e quem
  recebe por um filtro no banco ao gravar a notificação; o horário segue o da consulta diária.
- Só notificação no sistema (sino).
- Não inclui: lembretes do Meu Kanban (horário de cada card, definido pela pessoa; aparecem na tela
  como "definido por cada pessoa"); e-mail ou Teams; avisos disparados por evento (transcrição pronta).

## Critérios de aceite

**Cenário 1: desligar**

- **Dado** o aviso "Pagamento previsto" desligado;
- **Quando** chega o dia do pagamento de uma parcela;
- **Então** ninguém recebe o aviso.

**Cenário 2: horário no fuso da empresa**

- **Dado** a empresa em Manaus (GMT−4) e o aviso de NF às 07:00;
- **Então** o aviso sai às 07:00 de Manaus, no dia certo em Manaus.

**Cenário 3: quem recebe**

- **Dado** "NF a emitir" com o gestor do projeto desligado e o perfil Financeiro ligado;
- **Então** o aviso vai para as pessoas ativas com perfil Financeiro, e não para o gestor.

**Cenário 4: padrão igual a hoje**

- **Dado** uma conta que nunca mexeu em Alertas;
- **Então** cada aviso sai para as mesmas pessoas de hoje, no horário de Brasília equivalente.

**Cenário 5: sem duplicar**

- **Dado** a troca da Edge Function pela função SQL;
- **Então** nenhum aviso sai duas vezes no mesmo dia (cron antigo desligado na mesma migration).

**Cenário 6: tolerância do timesheet (US-0071)**

- **Dado** o bloco de timesheet em Alertas;
- **Então** tem a tolerância de horas abaixo e acima do esperado (desenvolvida na US-0071).

## Decisões (refino de 01/12/2026, Victor)

- Configura ligado, horário e quem recebe.
- Todos os avisos com horário seguem o fuso da empresa.
- Só notificação no sistema.
- Avisos em Edge Function passam para o banco (SQL + `pg_cron`).
- Protótipo aprovado antes do desenvolvimento.

## Decisões pendentes

- Nenhuma.

## Contexto técnico (levantado em 01/12/2026)

- **Sino:** `public.notifications` (recipient_id = employees.id, type, category, priority, reference_id,
  action_url, is_resolved); INSERT por membro da conta; sem UNIQUE — cada aviso deduplica.
- **NF e pagamento:** `supabase/functions/notify-installment-alerts/index.ts` (cron 08:00 UTC via
  `net.http_post`, `20260831120000`); tipos `installment_nf_alert_3d`, `installment_nf_alert`,
  `installment_payment_alert`; dedup por pessoa + type + reference_id no dia; NF vai ao gestor e aos
  `system_role='admin'`, pagamento só ao gestor.
- **Ponto:** `supabase/functions/notify-time-tracking-reminders/index.ts` (09:00 UTC);
  `time_tracking_closing_reminder` (sem `time_tracking_period_locks` nos 3 últimos dias, para
  `users_with_capability('ponto:ler-terceiro')`) e `time_adjustment_stale_reminder` (pendentes > 2 dias,
  `ponto:aprovar`, resolve os antigos).
- **Retomar:** `avisar_empresas_para_retomar()` (`20261123200000_decisoes_da_base.sql:184`), dia fixo em
  São Paulo, dedup por `avisada_em`.
- **Empresa acompanhada:** `supabase/functions/company-watch/index.ts` (10:00 UTC, BrasilAPI), type
  `prospeccao_gatilho`; o filtro de ligado/quem recebe fica num gatilho BEFORE INSERT em `notifications`
  para esse type.
- **Banco novo:** tabela `alertas_da_conta` (tenant, aviso, ligado, horário, responsável ligado,
  perfis a mais) com RLS por `configuracao:editar`; sem linha = padrão; registro de quando cada aviso
  rodou por conta e dia, para não repetir.
- **Restrições:** definer com guarda de tenant (ADR-0021); sem valor financeiro na notificação além do
  que já sai hoje; complexidade ≤ 7; Edge Functions antigas sem cron ficam como estão.
- **Provas esperadas:** cenários 1 a 6 em transação desfeita em produção, com fuso de outra conta.
