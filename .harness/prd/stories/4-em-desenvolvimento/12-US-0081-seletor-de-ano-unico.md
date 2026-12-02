# US-0081 — Seletor de ano único

- **Status:** Em desenvolvimento (implementada em 02/12/2026; aguarda o teste local do Victor)
- **Tipo:** técnica
- **Prontidão:** PRONTA
- **Épico:** Padrão de botões (`.harness/patterns/botoes.md`)
- **Prioridade:** 12 na pasta de desenvolvimento
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Aprovada por / em:** Victor Couto, 02/12/2026 (decisão em conversa, revista no mesmo dia: só a
  lista, do primeiro ano com dado até o atual + 3)
- **Relacionadas:** US-0078 (Feriados no calendário), US-0080 (padrão de botões), US-0069 (barra da
  lista), US-0072 (Guias do DAS), US-0036 (Metas do portfólio)

## Descrição

**Como** pessoa que usa o Pulse,
**quero** escolher o ano sempre do mesmo jeito, em qualquer tela,
**para** não ter de aprender um controle diferente em cada lugar e ver de uma vez os anos que existem.

### Contexto

Cada tela escolhia o ano de um jeito: setas com "Ano atual" na Alocação, setas pequenas no
Timesheet mensal e no Meu Time, um controle segmentado com dois anos em Feriados, `Select` com três
anos fixos nas Metas do portfólio, `Select` do primeiro DAS até o atual nas Guias do DAS e um
`Select` de 2023 até o atual no Portfólio. Os limites também mudavam: uns andavam sem fim, outros
paravam em anos fixos.

A mudança é uma peça só, o `SeletorDeAno`: um `Select` com o ano, que abre a lista dos anos, com a
mesma regra de intervalo em todas as telas.

### Escopo

- Inclui: o componente `SeletorDeAno` e a regra `intervaloDeAnos`; a troca em Feriados, Metas do
  portfólio, Guias do DAS, Timesheet mensal, Alocação, Meu Time e Portfólio; a saída do
  `YearNavigator`; a seção "Seletor de ano" em `.harness/patterns/botoes.md`.
- Não inclui: o orçamento (`BudgetForm`, `BudgetDetail`, `components/budgets`, `lib/budget`), que é
  de outra frente; o ano do formulário "Cliente antes do Pulse" (`AntesDoPulseDialog`), que é um
  campo de cadastro, não a escolha do ano que a tela mostra.

## Critérios de aceite

**Cenário 1: só a lista**

- **Dado** uma tela com seletor de ano;
- **Quando** ela abre;
- **Então** o ano mostrado é o atual, num `Select` na altura da barra (`h-9`), com nome acessível;
- **E** não há setas ‹ › nem o item "Ano atual".

**Cenário 2: os anos da lista**

- **Dado** o seletor aberto;
- **Então** a lista vai do atual + 3 até o primeiro ano com dado da tela (ou até o atual, sem dado),
  do mais recente para trás, com o ano mostrado marcado;
- **E** se a tela tem dado depois do atual + 3, a lista começa no último ano com dado.

**Cenário 3: escolher um ano muda os dados**

- **Dado** o seletor aberto;
- **Quando** a pessoa escolhe um ano (clique, ou setas e Enter);
- **Então** a tela passa a mostrar os dados daquele ano;
- **E** Esc fecha a lista sem mudar o ano.

**Cenário 4: com alteração pendente**

- **Dado** que há uma alteração não salva na tela (Metas do portfólio);
- **Então** o seletor fica desativado até salvar ou descartar.

## Decisões (Victor Couto, 02/12/2026)

- **Um seletor só para o sistema todo.**
- **Só a lista (drop), sem setas** e sem o item "Ano atual": a lista toda já está à vista. (A primeira
  versão, do mesmo dia, tinha setas + lista e um limite por tela; foi revista antes do teste.)
- **Anos: do primeiro ano com dado (ou do atual, sem dado) até o atual + 3, igual em todas as
  telas.** As regras de limite por tela saíram. Se a tela já tem dado depois do atual + 3 (ex.:
  alocação planejada mais longe), o máximo passa a ser o último ano com dado.

| Tela | Mínimo (primeiro ano com dado, ou o atual) | Máximo |
|---|---|---|
| Feriados e folgas (`HolidaysSettingsForm`) | feriado móvel ou pontual mais antigo | atual + 3, ou o último ano com feriado |
| Metas do portfólio (`PortfolioGoalsForm`) | primeira meta gravada | atual + 3, ou a última meta |
| Guias do DAS (`GuiasDoDas`) | primeiro DAS lançado | atual + 3 |
| Timesheet mensal (`MonthlyTimesheetView`) | primeira hora lançada ou planejada da pessoa | atual + 3, ou o último mês planejado |
| Alocação (`Timesheets`) | início do projeto mais antigo ou primeira atividade interna | atual + 3, ou o fim do último projeto / a última atividade |
| Meu Time (`MinhaEquipeAlocacaoPage`) | igual à Alocação (é planejamento de capacidade) | igual à Alocação |
| Portfólio (`PortfolioFilters`) | início do projeto mais antigo | atual + 3, ou o fim do último projeto |

