# US-0083 — Grade do timesheet se redesenha sem parar e a aba passa de 400 MB

- **Status:** Pronto (correção no PR #162; Cenário 3 provado no PR #163, mesclado em 02/12/2026)
- **Tipo:** bug
- **Prontidão:** Pronta
- **Épico:** Correções
- **Pedida por / em:** Victor Couto, 02/12/2026 ("vazamento de memória na tela de timesheet, chegando a +400 MB")
- **Relacionadas:** "Nova Timesheet" (commit 5e05f388, 22/07/2026)

## Descrição

**Como** pessoa que deixa a tela de timesheet aberta durante o dia,
**quero** que a aba não consuma CPU e memória sem eu mexer em nada,
**para** o navegador não ficar lento nem a aba chegar a centenas de MB.

### Causa (investigação de 02/12/2026, provada em teste jsdom)

Antes do #162 (código de 5e05f388, 22/07/2026), cada linha da grade semanal entrava num laço de
renderização que nunca parava:

- `WeeklyGridRow` criava `dates` novo a cada render (`weekDays.map(...)`), e o padrão
  `suggestions = {}` (na linha e no `useCellAutosave`) criava um objeto novo a cada render nas linhas
  de atividade.
- No `useCellAutosave`, o efeito dependia de `[dates, entryHours, suggestions, isSuggestedDate]` e
  sempre gravava `hours` e `suggestedDates` novos, o que renderizava a linha de novo.
- Medido: ~5.000 renders/s por linha com o React de produção (8 linhas ≈ 41 mil/s); em
  desenvolvimento, aviso "Maximum update depth exceeded … at WeeklyGridRow" sem parar.
- A cada volta `onRealValuesChange` enfileirava um update no grid; o updater devolvia `prev`, o
  grid não renderizava e a fila crescia presa no hook (~660 mil updates encadeados, quase todo o
  heap, no post-mortem). Daí a aba passar de 400 MB e o Chrome derrubá-la com SIGILL. A leitura
  inicial desta história ("lixo gerado sem trégua, não retenção") foi superada pela medição do
  post-mortem, que vale.
- O mesmo padrão estava na tela do gestor: `TimesheetWeekRow` (`suggestions = {}`,
  `allDailyTotals = {}`) com o mesmo efeito; `TimesheetByEmployee`
  não passa `suggestions`.

Agravante possível, não fonte: `src/lib/analytics.ts:56-57` liga o Session Replay do Amplitude em
100% das sessões (`sampleRate: 1`, decisão da ADR-0030) e o autocapture completo.

## Critérios de aceite

**Cenário 1: grade parada não renderiza**
Dado a tela de timesheet aberta em "Semanas", sem interação
Quando passam 5 segundos
Então cada linha renderiza no máximo poucas vezes (teste de regressão: `onRealValuesChange` no máximo 2 vezes no mount e nenhuma a mais no rerender, com corte em 50 chamadas)
E o console não mostra "Maximum update depth exceeded"

**Cenário 2: tela do gestor**
Dado a timesheet de uma pessoa aberta pelo gestor
Então o mesmo vale para `TimesheetWeekRow`

**Cenário 3: comportamento igual**
Dado lançar, apagar e aceitar sugestão de horas
Então tudo continua gravando como hoje (autosave, sugestões, totais do dia)

## Correção sugerida

- `dates` com `useMemo` sobre `weekDays`; padrões `= {}` trocados por constantes de módulo.
- No efeito de `useCellAutosave`, só gravar `hours`/`suggestedDates` quando o conteúdo mudou.
- `weekDays` memorizado pela string `startDate` (`WeeklyTimesheetGrid.tsx:145-147`,
  `EmployeeTimesheetPage.tsx:92-95`), não por um `Date` novo a cada render.
- O `sampleRate: 1` do Session Replay (`analytics.ts:56`) é decisão da ADR-0030 (item 2), com revisão
  prevista quando entrar o primeiro cliente externo: fica fora do escopo desta US. Se a medição
  apontar o replay como custo relevante, abrir revisão da ADR-0030, que também atualiza
  `.harness/docs/architecture/integrations.md` e `.harness/docs/architecture/overview.md`.

## Como confirmar no navegador

Gerenciador de tarefas do Chrome (Shift+Esc) com a tela parada em "Semanas": CPU da aba alta o tempo
todo; em "Meses" cai para perto de zero. DevTools > Performance monitor: CPU perto de 100% e heap em
dente de serra; DOM e listeners estáveis.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | `src/test/timesheet.autosave-sem-loop.test.tsx › WeeklyGridRow sem suggestions não reporta valores a cada render` |
| 2 | `src/test/timesheet.autosave-sem-loop.test.tsx › TimesheetWeekRow (telas de gestão) sem suggestions estabiliza` |
| 3 | `src/test/timesheet.autosave-cenario-3.test.tsx` (PR #163): lançar, gravar no blur e no debounce, apagar, aceitar sugestão, total do dia sem a sugestão, releitura do servidor e linha com sugestão sem laço |

### Entrega

Corrigido no PR #162 (Lucas Ribeiro, 02/12/2026), com post-mortem em
`.harness/incident-log/2026-12-02-timesheet-memoria-crescente.md`: `dates` memorizado em
`WeeklyGridRow`, `EMPTY_HOURS_BY_DATE` no lugar dos `{}` padrão, e `setHours`/`setSuggestedDates`
só gravam quando o conteúdo muda (em `useCellAutosave` e `TimesheetWeekRow`), com teste de
regressão (`timesheet.autosave-sem-loop.test.tsx`), que prova os Cenários 1 e 2.

O Cenário 3 (lançar, apagar e aceitar sugestão continuam gravando) é provado no PR #163, numa linha
de projeto com sugestão (`trackSuggestions` ligado, `suggestions` preenchida) e o `handleBlur`
gravando: o teste do #162 monta as linhas sem sugestão e não exercita a gravação. O #163 entrou no main
em 02/12/2026. Ficou de fora, sem efeito no laço: memorizar
`weekDays` pela data de início em `WeeklyTimesheetGrid` e `EmployeeTimesheetPage`.

