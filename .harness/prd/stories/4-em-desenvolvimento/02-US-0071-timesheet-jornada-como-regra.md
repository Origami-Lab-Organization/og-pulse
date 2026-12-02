# US-0071 — Jornada como regra do timesheet e alerta de envio fora do esperado

- **Status:** Desenvolvida, aguardando teste do Victor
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

## Decisões tomadas no desenvolvimento

- **"Não enviou" passa a ser "nada enviado na semana".** Antes, `semana_pendente` era "enviado menor
  que o esperado"; com o envio abaixo do esperado permitido, quem enviou 32 de 40 h entra no alerta do
  gestor como "8h abaixo", e não como "não enviou". Pelo mesmo motivo, o lembrete diário da própria
  pessoa para quando ela envia a semana (as horas travadas ela não consegue mais mexer; a história não
  inclui alerta para a própria pessoa).
- **Ligado do alerta "fora do esperado"**, como no protótipo: um interruptor na linha da tolerância;
  sai junto com o alerta de segunda, então só vale com o "Alerta ao gestor do projeto" ligado.
- **Diferença conta quando passa da tolerância** (abaixo: esperado − enviado > tolerância; acima:
  enviado − esperado > tolerância). Tolerância 0 = qualquer diferença.
- O diálogo de envio segue o protótipo e perdeu a frase "Após o envio, os valores ficarão travados…"
  (sem texto explicativo na tela).

## Implementação

Branch `feat/us-0071-jornada`. Migration `20261202110000_jornada_como_regra` (aplicada em produção em
02/12/2026; rollback em `supabase/rollback/20261202110000_jornada_como_regra_rollback.sql`).

- **Banco:** `timesheet_reminder_settings.fora_do_esperado_enabled`, `tolerancia_abaixo_horas` e
  `tolerancia_acima_horas` (padrão 0, não negativas). `alertar_gestores_da_conta` monta, por gestor, quem
  não enviou e quem enviou fora do esperado com a diferença em horas (texto por
  `texto_do_alerta_ao_gestor`; `metadata.fora_do_esperado` com nome e diferença; sem custo); continua uma
  notificação por gestor por semana. RPC `horas_esperadas_na_minha_semana` (só a própria pessoa) para o
  diálogo, sobre `horas_esperadas_na_semana`.
- **Diálogo de envio** (`/my-timesheet` › Enviar semana): "Enviar semana de 23 a 27/11", Projetos,
  Atividades internas, Total e, quando difere, a faixa "8h abaixo do esperado · esperado 40h"; "Enviar
  semana" segue ativo.
- **Configurações › Alertas:** linha "Semana enviada fora do esperado" no cartão Timesheet, com
  "Abaixo de _ h", "Acima de _ h" e o interruptor.
- **Provas** (ensaio em produção numa transação desfeita, Origami, alerta da segunda 07/12 para a semana
  de 30/11, Aline no projeto Lei do Bem Avante):
  - C1/C2 (diálogo): a diferença é `total − esperado` arredondada; 40 h de 40 → sem faixa (conferir na tela).
  - C3: 32 h → gestor recebe "… Fora do esperado na semana de 30/11: Aline Ferreira Almeida 8h abaixo.",
    na mesma notificação de quem não enviou; rodar de novo na semana → 0 novas; 1 notificação do gestor.
  - 44 h → "4h acima".
  - C4: tolerância 2 h: 39 h → Aline fora da lista; 37 h → "3h abaixo".
  - Interruptor desligado, 32 h → Aline fora da lista.
  - C5: feriado da empresa em 04/12 → esperado 32 h; 32 h enviadas → sem diferença.
  - Nada enviado → Aline em "não enviou". `semana_pendente`: sem nada → true; com 8 h → false.
  - RPC: a própria pessoa lê o esperado (32 h com o feriado); outra pessoa → 42501.
