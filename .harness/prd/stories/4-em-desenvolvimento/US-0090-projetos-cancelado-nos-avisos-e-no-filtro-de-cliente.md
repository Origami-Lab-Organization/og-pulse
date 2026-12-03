# US-0090 — Projeto cancelado nos avisos de parcela e no filtro de cliente das Análises

- **Status:** Em desenvolvimento
- **Tipo:** correção
- **Prontidão:** PRONTA
- **Módulo:** Financeiro
- **Pipe:** —
- **Épico:** Portfólio de projetos
- **Prioridade:** 6
- **Aprovada por / em:** Victor Couto, 03/12/2026
- **Relacionadas:** US-0088, US-0073, US-0048, ADR-0038

## Descrição

**Como** pessoa do financeiro,
**quero** que os avisos de parcela e o filtro de cliente das Análises sigam a regra do projeto
cancelado,
**para** não receber aviso de NF que nunca vai ser emitida e conseguir filtrar as Análises pelo
cliente de um projeto cancelado há pouco.

### Contexto

Sobras da US-0088, registradas lá como história própria. A regra do projeto cancelado (Victor Couto,
02 e 03/12/2026): a parcela não emitida sai da receita prevista e do saldo em aberto; a NF emitida e
não recebida segue no a receber, porque o cliente deve. "Emitida" é o status da parcela (NF emitida,
enviada ou recebida); a data da NF é a prevista e não prova emissão.

Hoje:

- os avisos de parcela (`avisar_parcelas_da_conta`, US-0073, 20261202100000) não olham o status do
  projeto: avisam "NF a emitir" (no dia e 3 dias antes) e "pagamento previsto" também para parcela
  não emitida de projeto cancelado;
- o filtro de cliente das Análises (`clientService.comProjetoRecente`, US-0048) traz só cliente com
  projeto em andamento ou concluído nos últimos meses. Com a US-0088, o projeto cancelado aparece no
  filtro de projeto das Análises, mas o cliente dele não aparece no filtro de cliente.

## Critérios de aceite

**Cenário 1: sem aviso de NF que não vai sair**

- **Dado** um projeto cancelado com uma parcela não emitida e a data da NF hoje (ou daqui a 3 dias);
- **Quando** rodam os avisos do dia;
- **Então** ninguém recebe "NF a emitir" dessa parcela;
- **E** a parcela de projeto em andamento continua avisando como hoje.

**Cenário 2: o que o cliente deve continua avisando**

- **Dado** um projeto cancelado com uma NF emitida e não recebida, com pagamento previsto para hoje;
- **Quando** rodam os avisos do dia;
- **Então** o aviso de "pagamento previsto" sai, como para qualquer projeto;
- **E** a parcela não emitida desse projeto não gera aviso de pagamento.

**Cenário 3: o cliente do cancelado no filtro das Análises**

- **Dado** um cliente cujo único projeto recente foi cancelado dentro do período de "concluído há
  pouco" do filtro (o mesmo dos concluídos);
- **Quando** abro o filtro de cliente das Análises;
- **Então** o cliente aparece;
- **E** no filtro de cliente do Portfólio ele não aparece, porque o Portfólio não mostra o projeto
  cancelado.

## Contexto técnico

- **Avisos:** migration nova redefinindo `avisar_parcelas_da_conta` com a condição "projeto não
  cancelado, ou parcela emitida (`invoiced`, `sent`, `received`)". A mesma regra de
  `parcelaConta` (`src/lib/projetoCancelado.ts`, US-0088). Versão maior que a da US-0089
  (20261203150000). Compatível com o front: só a função muda. Rollback devolve a definição de
  20261202100000.
- **Filtro de cliente:** `comProjetoRecente` ganha a opção de incluir o cancelado recente
  (`status = 'cancelled'` e `cancelled_at` dentro do mesmo período dos concluídos), ligada só nas
  Análises (`useAnalyticsFilterOptions`); o Portfólio (`PortfolioFilters`) segue sem ela.
- **Provas:** ensaio em produção (BEGIN…ROLLBACK) da função com projeto cancelado e em andamento,
  parcela emitida e não emitida, contando os avisos gravados; testes do filtro nas duas telas.

## Implementação

