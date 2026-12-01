# US-0068 — Painel do admin quando a conta fica pronta

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA (refino de 01/12/2026)
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, 30/11/2026, depois do teste da US-0065; protótipo no quadro 4 de
  https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F; decisões em 01/12/2026
- **Depende de:** US-0065 (Visão geral em kanban), US-0071 (horas esperadas)
- **Relacionadas:** ADR-0030 (Amplitude), ADR-0033 (painel `/uso`, só da Origami)
- **Ordem no épico:** 5ª de 5 (73 → 71 → 70 → 67 → 68)

## Descrição

**Como** admin de uma empresa com a conta pronta,
**quero** que a Visão geral das Configurações mostre como o time está usando o Pulse,
**para** agir onde a adoção ou o lançamento de horas está falhando, sem montar relatório.

### Contexto

Na US-0065, a Visão geral é um kanban do mínimo para funcionar. Com tudo pronto, o kanban perde a
função, e a Visão geral passa a mostrar o uso do sistema como um todo pela própria empresa. Só admins
veem (a Visão geral já exige `configuracao:editar`). Não confundir com o `/uso` (ADR-0033), que é da
Origami e lê entre empresas.

### Escopo

- Inclui:
  - a Visão geral vira o painel quando todos os itens obrigatórios estão prontos; volta ao kanban se
    algum faltar; "Ver itens" mostra o kanban a qualquer momento;
  - indicadores: pessoas ativas (e convites não aceitos), horas lançadas na semana × esperadas,
    timesheets enviados na semana, projetos ativos;
  - horas por semana nas últimas 8 semanas × esperadas;
  - uso por área nos últimos 30 dias, derivado do dado: % das pessoas ativas que lançaram ou mexeram
    em Timesheet, Projetos, Prospecção e Orçamentos;
  - "Precisa de atenção": quem não enviou a semana passada (**Lembrar** = notificação no sistema),
    convite não aceito (**Reenviar convite**, pelo fluxo existente), projeto abaixo da meta de margem
    (só para quem tem `financeiro:ler`);
  - últimas alterações de configuração (quem, o quê, quando), a partir de um registro novo.
- Não inclui:
  - Agenda no uso por área: ela lê o Outlook no navegador e não grava no banco (levantado em
    01/12/2026);
  - leitura de outras empresas; exportar ou agendar relatório; e-mail no Lembrar.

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

**Cenário 3: horas batem com a origem**

- **Dado** a semana passada;
- **Então** horas lançadas, esperadas e enviadas batem com as funções da US-0066/US-0071
  (`horas_esperadas_na_semana`, `horas_enviadas_na_semana`).

**Cenário 4: Lembrar**

- **Dado** uma pessoa que não enviou a semana passada;
- **Quando** o admin clica em Lembrar;
- **Então** a pessoa recebe a notificação de timesheet no sino;
- **E** o botão fica como "Lembrado" até o fim do dia.

**Cenário 5: convite**

- **Dado** uma pessoa com convite não aceito;
- **Quando** o admin clica em Reenviar convite;
- **Então** o convite é reenviado pelo fluxo de primeiro acesso existente.

**Cenário 6: margem só com permissão**

- **Dado** um admin sem `financeiro:ler`;
- **Então** o painel não mostra projetos abaixo da meta de margem.

**Cenário 7: alterações de configuração**

- **Dado** que alguém mudou feriados, encargos, Financeiro, preços, perfis, exceções, atividades,
  centros de custo, empresa ou alertas;
- **Então** a alteração aparece no painel com quem, o quê e quando.

## Decisões (refino de 01/12/2026, Victor)

- Uso por área derivado do dado; sem Amplitude.
- Margem só para quem tem `financeiro:ler`.
- Lembrar = notificação no sistema; Reenviar convite reaproveita o fluxo existente.
- Indicadores do protótipo mantidos; horas esperadas = jornada × dias úteis, sem feriados e férias.
- Só admins veem; uso do sistema como um todo.

## Decisões pendentes

- Nenhuma.

## Contexto técnico (levantado em 01/12/2026)

- **Horas:** `horas_esperadas_na_semana` / `horas_enviadas_na_semana` / `eh_dia_util_da_conta` são por
  pessoa e só executáveis por definer. Agregar numa RPC nova SECURITY DEFINER que confere
  `configuracao:editar` e itera as pessoas ativas (padrão de `lembrar_pessoas_da_conta`); `coalesce` no
  esperado (devolve nulo sem dia útil).
- **Uso por área:** Timesheet (`project_timesheets.created_by/updated_by`, `activity_timesheets.employee_id`),
  Projetos (`project_edit_logs.edited_by`), Prospecção (`prospects`, `prospect_activities`,
  `prospect_stage_changes`, `prospect_tasks`), Orçamentos (`budgets.created_by`, `budget_versions`).
- **Convites:** `employees.status = 'aguardando_confirmacao'`; reenvio por `resend-employee-invite`
  (já publicada; exige `pessoa:administrar`) via `employeeService.resendInvite`.
- **Margem:** meta em `financial_settings_at`; margem atual calculada no cliente
  (`useProjectFinancials`/`useProjectHealthData`). Reusar a conta do cliente, só com `financeiro:ler`.
- **Lembrar:** insert em `notifications` (`type 'timesheet_reminder'`), como `lembrar_pessoas_da_conta`.
- **Registro de alterações:** não existe. Tabela nova `alteracoes_de_configuracao` (tenant, autor,
  área, resumo, quando) com triggers nas tabelas de configuração; leitura só com `configuracao:editar`.
- **Restrições:** leitura só do próprio tenant; sem custo, salário ou valor no painel; sem texto
  explicativo; consultas agregadas no banco.
- **Provas esperadas:** cenários 1 a 7; números conferidos contra Timesheets e Projetos.
