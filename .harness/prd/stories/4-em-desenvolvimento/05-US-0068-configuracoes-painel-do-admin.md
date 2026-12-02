# US-0068 — Painel da conta para o admin e o super-admin

- **Status:** Em desenvolvimento (implementada em 02/12/2026; aguarda o teste local do Victor)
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

## Decisões tomadas no desenvolvimento

Tomadas sem consulta, pela regra "a mais conservadora e fiel à história" (02/12/2026):

- **Plano da conta:** o banco não tem limite de pessoas nem data de renovação. O cartão mostra as
  pessoas ativas sem barra de limite, "Fim do teste" no plano em teste e "Ativo desde"
  (`plan_changed_at`) no plano ativo.
- **Quem administra:** a pílula de cada pessoa é o nome do perfil dela; o super-admin leva
  "Super-admin".
- **Pendências:**
  - DAS: só no Simples Nacional e para conta criada antes do mês corrente; vencimento no dia 20;
  - alíquota: a última versão do Financeiro com impostos acima de zero foi criada ou alterada há
    mais de um mês;
  - feriados do ano seguinte: de novembro em diante, até alguém mexer em Feriados (o registro de
    alterações diz) ou cadastrar um feriado próprio daquele ano;
  - preços: linhas ativas da tabela (papel × senioridade) com valor por hora zero ou vazio;
  - ponto: o mês anterior teve marcação e não foi fechado;
  - exceções: vencem em até 7 dias.
- **Acesso:**
  - "desligado com login ativo" é quem está como `desligado`, ou `em_desligamento` com a data de
    desligamento já passada, e tem usuário não bloqueado no Supabase;
  - **"Bloquear acesso" leva à ficha da pessoa.** O bloqueio que existe (`employeeService.block`)
    troca o status para `bloqueado` e apagaria o `desligado`, que folha e análises usam;
  - "Desativar" (sem entrar há 30 dias ou mais) usa esse bloqueio, com confirmação, e só aparece
    para quem tem `pessoa:editar`. O super-admin e quem está na tela não entram na lista;
  - convite: `invited_at`, ou a criação do cadastro quando não houver.
- **Avisos automáticos:**
  - "parado" nos diários (NF, pagamento, ponto) olha os crons de anteontem e ontem (UTC, como os
    crons): parcela com NF no dia ou em 3 dias, ou pagamento previsto, ainda não recebida;
  - o cron do ponto atualiza o lembrete em aberto em vez de criar outro. Ele só fica destacado com
    ajuste pendente há 5 dias ou mais e nenhum lembrete em aberto;
  - timesheet: só a partir da sexta 04/12/2026 (os lembretes começaram em 30/11), com o lembrete à
    pessoa ligado e havendo alguém com jornada;
  - "Empresa para retomar" e "Mudança em empresa acompanhada" nunca ficam destacados: não há regra
    para saber se deveriam ter saído;
  - "Desligado" só aparece no timesheet, o único que se liga e desliga por conta sem a US-0073.
- **Últimas alterações:**
  - mudança sem usuário (cron, service role, cadastro da conta) não entra;
  - a transferência de super-admin também leva o selo "Permissão";
  - o gatilho em `alertas_da_conta` só é criado se a tabela já existir (ela nasce na US-0073; em
    produção já existe).
- **Integrações:**
  - o OneDrive mostra a última pasta do caminho;
  - o Conta Azul com status `reconectar` aparece como "Reconectar".

## Implementação

**Banco:** migration `supabase/migrations/20261202180000_painel_da_conta.sql`, aplicada em produção
em 02/12/2026 e registrada em `supabase_migrations.schema_migrations`. O rollback está em
`supabase/rollback/20261202180000_painel_da_conta_rollback.sql`.

- `alteracoes_de_configuracao`, com RLS: SELECT com `configuracao:editar`, sem escrita pela API.
- O gatilho `trg_alteracao_de_configuracao` (AFTER, por linha, definer) está nas 12 tabelas da
  história; em `tenants`, só no UPDATE. Ele ignora mudança sem `auth.uid()` e mudança só de
  `updated_at`. Um erro no registro vira `RAISE WARNING`.
- RPCs `painel_da_conta(tenant)`, que exige `configuracao:editar`, e
  `painel_da_conta_do_super_admin(tenant)`, só do super-admin. As duas são definer, com
  `assert_tenant_access`, `search_path = public` e funções internas revogadas de
  `PUBLIC`/`anon`/`authenticated`.

**Front:**

- `src/pages/ConfiguracoesVisaoGeral.tsx`: com a conta pronta, mostra o painel e "Ver itens · N de
  N"; o kanban tem "Ver painel";
- `src/components/configuracoes/painel/`: `PainelDaConta`, `PrimeiraLinhaDoSuperAdmin`,
  `CartoesDeAcesso`, `CartoesDaRotina`, `BlocosDoPainel`;
- `src/hooks/usePainelDaConta.ts`;
- `src/services/painelDaContaService.ts`;
- `src/lib/configuracoes/painelDaConta.ts`: os textos das linhas;
- `src/types/painelDaConta.ts`.

**Provas** (em produção, numa transação desfeita, conta Origami):

- Cenário 3: o super-admin recebe o plano (`active`, 11 pessoas, 5 administradores, ele primeiro).
  O admin comum recebe `42501` ("Só o super-admin vê o plano…"), mas vê o painel. Uma pessoa sem
  `configuracao:editar` recebe `42501` no painel e lê 0 alterações.
- Cenário 4: com "DAS de novembro" pendente, um lançamento do DAS de 11/2026 tira a pendência; fica
  só "feriados de 2027".
- Cenário 5: 8 desligados com login ativo (o mais recente desde 14/10/2026). O convite de 1 dia não
  aparece; o de 5 dias aparece.
- Cenário 6: uma reunião do Teams com `last_error` devolve o erro legível e a data da verificação.
- Cenário 7: um pagamento previsto para ontem, sem envio desde 26/05, deixa "pagamento" com
  `parado = true`. NF, ponto e timesheet ficam `false`.
- Cenário 8: o super-admin tira "Ver margem" do Gerente. O admin comum lê "Perfis · Gerente deixou
  de poder: Ver margem", com o autor Victor Couto e `permissao = true`. O insert direto pelo usuário
  é negado com `42501`.
- Um UPDATE em `cost_centers` com o gatilho grava 1 linha e o registro ("Centro de custo … alterado").
  Com o registro forçado a falhar (CHECK falso), o UPDATE grava 1 linha do mesmo jeito.
- Nenhuma função interna é executável por `authenticated`, e os gatilhos estão nas 12 tabelas.

**Verificação:**

- `npx tsc --noEmit -p tsconfig.app.json` não tem erro novo. Restam os 15 de `src/test/*` e
  `JornadaConfiguracoes`, mais o `pdfjs-dist` de `leituraDoDas.ts`, que falta no `node_modules` da
  pasta principal;
- `npx eslint` nos arquivos tocados passa sem erro;
- testes automatizados estão desativados nesta rodada.

**Pendente:**

- Quando a US-0073 entrar, ler `alertas_da_conta` para "Desligado" e o horário dos outros avisos.
- O destaque de "parado" dos avisos de Prospecção ainda não tem regra.