Decisões de implementação, dentro do que foi decidido:

- **A lista é um `Select`** (Radix): teclado (setas, Enter, Esc), foco e marcação do ano mostrado
  vêm prontos. O ano aparece sempre no gatilho, mesmo fora do intervalo.
- **"Último ano com dado" da alocação** é o fim (`end_date`) do projeto que termina por último e o
  último ano em `activity_employee_months`; projeto contínuo, sem fim, não alarga o máximo. Cada
  extremo é uma consulta de uma linha (`anosComDadoService`).
- **Portfólio** entrou porque a busca de seletores de ano o achou; vale a mesma regra. Antes a lista
  ia de 2023 até o atual.
- **Feriados:** o fixo vale todo ano e não marca começo nem fim; contam o móvel e o pontual.

## Pontos em aberto

### Hipóteses para validar

- Atual + 3 basta para quem planeja; se faltar, a regra muda num lugar só (`ANOS_A_FRENTE`).

## Contexto técnico

- **Objetivo observável:** toda tela escolhe o ano pelo mesmo `Select`, com os mesmos anos.
- **Comportamento atual:** PROVADO — seis jeitos diferentes, listados no Contexto.
- **Comportamento esperado:** os cenários acima.
- **Superfícies conhecidas:** `src/components/layout/SeletorDeAno.tsx`, `src/lib/layout/seletorDeAno.ts`,
  `src/types/layout.ts`, `src/services/anosComDadoService.ts`, `src/hooks/useAnosComDado.ts`,
  `usePortfolioGoals.useAnosDasMetas`, `feriadosDoAno.anosComFeriado` e as telas da tabela.
- **Restrições e padrões aplicáveis:** só tokens do tema; sem texto explicativo; complexidade ≤ 7;
  props em `src/types` — fonte: `.harness/boundaries.md`, `.harness/patterns/botoes.md`.
- **Riscos para investigar:** nenhum no banco (sem migration, só leituras sob a RLS que já existe).
- **Fora do escopo:** o orçamento; o `AntesDoPulseDialog`.

## Implementação

**Banco:** nenhuma migration.

**Front:**

- `src/components/layout/SeletorDeAno.tsx`: o `Select` do ano (`h-9`, `rotuloAcessivel`, `desativado`);
- `src/lib/layout/seletorDeAno.ts`: `intervaloDeAnos`, `anosDoIntervalo`, `anoMaisAntigo`,
  `anoMaisRecente`, `ANOS_A_FRENTE = 3`;
- `src/services/anosComDadoService.ts` e `src/hooks/useAnosComDado.ts`: `useAnosDaAlocacao` e
  `useAnosDosProjetos`; `useAnosDasMetas` em `src/hooks/usePortfolioGoals.ts`;
- telas: `HolidaysSettingsForm` (sai o controle segmentado; `anosDoCalendario` dá lugar a
  `anosComFeriado`), `PortfolioGoalsForm` (sai o `YEARS` fixo), `GuiasDoDas` (sai `anosDasGuias`),
  `MonthlyTimesheetView`, `Timesheets`, `MinhaEquipeAlocacaoPage` (saem as setas e os limites
  fixos de 3 anos) e `PortfolioFilters`;
- removido: `src/components/timesheets/YearNavigator.tsx`.

**Testes:**

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | `src/test/seletor-de-ano.test.tsx › é só a lista: nome acessível, altura da barra, o ano à vista e nenhuma seta`; `guias-do-das.seletor-de-ano.integracao › abre no ano atual, só com a lista (sem setas)…`; `e2e/feriados-calendario.spec.ts › seletor de ano (US-0081)…` |
| 2 | `seletor-de-ano.test.tsx › intervaloDeAnos` (do primeiro ano com dado até o atual + 3; sem dado; dado depois de + 3) e `a lista mostra só o intervalo…`; `feriados.calendario.integracao › trocar de ano pela lista…` (2030…2027); `guias-do-das.seletor-de-ano.integracao › a lista vai do primeiro ano com DAS até o atual + 3…`; `configuracoes.financeiro › ano das metas no SeletorDeAno…`; `configuracoes.telas-padrao › Feriados › um ano por vez…`; `configuracoes.padrao › o seletor de ano vai do primeiro ao último ano com feriado datado…`; e2e (lista até atual + 3) |
| 3 | `seletor-de-ano.test.tsx › escolher um ano na lista muda o valor` e `teclado: setas navegam na lista, Enter escolhe e Esc fecha sem mudar`; `feriados.calendario.integracao › trocar de ano pela lista refaz o calendário…`; `guias-do-das.seletor-de-ano.integracao › escolher outro ano na lista muda as guias mostradas`; e2e (↑ e Enter refazem o calendário) |
| 4 | `seletor-de-ano.test.tsx › desativado trava a lista`; `configuracoes.financeiro › ano das metas no SeletorDeAno…` (travado com alteração pendente) |

- **Commits / PR:** branch `feat/us-0081-seletor-de-ano` (sobre `feat/us-0080-botoes-risco`); PR a
  abrir pelo fluxo do time.
- **Implantada em:** —
