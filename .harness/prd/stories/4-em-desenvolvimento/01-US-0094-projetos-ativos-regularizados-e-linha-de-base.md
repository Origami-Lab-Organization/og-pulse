# US-0094 — Ativos do Portfólio de Projetos regularizados, com a linha de base de quem não tem orçamento

- **Status:** Em desenvolvimento
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Projetos
- **Pipe:** Projetos
- **Épico:** Portfólio de Projetos (épico 5 de 25/11, item 5.2)
- **Prioridade:** 1
- **Aprovada por / em:** Victor Couto, 03/12/2026 (desenvolver depois da US-0093)
- **Relacionadas:** US-0039, US-0046, US-0052, US-0091, US-0093

## Descrição

**Como** GP ou admin,
**quero** que os projetos ativos do Portfólio de Projetos estejam no catálogo novo, e que o projeto
sem orçamento tenha uma linha de base,
**para** comparar o realizado com alguma coisa em todo projeto, com ou sem orçamento.

### Contexto

Os projetos ativos da Origami em produção em 03/12/2026 são 13:

- **Portfólio de Projetos (5):**
  - Consultoria 99, com orçamento;
  - Inteligência de Negócio – Injepol, **sem orçamento e sem planejamento**, já em Entrega de Valor;
  - Plataforma Bry – Discovery, com orçamento;
  - Prumo Obras – Fase 3, com orçamento;
  - Clube de Benefícios, com orçamento, ainda na linha **Ventures**, que foi desativada.
- **Fora deste portfólio (8):**
  - Fomento (6): Compete Minas, Lei do Bem Avante, Bry, Prumo e Syngularid, e a Subvenção da FINEP;
  - Governo (1): Projeto Fator S;
  - produto interno (1): Origami Pulse.

Projeto sem orçamento não compara com nada. A decisão de 24/11/2026 é que ele não ganha orçamento:
o planejado vira a linha de base, e vale o planejado × realizado.

### Escopo

- **Inclui:**
  - o de-para do Clube de Benefícios para o catálogo novo;
  - a marca "sem orçamento";
  - a linha de base do projeto sem orçamento, fixada ao concluir o Planejamento;
  - a pendência de quem está sem linha de base.
- **Não inclui:**
  - os projetos de Fomento (épico 6);
  - o Fator S (Portfólio de Governo);
  - o Origami Pulse (épico 7);
  - a situação única do projeto (5.1). O status `planning` em todos os ativos e a Bry Discovery na
    fase Concluído com status em Planejamento são da 5.1.

## Critérios de aceite

**Cenário 1: o Clube de Benefícios entra no catálogo novo**

- **Dado** o Clube de Benefícios na linha Ventures;
- **Quando** a história entra no ar;
- **Então** ele passa para Projetos › Dev. de Software;
- **E** o orçamento dele não muda.

**Cenário 2: o projeto sem orçamento leva a marca**

- **Dado** um projeto ativo sem orçamento;
- **Quando** alguém o vê no Portfólio ou abre o projeto;
- **Então** o card e o cabeçalho mostram "Sem orçamento";
- **E** onde o projeto com orçamento compara com o orçado, este compara com a linha de base.

**Cenário 3: concluir o Planejamento fixa a linha de base**

- **Dado** um projeto sem orçamento em Planejamento;
- **Quando** o GP conclui o Planejamento;
- **Então** o planejado daquele momento vira a linha de base: horas por papel e mês, custos e
  receita prevista;
- **E** a linha de base não muda quando o planejado muda depois.

**Cenário 4: quem já está em Entrega de Valor**

- **Dado** um projeto sem orçamento, já em Entrega de Valor, com planejado;
- **Quando** a história entra no ar;
- **Então** o planejado do dia vira a linha de base.

**Cenário 5: sem planejamento, a pendência**

