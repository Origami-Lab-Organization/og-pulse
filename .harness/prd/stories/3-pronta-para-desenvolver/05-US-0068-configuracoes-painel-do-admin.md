# US-0068 — Painel da conta para o admin e o super-admin

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA (refino de 02/12/2026)
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, 30/11/2026; escopo refeito em 02/12/2026 sobre o protótipo
  https://claude.ai/artifact/2Xx8NVxzp5c3xLhcKHRhGS (quadro "Visão geral com a conta pronta")
- **Depende de:** US-0065 (Visão geral em kanban); US-0073 (registro de execução dos avisos)
- **Relacionadas:** ADR-0033 (painel `/uso`, só da Origami), US-0066 (super-admin)

## Descrição

**Como** admin ou super-admin de uma empresa com a conta pronta,
**quero** ver na Visão geral das Configurações a saúde da conta,
**para** agir no que está pendente, inseguro ou quebrado, sem procurar tela por tela.

### Contexto

Na US-0065, a Visão geral é um kanban do mínimo para funcionar. Com tudo pronto, ela vira um painel
**da conta**: configuração, acesso, integrações, avisos e alterações. A **operação** (horas, projetos,
oportunidades, margem) não entra: vai para os dashboards de perfil da home, refeitos depois (decisão do
Victor, 02/12/2026).

### Escopo

- Inclui:
  - a Visão geral vira o painel quando todos os itens obrigatórios estão prontos; volta ao kanban se
    algum faltar; "Ver itens" mostra o kanban;
  - **só o super-admin vê** a primeira linha:
    - **Plano da conta:** plano, fim do teste ou renovação, e pessoas ativas × limite do plano, com o
      que existir no banco;
    - **Quem administra:** o super-admin e quem tem "Configurar a conta", com "Transferir super-admin"
      (RPC `transferir_super_admin`, que já existe);
    - **Empresa:** razão social, CNPJ e fuso, com "Editar";
  - **admin e super-admin veem:**
    - **Pendências do mês**, cada uma com o botão que leva à tela que resolve: DAS do mês anterior não
      lançado; alíquota sem atualização há mais de um mês; feriados do ano seguinte para revisar (de
      novembro em diante); papéis da tabela de preços sem valor por hora; fechamento do ponto do mês
      (só se a conta usa o Ponto); exceção de acesso que vence em até 7 dias;
    - **Entraram nos últimos 7 dias:** pessoas ativas que entraram × total (último login, sem gráfico);
    - **Pessoas por perfil:** quantas pessoas em cada perfil e se o perfil vê dado sensível
      (capacidade com `is_sensitive`), mais as exceções ativas;
    - **Acesso:** desligado com login ativo (bloquear); sem acesso há 30 dias ou mais (desativar);
      convite não aceito há mais de 3 dias (reenviar);
    - **Integrações:** Conta Azul, OneDrive e transcrição do Teams, com situação, última
      sincronização e último erro;
    - **Avisos automáticos:** último envio e quantidade na semana de cada aviso; aviso parado há mais
      dias do que deveria fica destacado (indica que o agendamento parou);
    - **Últimas alterações:** quem mudou o quê e quando; alteração de perfil, papel ou exceção leva o
      selo "Permissão".
- Não inclui: horas, projetos, oportunidades, margem e uso por área (dashboards da home); gráfico de
  acessos por semana (o Supabase guarda só o último login); leitura de outras empresas (`/uso`).

## Critérios de aceite

**Cenário 1: o kanban vira painel**

- **Dado** uma conta com todos os itens obrigatórios prontos;
- **Quando** o admin abre Configurações;
- **Então** vê o painel no lugar do kanban;
- **E** "Ver itens" mostra o kanban.

**Cenário 2: volta a faltar**

- **Dado** o painel visível;
- **Quando** um item obrigatório deixa de estar pronto;
- **Então** a Visão geral volta a ser o kanban.

**Cenário 3: só o super-admin vê a conta**

