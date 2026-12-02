# US-0073 — Alertas configuráveis

- **Status:** Desenvolvida, aguardando teste do Victor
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

## Decisões tomadas no desenvolvimento

- **Quem recebe, no padrão, é por perfil.** Sem linha gravada, os perfis a mais são os que têm a
  capacidade de hoje: NF → perfis com `configuracao:editar` (Admin); Fechamento do ponto → perfis com
  `ponto:ler-terceiro` (Admin, DP); Ajuste parado → perfis com `ponto:aprovar` (Admin). Pessoas desses
  perfis com status ativo. Ensaio na Origami: o conjunto de quem recebe é o mesmo de hoje nos três
  avisos (nenhuma pessoa a mais ou a menos). Exceção individual de capacidade
  (`user_capability_overrides`) deixa de contar para o aviso; hoje não há nenhuma nessas capacidades.
- **Salvar grava só os avisos alterados**; os outros continuam no padrão (seguem os perfis que ganharem
  a capacidade depois).
- **Desligado não acumula:** NF, pagamento e ponto são do dia; "Empresa para retomar" desligado não marca
  a decisão como avisada, então, ao religar, as vencidas avisam.
- **Avisos de ponto vão só para pessoas ativas** (a Edge Function não filtrava o status).
- **Dia da migration:** o que o cron antigo já enviou hoje ficou marcado em `alertas_rodados`, para não
  repetir.
- **Parcelas do aditivo:** o aditivo grava a parcela nova só com `due_date`; ela entra nos avisos de NF
  e pagamento quando a data da NF (`invoice_date`) ou do pagamento (`payment_date`) é preenchida, como
  qualquer parcela (a Edge Function também só olhava essas colunas).
- **Empresa acompanhada:** perfis a mais recebem uma cópia de cada mudança; a mesma mudança (empresa e
  título) não se repete para a mesma pessoa em 20 h, então quem é responsável e também do perfil recebe
  uma vez só.
- A tolerância do timesheet (cenário 6) entra na US-0071, na mesma tela.

## Implementação

Branch `feat/us-0073-alertas`. Migration `20261202100000_alertas_configuraveis` (aplicada em produção
em 02/12/2026; rollback em `supabase/rollback/20261202100000_alertas_configuraveis_rollback.sql`).

- **Banco:** `alertas_da_conta` (tenant, aviso, ligado, horário, responsável, perfis; RLS
  `configuracao:editar`; sem linha = padrão de `alerta_padrao`) e `alertas_rodados` (uma vez por conta,
  aviso e dia local; sem policy). `alerta_efetivo` e `destinatarios_do_alerta` resolvem o que vale e
  quem recebe. A tela lê pela RPC definer `alertas_efetivos_da_conta` (`assert_tenant_access` +
  `configuracao:editar`).
- **Avisos no banco:** `avisar_parcelas_da_conta` (NF em 3 dias e no dia, pagamento no dia; mesmos
  textos, types e dedup da Edge Function), `avisar_fechamento_do_ponto`, `avisar_ajuste_de_ponto_parado`
  e `avisar_empresas_para_retomar_da_conta` (fuso da conta). `enviar_alertas_da_conta()` roda a cada 15
  min pelo cron `enviar-alertas-da-conta`: em cada conta ativa, na hora local, cada aviso ligado cujo
  horário passou roda uma vez no dia; falha numa conta não para as outras. Saíram os crons
  `notify-installment-alerts-daily`, `notify-time-tracking-reminders-daily` e
  `prospeccao-avisar-retomadas-daily`; as Edge Functions ficam no repositório, sem cron.
- **Empresa acompanhada:** gatilho `trg_notifications_filtra_empresa_acompanhada` (BEFORE INSERT,
  `WHEN type = 'prospeccao_gatilho'`): desligado não grava; perfis a mais recebem cópia; responsável
  desligado não recebe. Os outros types nem disparam o gatilho.
- **Tela** `/configuracoes/alertas`: cartão Timesheet em linhas (lembrete, até enviar, alerta ao
  gestor), com o fuso da empresa; cartão "Avisos automáticos" com horário, quem recebe (chip do
  responsável, perfis e "+ Perfil" com as caixas) e ligado; Meu Kanban como "Cada pessoa · Sempre". Um
  Salvar só para o timesheet e os avisos.
- **Provas** (ensaio em produção numa transação desfeita, Origami):
  - C1: pagamento desligado → 0 avisos da parcela; religado → vai ao gestor.
  - C2: conta em Manaus às 08:13 local, NF às 08:43 → 0 avisos (Brasília já passava); NF às 07:43 →
    1 aviso, dia registrado 02/12 de Manaus; rodar de novo → nada novo.
  - C3: NF com gestor desligado e perfil Gerente → só a gerente ativa; gestor 0.
  - C4: padrão → mesmas pessoas de hoje em NF, fechamento e ajuste; horários 05:00/05:00/06:00/06:00/08:00.
  - C5: crons antigos fora, `enviar-alertas-da-conta` dentro; rodar de novo no dia → 0 avisos novos.
  - Gatilho: insert de `budget_margin_pending` passa igual (type, título, mensagem e metadata);
    `prospeccao_gatilho` desligado → 0; só perfil Gerente → só a gerente; responsável + Gerente com 2
    linhas no mesmo insert → 2 pessoas, sem duplicar.
  - Parcela no formato do aditivo (`pending`, "Aditivo", só `due_date`) com a data da NF preenchida →
    aviso "Emissão de NF em 3 dias" com "Parcela 901 (R$ 1.234,56) … 05/12/2026"; sem data de NF → 0.
  - Ponto: fechamento em 30/12 → 5 avisos; de novo → 0 novos (sobe o existente).
  - RLS: admin lê os 6 avisos e grava; colaborador → 42501 na RPC, 0 linhas, 42501 ao gravar.