- **Dado** um projeto sem orçamento, já em Entrega de Valor e sem planejado (a Injepol);
- **Quando** o GP abre o projeto ou o Portfólio;
- **Então** o sino mostra a pendência de planejar e fixar a linha de base, que leva ao planejamento;
- **E** o GP planeja e usa o "Concluir planejamento", disponível enquanto não houver linha de base:
  o planejado vira a linha de base, e a fase do projeto não volta.

**Cenário 7: a linha de base nunca muda**

- **Dado** um projeto sem orçamento com linha de base;
- **Quando** o escopo muda e o GP muda o planejado;
- **Então** a linha de base continua a mesma, e a diferença aparece como desvio.

**Cenário 6: o projeto com orçamento não muda**

- **Dado** um projeto com orçamento;
- **Quando** a história entra no ar;
- **Então** ele continua comparando com o orçado, sem a marca nem a linha de base.

## Decisões (Victor Couto)

1. (24/11/2026) Os ativos sem orçamento não ganham orçamento: levam a informação "sem orçamento", e
   vale o planejado × realizado.
2. (03/12/2026) A 5.2 regulariza só os ativos do Portfólio de Projetos. Fomento vai com o épico 6,
   o Fator S com o Governo e o Origami Pulse com o épico 7.
3. (03/12/2026) O Clube de Benefícios vai para Projetos › Dev. de Software, com o mesmo orçamento.
4. (03/12/2026) A linha de base é fixada quando o GP conclui o Planejamento. Para quem já está em
   Entrega de Valor, vale o planejado do dia em que a história entra no ar. Sem planejamento, fica a
   pendência no sino.
5. (03/12/2026) A Injepol fixa a linha de base quando o GP planeja e conclui o planejamento, sem a
   fase voltar.
6. (03/12/2026) A linha de base nunca muda; mudança de escopo aparece como desvio.
7. (04/12/2026) A Injepol não ganha linha de base na entrada no ar: os obrigatórios do planejamento
   estão incompletos, então fica a pendência no sino até o GP completar e concluir.
8. (04/12/2026) O Clube de Benefícios fica sem modelo de receita (o orçamento é sem receita).
9. (04/12/2026) Abaixo da linha de base não se pede aprovação do admin; a diferença aparece como
   desvio. A margem da aba Equipe compara o custo da equipe da linha de base.
10. (04/12/2026) A pendência e o quadro da linha de base aparecem só com `financeiro:ler`; a marca
    "Sem orçamento" aparece para todos, menos na tela do membro.

## Pontos em aberto

### Decisões pendentes

- Nenhuma: decididas pelo Victor em 03/12/2026 (decisões 5 e 6).

### Hipóteses para validar

- A linha de base guarda o que o planejamento já mostra contra o orçado (horas por papel e mês,
  custos, receita prevista), com a data e quem fixou.

### Provocações para produto

- Projeto novo sem orçamento não deve mais existir depois da US-0093 (todo Ganho tem orçamento). A
  marca e a linha de base servem só aos antigos e aos internos (épico 7)? Impacto possível: a
  linha de base vira a regra também dos produtos internos.

## Contexto técnico

- **Comportamento atual:** PROVADO em 03/12/2026.
  - O planejamento compara com o orçado do orçamento (`useProjectPlanning`, `budget_id`), e a
    margem tem baseline só com orçamento (`allocationMargin`, `hasBaseline`).
  - Concluir o Planejamento: `concludePlanning` (`projectPlanningService.ts`), com a trava
    `exigir_financeiro_para_concluir_planejamento` (20261203130500).
  - A aprovação do admin existe só para o planejamento abaixo do orçado
    (`project_planning_approvals`).
- **Superfícies conhecidas:**
  - Portfólio: o card e o sino;
  - projeto: o cabeçalho, o planejamento e a margem;
  - banco: `projects.service_line`, `service_revenue_model_id`, e uma tabela ou colunas novas da
    linha de base.
