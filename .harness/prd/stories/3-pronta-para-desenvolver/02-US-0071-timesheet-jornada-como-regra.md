# US-0071 — Jornada como regra do timesheet e alerta de envio fora do esperado

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA (refino de 01/12/2026)
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, refino da US-0066 parte 3, 01/12/2026
- **Depende de:** US-0073 (a tolerância mora em Configurações › Alertas)
- **Relacionadas:** US-0066 (lembretes até enviar a semana)
- **Ordem no épico:** 2ª de 5 (73 → 71 → 70 → 67 → 68)

## Descrição

**Como** gestor,
**quero** ser avisado quando uma semana for enviada abaixo ou acima do esperado,
**para** confiar nas horas que entram no custo dos projetos.

### Contexto

Comportamento atual (levantado em 01/12/2026, PROVADO em `WeeklyTimesheetGrid.tsx` e
`TimesheetWeekRow.tsx`): a jornada (`employees.jornada_diaria`, padrão 8h) só orienta. O total do dia
fica verde quando fecha a jornada, amarelo abaixo e vermelho acima; as sugestões fecham a jornada;
acima da jornada pede "Tem certeza?"; o limite rígido é 12h por dia. "Enviar semana" só exige que o
último dia útil da semana tenha passado: envia abaixo do esperado sem aviso, e ninguém é avisado.

### Escopo

- Inclui:
  - no diálogo de envio, quando o total da semana difere do esperado (jornada × dias úteis, sem
    feriados e férias aprovadas — a mesma conta de `horas_esperadas_na_semana`), mostrar quantas horas
    faltam ou sobram; a pessoa confirma e envia;
  - alerta ao gestor do projeto: no alerta de segunda às 9h (US-0066), além de quem não enviou, quem
    enviou a semana anterior abaixo ou acima do esperado, com as horas da diferença;
  - tolerância configurável em Configurações › Alertas (horas por semana, para baixo e para cima);
    padrão 0 = qualquer diferença.
- Não inclui:
  - bloquear o envio ou pedir justificativa;
  - mudar o limite de 12h por dia ou a regra do Ponto eletrônico;
  - alerta para a própria pessoa.

## Critérios de aceite

**Cenário 1: envio abaixo do esperado**

- **Dado** uma pessoa com jornada de 8h numa semana de 5 dias úteis;
- **Quando** envia a semana com 32h;
- **Então** o diálogo de envio mostra "8h abaixo do esperado";
- **E** a pessoa consegue enviar.

**Cenário 2: envio no esperado**

- **Dado** a mesma semana com 40h;
- **Então** o diálogo não mostra diferença.

**Cenário 3: gestor avisado na segunda**

- **Dado** uma semana enviada com diferença maior que a tolerância;
- **Quando** chega a segunda às 9h no fuso da empresa;
- **Então** o gestor do projeto recebe a notificação com a pessoa e a diferença em horas;
- **E** recebe uma notificação só por semana, junto com quem não enviou.

**Cenário 4: tolerância**

- **Dado** tolerância de 2h configurada em Alertas;
- **Quando** a semana é enviada com 1h a menos;
- **Então** o gestor não é avisado.

**Cenário 5: feriado e férias**

- **Dado** uma semana com um feriado da empresa;
- **Então** o esperado é jornada × 4 dias.

## Decisões (refino de 01/12/2026, Victor)

- Envio abaixo do esperado: permite, com aviso no diálogo.
- Alerta para o gestor do projeto, junto do alerta de segunda.
- Qualquer diferença conta, com tolerância configurável em Configurações › Alertas.

## Decisões pendentes

- Nenhuma.

## Contexto técnico

- **Reuso:** `horas_esperadas_na_semana`, `horas_enviadas_na_semana`, `alertar_gestores_da_conta`
  (migration `20261201170000_padroes_da_rotina.sql`); `SubmitAllProjectsDialog`.
- **Banco:** tolerância em `timesheet_reminder_settings` (colunas novas, padrão 0); o alerta de
  segunda passa a incluir a diferença.
- **Restrições:** horas de outra pessoa só para quem gere o projeto (RLS atual); sem custo na
  notificação; complexidade ≤ 7.
- **Provas esperadas:** cenários 1 a 5; função do alerta ensaiada em transação desfeita.
