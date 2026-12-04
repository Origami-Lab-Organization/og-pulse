# US-0097 — Horas não lançadas do projeto cancelado contam até a data do cancelamento

- **Status:** Pronto (conferido pelo Victor na 8080 em 04/12/2026)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Projetos
- **Pipe:** Projetos
- **Épico:** Portfólio de Projetos (continuação da 5.1)
- **Prioridade:** 1
- **Aprovada por / em:** Victor Couto, 04/12/2026
- **Relacionadas:** US-0095, US-0088, US-0030

## Descrição

**Como** GP ou admin,
**quero** que as horas não lançadas de um projeto cancelado sejam cobradas até a data do
cancelamento,
**para** não perder a cobrança das horas que a equipe trabalhou antes de o projeto parar.

### Contexto

- A análise de horas não lançadas (`/analises/horas-nao-lancadas`, `unloggedHoursService.ts`)
  para de pedir hora de um projeto no dia em que ele termina (`fimDoProjeto`).
- Para o projeto concluído, o fim é a data de conclusão. Para o cancelado, a análise não lê a data
  do cancelamento: ele conta como encerrado desde sempre (`SEMPRE_ENCERRADO`). Com isso, as horas
  planejadas e não lançadas antes do cancelamento somem da análise.
- O lançamento já aceita hora no cancelado até a data do cancelamento (US-0088, US-0095). A análise
  é a única parte que ainda não segue essa regra.
- Decisão do Victor Couto em 04/12/2026, no fechamento da US-0095: virar uma história pequena à
  parte.

### Escopo

- **Inclui:** o fim do projeto cancelado, na análise de horas não lançadas, passa a ser a data do
  cancelamento; no mês em que termina, concluído ou cancelado, o projeto aparece e cobra até a
  data do fim (decisão 2).
- **Não inclui:** os lembretes semanais (Edge Functions de timesheet). Eles cobram só a semana
  pendente e deixam de cobrar o cancelado, como já fazem hoje.

## Critérios de aceite

**Cenário 1: o cancelado cobra até a data**

- **Dado** um projeto cancelado em 20/11, com uma pessoa planejada nele em novembro;
- **Quando** o GP abre a análise de horas não lançadas de novembro;
- **Então** as horas planejadas de 1º a 20/11 que não foram lançadas aparecem como devidas
  naquele projeto;
- **E** em outubro o projeto aparece inteiro;
- **E** de dezembro em diante o projeto não aparece mais.

**Cenário 2: o mesmo dia do lançamento**

- **Dado** o projeto cancelado;
- **Quando** a análise corta as horas devidas;
- **Então** o último dia cobrado é o mesmo último dia em que o lançamento aceita hora no projeto.

**Cenário 3: o concluído segue a mesma regra**

- **Dado** um projeto concluído;
- **Quando** a análise roda;
- **Então** no mês da conclusão ele aparece e cobra só até a data de conclusão (antes sumia do
  mês inteiro); sem a data, continua como encerrado desde sempre.

**Cenário 4: desfazer o cancelamento**

- **Dado** um projeto cujo cancelamento foi desfeito pelo admin;
- **Quando** a análise roda;
- **Então** ele volta a pedir hora como um projeto em andamento.

## Decisões (Victor Couto)

1. (04/12/2026) As horas não lançadas do cancelado são cobradas até a data do cancelamento, numa
   história à parte da US-0095.
2. (04/12/2026) No mês em que o projeto termina, concluído ou cancelado, ele aparece na visão por
   projeto e cobra só até a data do fim. Até aqui, o concluído sumia do mês da conclusão
   (regra de 21/09/2026).

## Pontos em aberto

### Decisões pendentes

- Nenhuma.

### Hipóteses para validar

- Nenhuma.

### Provocações para produto

- Nenhuma.

## Contexto técnico

- **Comportamento atual:** PROVADO em 04/12/2026. `buscarFimDosProjetos` em
  `src/services/unloggedHoursService.ts` lê só `completed_date` e devolve `1900-01-01` para o
  cancelado.
- **Superfície:** o serviço, a regra `fimDoProjetoEncerrado` (`src/lib/unloggedHours.ts`) e o
  filtro da visão por projeto (`pivotarPorFrente`, `src/hooks/useUnloggedHours.ts`). Sem
  migration.
- **Restrições:**
  - a mesma regra de dia da função do banco que aceita o lançamento no cancelado
    (`lancamento_conta_no_cancelado`, US-0088): conta até o dia de `cancelled_at` em
    America/Sao_Paulo, inclusive (PROVADO em 04/12/2026 na migration 20261203140000);
  - complexidade ≤ 7.
- **Provas esperadas:** teste da análise com projeto cancelado no meio do mês, concluído e
  cancelamento desfeito.

## Implementação

> Preenchido ao implantar. Todo cenário aponta para a prova.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | `src/test/us-0097.horas-do-encerrado.test.ts` (cancelado em 20/11: novembro até 20/11, outubro inteiro, dezembro fora) |
| 2 | mesmo teste (dia do cancelamento em São Paulo, inclusive às 22h) |
| 3 | mesmo teste (concluído em 05/11 cobra até 05/11; sem data fica fora) |
| 4 | mesmo teste (fora da lista de encerrados cobra o mês inteiro) |
