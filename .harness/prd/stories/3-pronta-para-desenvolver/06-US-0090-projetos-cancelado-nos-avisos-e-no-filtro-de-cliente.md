# US-0090 — Projeto cancelado nos avisos de parcela e no filtro de cliente das Análises

- **Status:** Pronta para desenvolver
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
