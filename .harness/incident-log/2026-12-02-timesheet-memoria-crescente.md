# Memória da aba crescendo sem parar na Timesheet — 02/12/2026

## Sintoma

Com `/my-timesheet` aberta, sem ninguém mexer, a memória da aba crescia o tempo todo (cerca de
1,2 MB/s no DevTools). Depois de um tempo o Chrome derrubava a aba com **SIGILL**, que é como ele
mostra o crash do V8 quando a memória da aba acaba. Uma CPU também ficava ocupada o tempo todo.

## Causa

Um loop de `useEffect` nas linhas da grade, presente desde a Nova Timesheet (`5e05f388`, 22/07/2026):

1. `WeeklyGridRow` montava `dates = weekDays.map(...)` a cada render, e o default
   `suggestions = {}` (na linha e no `useCellAutosave`) também criava um objeto novo a cada render.
   As linhas de Atividades internas não recebem `suggestions`.
2. Os dois são dependências do effect que reconcilia as células, e esse effect sempre chamava
   `setHours` com um objeto novo. O ciclo render → effect → `setHours` → render não terminava.
3. A cada volta, `onRealValuesChange` avisava o grid. O updater do grid devolvia `prev` (o valor não
   tinha mudado), e o React não re-renderizava o grid, mas **guardava o update na fila do hook**
   até o próximo render dele. Como o grid ficava parado, a fila só crescia.

O heap timeline mostrou cerca de 660 mil updates `{action, next}` encadeados, quase todo o heap.
Em produção o React não avisa sobre loop de effects; o aviso "Maximum update depth" só aparece em
desenvolvimento.

A linha antiga `TimesheetWeekRow` (Timesheet por funcionário e por projeto, nas telas de gestão)
tinha o mesmo padrão: `suggestions = {}` como default e nenhum chamador passando `suggestions`.

## Correção

- `src/lib/timesheet/horasPorData.ts`: `EMPTY_HOURS_BY_DATE` (registro vazio congelado, com
  referência estável), `sameHours` e `sameDateSet`.
- `WeeklyGridRow`: `dates` com `useMemo`; default de `suggestions` estável.
- `useCellAutosave` e `TimesheetWeekRow`: default estável e `setHours`/`setSuggestedDates` mantêm a
  referência quando o conteúdo é igual. Assim, uma dependência instável no futuro não volta a
  gerar loop.
- `WeeklyTimesheetGrid`: `entryHoursByRow[rowId] ?? EMPTY_HOURS_BY_DATE` no lugar de `?? {}`.
- Teste `src/test/timesheet.autosave-sem-loop.test.tsx`: com o código antigo, 5 testes falham
  (sem o limite de renders, o processo do Vitest morria com *JavaScript heap out of memory*, o
  mesmo crash da aba); com a correção, os 8 passam.

## Lição

Em componente com effect que chama `setState`, toda dependência precisa ter referência estável:
nada de `[]`/`{}` como default de prop, nem `.map()` solto no corpo. E o `setState` desse effect deve
devolver o estado atual quando o conteúdo não mudou. Esse loop não dá erro nem aviso em produção:
aparece só como memória e CPU subindo.