- **Dado** um admin que não é o super-admin;
- **Então** não vê Plano da conta, Quem administra nem Empresa.

**Cenário 4: pendência some ao resolver**

- **Dado** o DAS do mês anterior não lançado;
- **Quando** o DAS é lançado;
- **Então** a pendência sai do painel.

**Cenário 5: acesso**

- **Dado** uma pessoa desligada que ainda tem login ativo;
- **Então** aparece em Acesso com a ação de bloquear;
- **E** convite com menos de 3 dias não aparece.

**Cenário 6: integração com erro**

- **Dado** a transcrição do Teams com erro na última sincronização;
- **Então** aparece "Com erro" com a data e o motivo legível.

**Cenário 7: aviso parado**

- **Dado** um aviso ligado que não sai há mais tempo do que a sua regra prevê;
- **Então** ele fica destacado em Avisos automáticos.

**Cenário 8: alterações**

- **Dado** que alguém mudou um perfil;
- **Então** a alteração aparece com quem, o quê, quando e o selo "Permissão".

## Decisões (refino de 02/12/2026, Victor)

- O painel é da conta, não da operação; operação vai para a home.
- Primeira linha (plano, administradores, empresa) só para o super-admin.
- Adoção só como "entraram nos últimos 7 dias", sem gráfico.
- Convite entra em atenção depois de 3 dias.

## Decisões pendentes

- Nenhuma.

## Contexto técnico (levantado em 01/12/2026)

- **Último login:** `auth.users.last_sign_in_at`, lido por RPC SECURITY DEFINER que confere
  `configuracao:editar` e devolve só contagens e datas do próprio tenant (padrão de
  `platform_tenant_usage()`, ADR-0033). Não há histórico de logins (`auth.audit_log_entries` vazio).
- **Plano:** `tenants.plan`, `trial_ends_at`, `plan_changed_at`; o limite de pessoas só se existir campo.
- **Super-admin:** `tenants.super_admin_user_id`, `eh_super_admin`, `transferir_super_admin` (US-0066).
- **Convites:** `employees.status = 'aguardando_confirmacao'` + `invited_at`; reenvio por
  `resend-employee-invite` (já publicada) via `employeeService.resendInvite`.
- **Desligado com login ativo / desativar:** usar o fluxo que já existe para bloquear acesso; se só
  existir por Edge Function não publicada, o botão leva à ficha da pessoa (deploy pela CLI dá 403).
- **Perfis:** `user_tenant_roles`, `role_capabilities`, `capabilities.is_sensitive`,
  `user_capability_overrides` (com `valid_until`).
- **Pendências:** `das_do_mes`, versões de `financial_settings` (impostos), `company_holidays`
  (`reference_year`), `role_rates` (grade de `lib/configuracoes/gradeDePrecos.ts`),
  `time_tracking_period_locks`.
- **Integrações:** conexão do Conta Azul (ADR-0044), OneDrive do Comercial (ADR-0019),
  `project_online_meetings.last_error`/`last_checked_at` (ADR-0052).
- **Avisos:** registro de execução criado na US-0073 e `lembretes_de_timesheet_enviados`.
- **Alterações:** tabela nova `alteracoes_de_configuracao` (tenant, autor, área, resumo, permissão,
  quando) com triggers nas tabelas de configuração (`financial_settings`, `payroll_profiles`,
  `role_rates`, `company_holidays`, `activity_types`, `cost_centers`, `tenants`, `role_capabilities`,
  `user_tenant_roles`, `user_capability_overrides`, `alertas_da_conta`, `timesheet_reminder_settings`);
  leitura só com `configuracao:editar`, escrita só pelos triggers.
- **Restrições:** leitura só do próprio tenant; sem salário, custo ou valor no painel; sem texto
  explicativo; consultas agregadas no banco; complexidade ≤ 7.
- **Provas esperadas:** cenários 1 a 8 em transação desfeita em produção.