Partida (catálogo de produção de 03/12/2026): `avisar_parcelas_da_conta` em produção é igual à de
20261202100000 (md5 `1b3576a3…`, sem drift); só o cron a chama (`enviar_alertas_da_conta` →
`rodar_alerta`), nenhum código do front ou do MCP. Em produção há um projeto cancelado (Nuno.io,
10/04/2026), sem parcela pendente com aviso por vir.

A regra é a de `parcelaConta` (`src/lib/projetoCancelado.ts`, US-0088): do projeto cancelado, só a
parcela emitida conta — status `invoiced`, `sent` ou `received`; `pending` e `overdue` são as não
emitidas, e a data da NF é a prevista, não prova emissão.

| Cenário | Como foi feito | Prova |
|---|---|---|
| 1. Sem aviso de NF que não vai sair | `avisar_parcelas_da_conta` ganha uma condição no WHERE: projeto não cancelado, ou parcela emitida. A parcela não emitida do cancelado não entra no "NF a emitir" (no dia e 3 dias antes). Projeto não cancelado: nada muda. | Ensaio 4–9: do cancelado, pendente com NF hoje e em 3 dias → 0 avisos; do em andamento → 6 e 6 (os 6 que recebem o aviso); sem a migration, 4 e 5 falham (6 avisos cada) |
| 2. O que o cliente deve continua avisando | A mesma condição vale para "pagamento previsto": a NF emitida (`invoiced`) e enviada (`sent`) do cancelado avisam; a pendente e a atrasada (`overdue`, não emitida) não. | Ensaio 10–17: do cancelado, `invoiced` e `sent` → 1, `pending` e `overdue` → 0; do em andamento, todas → 1; sem a migration, 10 e 11 falham (1 aviso cada) |
| 3. O cliente do cancelado no filtro das Análises | `clientService.comProjetoRecente(tenantId, { incluirCanceladoRecente })` (tipo `OpcoesDoFiltroDeClientes` em `src/types/client.ts`): com a opção, o `or` ganha `and(status.eq.cancelled,cancelled_at.gte.<desde>)`, o mesmo período dos concluídos (12 meses). Ligada só em `useAnalyticsFilterOptions`; `PortfolioFilters` chama sem ela. | `projeto-cancelado.filtro-de-cliente.test.tsx`: o serviço com e sem a opção (o cancelado de 13 meses fica fora), o hook das Análises traz o cliente do cancelado, o filtro do Portfólio não; os dois casos novos falham com o código anterior. Ensaio 18–23 (consulta equivalente): o cliente só com cancelado de ontem aparece nas Análises e não no Portfólio; o de 13 meses, em nenhum. No dado real, entra 1 cliente nas Análises (ensaio 24) |

**Migration:** `20261203160000_avisos_de_parcela_do_cancelado.sql` (rollback em `supabase/rollback/`,
sem BEGIN/COMMIT). Só a função muda: `CREATE OR REPLACE` com a mesma assinatura e retorno, o corpo de
produção com uma condição a mais; SECURITY DEFINER, `search_path = public` e o REVOKE de
anon/authenticated mantidos (ensaio 25). Nenhuma tabela, coluna ou policy: compatível com o front
antigo e o novo. Não depende da migration da US-0088 (usa só `projects.status`).

**Ensaio em produção** (`supabase/tests/us-0090-avisos-do-cancelado.sql`, BEGIN…ROLLBACK, migration e
rollback colados, avisos rodados por `rodar_alerta` como o cron): **23 de 23** (03/12/2026). Sem o
bloco da migration: **19 de 23** — falham os 4 casos novos (NF hoje e em 3 dias e pagamento da
pendente e da atrasada do cancelado). Ida e volta conferida: o rollback devolve a mesma definição
(md5).

**Verificações:** `tsc` sem erro; `vitest` 110 arquivos, 1181 testes, todos passando; ESLint 0 nas
linhas novas; `vite build` ok.

**Para decidir (fora desta história):**
- "NF a emitir" avisa também a parcela já emitida (`invoiced`, `sent`) com a data da NF hoje ou em 3
  dias, em qualquer projeto — é o comportamento de antes (a função só tira a `received`) e esta
  história o manteve. Recomendação: história própria para avisar "NF a emitir" só da parcela não
  emitida (`pending`, `overdue`).
- Projeto cancelado sem data (`cancelled_at` nulo, legado) não entra no filtro de cliente das Análises,
  porque o período é contado pela data. Hoje não há nenhum em produção; com a US-0088 toda marcação
  grava a data. Recomendação: deixar assim.
