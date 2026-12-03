# US-0088 — Projeto cancelado conta nos números até o cancelamento

- **Status:** Pronta para desenvolver
- **Tipo:** correção
- **Prontidão:** PRONTA
- **Épico:** Portfólio de projetos
- **Prioridade:** 4
- **Aprovada por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0085, US-0035, ADR-0038

## Descrição

**Como** dono da conta,
**quero** que o projeto cancelado continue contando nos números com o que aconteceu até o
cancelamento,
**para** os custos, as horas e a receita recebida do ano não sumirem quando um cliente cancela um
projeto em andamento.

### Contexto

Regra do Victor Couto (02/12/2026), ao aprovar a US-0085: projeto só existe Cancelado. O status tem
efeito de arquivado: não aparece no portfólio ativo, mas conta para custos, horas, alocações e
receitas recebidas. Acontece quando o cliente cancela um projeto em andamento; o que ficou
registrado até o cancelamento permanece. Cancelar pede o motivo confirmado.

Hoje as Análises tiram o projeto cancelado de todos os números:

- `useRevenueAnalytics.ts:97` e `useAnalyticsData.ts:91`: `.neq('status', 'cancelled')`;
- `useAnalyticsData.ts:428` e `:433`: `.not('status', 'in', '("cancelled","archived")')`
  (`archived` não existe no enum).

A US-0085 passou a cancelar o projeto com lançamento no lugar de excluí-lo ("Arquivar"), então o
efeito aparece mais: um projeto com parcelas recebidas cancelado some da receita do ano.

## Critérios de aceite

**Cenário 1: o realizado do cancelado conta**

- **Dado** um projeto cancelado, com horas lançadas, custos pagos e parcelas recebidas antes do
  cancelamento;
- **Quando** abro as Análises (receita, custos, margem, horas, custo por centro de custo);
- **Então** as horas, os custos realizados e as parcelas recebidas dele entram nos números do
  período em que aconteceram.

**Cenário 2: o que não aconteceu não conta**

- **Dado** o mesmo projeto;
- **Então** a receita prevista que não foi recebida (parcelas em aberto, valor do contrato a
  realizar) e o custo planejado a partir do cancelamento não entram em previsão, forecast nem
  metas.

**Cenário 3: alocações até o cancelamento**

- **Dado** pessoas alocadas no projeto cancelado (ex.: 80 h/mês, cancelado em 17/12);
- **Então** no custo do projeto contam só as horas e os custos lançados até a data do
  cancelamento: a alocação planejada não vira custo;
- **E** a equipe é desalocada a partir da data do cancelamento: no mês do cancelamento, a ocupação
  conta a alocação proporcional aos dias corridos até `projects.cancelled_at` (80 h × 17/31 ≈ 44 h);
  nos meses seguintes, nada (`project_role_allocations` e `project_member_months` guardam hora por
  mês, sem dia: a proporção é calculada na leitura);
- **E** a partir do cancelamento a pessoa fica livre para outra alocação.

**Cenário 4: fora do portfólio ativo**

- **Então** o projeto cancelado não aparece no portfólio ativo nem nas listas de lançamento de
  horas, como hoje.

## Decisões (Victor Couto, 02/12/2026)

- Parcela não recebida e alocação depois do cancelamento não contam (Cenários 2 e 3), leitura da
  regra "o que ficou registrado até o cancelamento permanece", confirmada.
- O botão que cancela o projeto com lançamento se chama "Marcar como cancelado" (US-0085).
- Alocação no mês do cancelamento (Victor Couto, 03/12/2026): "conta apenas os custos e horas
  lançadas até a data de cancelamento e desaloca equipe a partir da data de cancelamento". A
  ocupação do mês é proporcional aos dias até o cancelamento (Cenário 3).

## Contexto técnico

- Inventário antes de mudar: todos os filtros por `status` de projeto nas Análises (hooks acima),
  nas funções SQL de relatório (P&L, custo por centro, horas por pessoa) e no MCP (`apps/`).
  Comando de partida: `git grep -n "cancelled" -- src supabase/migrations apps`.
- Data do cancelamento: `projects.cancelled_at`.
- **Provas:** testes das regras por período (realizado antes do cancelamento entra; previsto não);
  ensaio em produção comparando os totais das Análises antes e depois para um projeto cancelado.
