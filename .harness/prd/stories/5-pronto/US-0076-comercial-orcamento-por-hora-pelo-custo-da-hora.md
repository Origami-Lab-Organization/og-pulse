# US-0076 — Orçamento por hora calculado pelo Custo da Hora

- **Status:** Pronto (testado pelo Victor em 02/12/2026; PR #151)
- **Tipo:** história
- **Prontidão:** PRONTA (decisões de 02/12/2026)
- **Épico:** Orçamento composto (épico 3), revisão da 3.2c
- **Prioridade:** 1
- **Pedida por / em:** Victor Couto, 02/12/2026 (decisão 2 dos achados do teste da US-0061)
- **Aprovada por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0061 (cobrança por hora), US-0059 (escopo fixo em parcelas), US-0063 (custos do orçamento)

## Descrição

**Como** pessoa do comercial,
**quero** montar o orçamento por hora só escolhendo os cargos, com o preço da hora já calculado,
**para** não precisar saber ou digitar preço e não mandar ao cliente uma hora vendida pelo custo.

### Contexto

Na US-0061 cada cargo tinha um campo **Tarifa**, preenchido com o valor da "Tabela de preços". Essa
tabela, porém, guarda **quanto custa para a Origami a hora de cada cargo**, e não o preço de venda.
Por isso, sem mexer no campo, o orçamento saía com margem zero.

Regra do Victor (02/12/2026):

- A tabela por cargo se chama **Custo da Hora**, em todo o sistema.
- **Preço da hora** = custo da hora com o markup do orçamento, a mesma conta do escopo fixo:
  custo da hora ÷ (1 − impostos − despesas administrativas − comissão − margem líquida).
  Exemplo: custo R$ 120; 14% + 12% + 5% + 20% = 51%; preço R$ 120 ÷ 0,49 = R$ 244,90 por hora.
- Quem cria escolhe o cargo e não digita preço. Só pode mudar a **comissão**, a **margem líquida** e
  o **desconto**.
- **Desconto existe em todos os orçamentos**, porque os números saem quebrados e são arredondados
  antes de ir ao cliente. No orçamento por hora, o desconto é em reais **no preço da hora de cada
  cargo** (R$ 244,90 → R$ 240,00), porque é a hora que o cliente negocia e confere todo mês.
- **Fornecedores, materiais e viagem não entram no orçamento por hora.** Se aparecerem, entram como
  custo durante a execução do projeto, e lá são cobrados ou não do cliente, conforme o contrato ou a
  decisão do GP.

### Escopo

- Inclui:
  - Em cada cargo do orçamento por hora: Custo da Hora e Preço da hora, os dois calculados e sem
    edição, além do piso e do teto de horas por mês, que já existem.
  - Mudar a comissão ou a margem líquida recalcula o preço da hora de todos os cargos.
  - Desconto em reais no preço da hora de cada cargo. O cargo mostra o preço com o desconto, que é
    o preço enviado ao cliente.
  - Receita garantida = Σ (piso × preço da hora com desconto) × meses.
  - No orçamento por hora não aparecem Fornecedores, Materiais nem Viagem e outros.
  - O campo Tarifa sai.
  - "Tabela de preços" passa a se chamar **Custo da Hora** no orçamento, no aditivo, nas ajudas e no
    guia público. As telas de Configurações (menu, título da tela do admin, Visão geral, painel e
    configuração inicial) são trocadas pela frente de Configurações, nos PRs dela.
- Não inclui:
  - mudar a fórmula do markup ou o escopo fixo, que continua como está;
  - mudar o combinado "ao bater o teto" ou o piso e o teto, que ficam como na US-0061;
  - cobrar do cliente um custo extra lançado no projeto. Hoje o custo do projeto não tem a marca
    "cobrar do cliente"; é uma história futura, de Custos do projeto ou do Portfólio, que entra
    quando o uso pedir.

## Critérios de aceite

**Cenário 1: preço da hora calculado**

- **Dado** um orçamento por hora, com impostos de 14%, despesas administrativas de 12%, comissão de 5%
  e margem de 20%;
- **Quando** escolho o cargo Desenvolvedor pleno, com Custo da Hora de R$ 120;
- **Então** o cargo mostra Custo da Hora R$ 120,00 e Preço da hora R$ 244,90, sem campo para digitar.

**Cenário 2: comissão e margem mudam o preço**

- **Dado** o orçamento do cenário 1;
- **Quando** mudo a margem líquida para 25%;
- **Então** o preço da hora de todos os cargos é recalculado (R$ 120 ÷ 0,44 = R$ 272,73).

**Cenário 3: receita garantida**

- **Dado** o Desenvolvedor pleno com piso de 80 h, por 6 meses, e sem custos extras;
- **Então** a receita garantida é 80 × R$ 244,90 × 6 = R$ 117.552,00, e a margem é a informada.

**Cenário 4: sem custos extras na cobrança por hora**

- **Dado** um orçamento por hora;
- **Então** a composição não mostra Fornecedores, Materiais nem Viagem e outros.

**Cenário 5: desconto no preço da hora**

- **Dado** o Desenvolvedor pleno com preço da hora de R$ 244,90 e piso de 80 h por 6 meses;
- **Quando** aplico um desconto de R$ 4,90 por hora;
- **Então** o preço da hora enviado é R$ 240,00, e a receita garantida é 80 × R$ 240 × 6 = R$ 115.200,00;
- **E**, se a margem ficar abaixo do mínimo, o orçamento pede a aprovação do admin, como hoje.

**Cenário 6: nome Custo da Hora**

- **Quando** abro o orçamento, o aditivo, as ajudas ou o guia público;
- **Então** o valor por cargo se chama **Custo da Hora**, e nenhuma dessas telas o chama de preço.

## Decisões (Victor Couto, 02/12/2026)

1. A tabela por cargo é o **Custo da Hora**, e o preço da hora sai do markup.
2. Quem cria muda só a comissão, a margem líquida e o desconto.
3. Desconto em todos os orçamentos; no orçamento por hora, ele vale no preço da hora de cada cargo.
4. Custos extras não entram no orçamento por hora: entram na execução do projeto, cobrados ou não
   conforme o contrato ou o GP.

## Contexto técnico

- **Objetivo observável:** o orçamento por hora não tem preço digitado. O preço da hora vem do Custo
  da Hora com o markup.
- **Comportamento atual:** PROVADO. `tarifaDoCargo` = tarifa digitada ou `hourlyRate`, e a receita é
  piso × tarifa × meses (`src/lib/budget/cobrancaPorHora.ts`). O markup do escopo fixo está em
  `calculateBudgetTotals` (`src/types/budget.ts`). O título "Tabela de preços" está em
  `src/pages/AdminPrecos.tsx`, `src/content/helpTopics.ts` e `src/landing/pages-guias.ts`.
- **Contratos existentes:** `budget_roles.tarifa` (US-0061, já em produção) deixa de ser preenchida
  pela tela. Avaliar se passa a guardar o preço da hora calculado, para o projeto herdar no Ganho
  (épico 4).
- **Restrições:** sem texto explicativo na tela; só tokens do tema; complexidade ≤ 7.
- **Provas esperadas:** os números dos cenários 1 a 4, a aprovação com margem abaixo do mínimo e o
  nome Custo da Hora nas telas.
- **Fora do escopo:** escopo fixo, percentual e indicação.

## Implementação

Branch `feat/us-0076-hora-pelo-custo` (PR #151). Migration `20261202200000_orcamento_desconto_por_hora`
(`budget_roles.desconto_hora`), aplicada em produção em 02/12/2026 e levada ao main pelo #131.

- **Cálculo** (`src/lib/budget/cobrancaPorHora.ts`):
  - `divisorDoMarkup` é a fórmula do escopo fixo;
  - `precoDaHora` sobe ao centavo, para a margem não ficar abaixo da informada;
  - `precoEnviado` é o preço da hora menos o desconto;
  - a receita é piso × preço enviado × meses, e o custo é piso × Custo da Hora mais as comissões
    pagas em valor.
- **Tela** (`src/components/budgets/CobrancaPorHora.tsx`):
  - cada cargo mostra o Custo da Hora, o preço da hora, o desconto/h, o preço ao cliente, o piso e
    o teto;
  - a margem líquida é editável no resumo.
- **Composição:** no orçamento por hora, só Mão de Obra e Comissões (`abasDaComposicao`). Ao gravar,
  vai sem fornecedores e materiais.
- **Nome:** "Tabela de preços" vira Custo da Hora no orçamento, em BudgetDetail, nas ajudas e no guia
  público.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1. Preço calculado | Cálculo: R$ 120 com 51% → R$ 244,90. Victor conferiu na tela em 02/12/2026. |
| 2. Comissão e margem | Cálculo: margem de 25% → R$ 272,73. Victor conferiu na tela. |
| 3. Receita garantida | Cálculo: 80 × R$ 244,90 × 6 = R$ 117.552,00, com margem de 20,0%. |
| 4. Sem custos extras | Abas Mão de Obra e Comissões. Victor conferiu na tela. |
| 5. Desconto | Cálculo: desconto de R$ 4,90 → R$ 240,00 e R$ 115.200,00. Victor conferiu na tela. |
| 6. Nome Custo da Hora | Orçamento, página do orçamento, ajudas e guia público. |

Testes automatizados (religados em 02/12/2026): `src/test/orcamento.cobranca-por-hora.test.ts` (cenários
1, 2, 3, 4 e 5 pela regra) e `src/test/orcamento.calculo-unico.test.ts` (o `final_total` gravado e o
Resumo da página do orçamento dão R$ 117.552,00 e R$ 115.200,00 pela mesma regra, `calcularOrcamento`).