- **Restrições:**
  - migration versionada com ensaio em BEGIN…ROLLBACK;
  - de-para por id, não por nome;
  - capacidade para ver a linha de base igual à do orçado (`financeiro:ler`, US-0087/0089);
  - nenhum texto explicativo na tela.
- **Provas esperadas:**
  - ensaio do de-para e da linha de base (concluir, deploy, sem planejado);
  - testes do card, do cabeçalho e do planejamento contra a linha de base.

## Implementação

> Preenchido ao implantar. Todo cenário aponta para a prova.

Migration `supabase/migrations/20261203200000_ativos_e_linha_de_base.sql` (rollback em
`supabase/rollback/20261203200000_ativos_e_linha_de_base_rollback.sql`). Ensaio em produção, em
BEGIN…ROLLBACK, com a migration, as provas e o rollback: `supabase/tests/us-0094-ativos-e-linha-de-base.sql`, **28/28 ok**; depois dele, produção
seguiu em 20261203190000, sem a tabela e com o Clube em Ventures. Testes de front: `us-0094.linha-de-base.logica.test.ts` (15) e
`us-0094.marca-e-desvio.tela.test.tsx` (7), 22/22; os de tela que tocam no Portfólio e no projeto seguem verdes (133/133 na rodada
focada). `tsc` limpo.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 — o Clube vai para Projetos › Dev. de Software | ensaio t01 (linha e serviço novos por id, orçamento idêntico, registro em `project_service_link_log`); t27 (o rollback o devolve a Ventures) |
| 2 — a marca "Sem orçamento" e a comparação com a linha de base | `us-0094.linha-de-base.logica.test.ts` "quem é sem orçamento" e "onde o orçado compara, o sem orçamento compara com a linha de base"; `us-0094.marca-e-desvio.tela.test.tsx` "a marca Sem orçamento" (card e cabeçalho); ensaio t13 (a margem da aba Equipe compara com o custo da equipe da linha de base) e t15 (sem linha de base, sem baseline) |
| 3 — concluir o Planejamento fixa a linha de base | ensaio t07 (o GP conclui P1: linha de base com horas por papel e mês, custos, receita, data e quem fixou) e t08 (o planejado muda depois e a linha de base fica) |
| 4 — quem já está em Entrega de Valor | ensaio t04 e t05 (P2 ganha a linha de base do dia, com as horas por papel e mês); t06 (sem planejamento completo — P3 e a Injepol — e Fomento, não ganham) |
| 5 — sem planejamento, a pendência | `us-0094.linha-de-base.logica.test.ts` "a pendência de quem não tem linha de base"; `us-0094.marca-e-desvio.tela.test.tsx` "a pendência leva ao planejamento" (sino do card, clique no card, link na Visão Geral); ensaio t16 e t17 (planejamento incompleto e a Injepol: PU001, fase igual), t18 (completo: fixa e a fase continua), t19 (de novo: PU001), t22 (sem `financeiro:ler`: PU001), t24 (outro tenant: 42501) |
| 7 — a linha de base nunca muda | ensaio t08, t09–t11 (mudar, apagar e gravar pela API: 42501), t12 (o próprio banco: PU001); `us-0094.linha-de-base.logica.test.ts` e `us-0094.marca-e-desvio.tela.test.tsx` "Linha de base × Planejado, com o desvio" |
| 6 — o projeto com orçamento não muda | ensaio t02 (nenhum com orçamento ganha linha de base), t03 (a margem do projeto com orçamento é a mesma de antes), t14 (concluir com orçamento não fixa), t20 (fixar com orçamento: PU001); `us-0094.linha-de-base.logica.test.ts` "com orçamento compara com o orçado, como antes"; `us-0094.marca-e-desvio.tela.test.tsx` "o card do projeto com orçamento não leva" |
| Acesso | ensaio t21 (sem `financeiro:ler`: 0 linhas), t23 (outro tenant: 0), t25 (anon: 42501), t26 (auxiliar pela API: 42501); linhas em `.harness/capability-matrix.md` |
