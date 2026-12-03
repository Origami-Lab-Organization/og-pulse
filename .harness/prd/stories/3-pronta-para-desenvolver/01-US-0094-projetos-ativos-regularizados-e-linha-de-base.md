# US-0094 — Ativos do Portfólio de Projetos regularizados, com a linha de base de quem não tem orçamento

- **Status:** Pronta para desenvolver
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

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | — |
