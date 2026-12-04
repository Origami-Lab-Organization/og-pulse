# US-0096 — Teto de horas no projeto: aviso a 90%, o combinado ao bater o teto e o consumo do mês

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Projetos
- **Pipe:** Projetos
- **Épico:** Portfólio de Projetos (épico 5 de 25/11, item 5.3)
- **Prioridade:** 1
- **Aprovada por / em:** Victor Couto, 03/12/2026 (desenvolver quando o primeiro orçamento por hora for Enviado)
- **Quando desenvolver:** quando o primeiro orçamento com cobrança por hora for Enviado (por exemplo,
  a renovação da Consultoria 99 com piso e teto)
- **Relacionadas:** US-0061, US-0076, US-0093, US-0030, US-0037, US-0089

## Descrição

**Como** GP, e como a pessoa que lança horas num projeto com cobrança por hora,
**quero** saber quando um cargo chega perto do teto de horas do mês, e que o combinado com o cliente
valha quando ele bate o teto,
**para** não fazer hora que o cliente não vai pagar sem que ninguém tenha decidido isso.

### Contexto

- O orçamento por hora (US-0061) guarda, por cargo, a tarifa, o piso e o teto de horas por mês, e o
  combinado ao bater o teto: bloquear, lançar sem faturar ou lançar cobrando com consentimento.
- Desde a US-0093, o Ganho leva isso para o projeto:
  - o teto e o piso de cada cargo vão para `project_tarifas_da_hora`;
  - o combinado vai para `project_contrato.ao_bater_o_teto`;
  - cada papel da equipe aponta para o cargo do orçamento (`project_members.budget_role_id`).
- A hora lançada no projeto (`project_timesheets`) aponta para o papel (`project_member_id`). Com
  isso, já dá para somar as horas de cada cargo no mês.
- Hoje nada disso é usado: o lançamento só confere o período do projeto
  (`assert_project_accepts_entry`, US-0030).
- Em produção, em 03/12/2026, nenhum orçamento nem projeto usa cobrança por hora. A Consultoria 99 é
  por hora, com mínimo e teto, mas foi cadastrada como escopo fixo e fica assim. Ela só entra no
  modelo por hora numa renovação, que vem pelo comercial.

### Escopo

- **Inclui:**
  - a conta das horas de cada cargo no mês, contra o piso e o teto;
  - o aviso a 90% e no teto, para o GP e para quem lança;
  - o combinado ao bater o teto, no lançamento pela tela e pelo MCP;
  - o registro do consentimento do cliente pelo GP;
  - o consumo do mês por cargo, no projeto.
- **Não inclui:**
  - regularizar a Consultoria 99 ou outro projeto antigo (decisão 6);
  - mudar o valor da parcela do mês pelo consumo (a cobrança mensal);
  - piso e teto em projeto que não seja de cobrança por hora.

## Critérios de aceite

**Cenário 1: a conta do mês**

- **Dado** um projeto com cobrança por hora e um cargo com teto;
- **Quando** alguém lança, edita ou apaga uma hora num papel daquele cargo;
- **Então** as horas do cargo no mês somam todos os papéis daquele cargo, pela data do lançamento;
- **E** o mês é o mês do calendário.

**Cenário 2: o aviso a 90%**

- **Dado** um cargo com 90% do teto do mês ou mais, ainda abaixo do teto;
- **Quando** alguém lança uma hora que chega a essa marca;
- **Então** quem lança vê, ao salvar, quantas horas restam do teto naquele mês;
- **E** o GP recebe o aviso no sino, uma vez por cargo e mês, que leva ao consumo do projeto.

**Cenário 3: bater o teto com o combinado "Bloquear"**

- **Dado** um cargo com 2h restantes no teto do mês e o combinado "Bloquear";
- **Quando** alguém lança 4h;
- **Então** o lançamento inteiro é recusado com a frase "Restam 2h do teto de <cargo> em <mês>.";
- **E** a pessoa pode lançar as 2h;
- **E** o GP recebe no sino o aviso de que o cargo bateu o teto.

**Cenário 4: bater o teto com o combinado "Lançar sem faturar"**

- **Dado** o combinado "Lançar sem faturar";
- **Quando** o lançamento passa do teto;
- **Então** ele é aceito;
- **E** as horas acima do teto ficam marcadas como não faturáveis: contam como custo, não como
  receita;
- **E** quem lança vê, ao salvar, que as horas acima do teto não serão faturadas.

**Cenário 5: bater o teto com o combinado "Lançar cobrando com consentimento"**

- **Dado** o combinado "Lançar cobrando com consentimento";
- **Quando** o GP registra o consentimento do cliente para um cargo e um mês, com a data, quem
  aceitou no cliente e quantas horas a mais;
- **Então** os lançamentos acima do teto são aceitos e faturados até essas horas a mais;
- **E** sem consentimento, ou além das horas consentidas, o lançamento é recusado como no "Bloquear",
  com a frase de quantas horas restam;
- **E** fica registrado quem registrou o consentimento.

**Cenário 6: o consumo do mês no projeto**

- **Dado** um projeto com cobrança por hora;
- **Quando** quem vê o financeiro do projeto (`financeiro:ler`) o abre;
- **Então** vê, por cargo e mês:
  - as horas feitas, o piso, o teto e quanto resta;
  - as horas consentidas e as não faturáveis;
  - as horas a faturar no mês, que são o maior entre o piso e as horas feitas, até o teto, mais as
    consentidas (decisão 4);
- **E** quem não vê o financeiro não vê esse quadro.

**Cenário 7: o mesmo pelo MCP**

- **Dado** o lançamento de horas pelo MCP (`log_project_hours`);
- **Quando** o lançamento chega a 90% ou passa do teto;
- **Então** vale a mesma regra, com a mesma frase da tela.

**Cenário 8: projeto sem cobrança por hora**

- **Dado** um projeto de outra forma de receita, ou um cargo sem teto;
- **Quando** alguém lança horas;
- **Então** nada muda.

## Decisões (Victor Couto)

1. (24/11/2026, US-0061) Ao bater o teto vale o combinado com o cliente: bloquear, lançar sem faturar
   ou lançar cobrando com consentimento. Teto e piso são por cargo e por mês.
2. (03/12/2026) O aviso a 90% e no teto vai para o GP e para quem lança.
3. (03/12/2026) No "Bloquear", o lançamento que passa do teto é recusado inteiro, com a frase de
   quantas horas restam.
4. (03/12/2026) As horas acima do piso são cobradas pela tarifa. O mês fatura o maior entre o piso e
   as horas feitas.
5. (03/12/2026) No "Lançar cobrando com consentimento", o GP registra o aceite do cliente antes, por
   cargo e mês. Sem registro, vale o "Bloquear".
6. (03/12/2026) A Consultoria 99 não muda agora. Projeto antigo só entra na cobrança por hora por uma
   renovação, que vem do comercial (orçamento por hora, Ganho e projeto).
7. (03/12/2026) O projeto mostra o consumo do mês por cargo contra o piso e o teto.
8. (03/12/2026) Desenvolver quando o primeiro orçamento por hora for Enviado.

## Pontos em aberto

### Decisões pendentes

- Nenhuma.

### Hipóteses para validar

- O papel que o GP acrescenta depois do Ganho, sem cargo do orçamento, não tem teto.
- Hora lançada antes do consentimento não muda de status quando o consentimento é registrado depois.
- O aviso a quem lança aparece como confirmação do salvar, não como texto fixo na tela.

### Provocações para produto

- A parcela do mês hoje é fixa. Na cobrança por hora, o valor a faturar muda com o consumo. Quem
  ajusta a parcela antes da NF: o financeiro, a partir do consumo do mês? Impacto possível: uma
  história de cobrança mensal antes do primeiro projeto por hora faturar.

## Contexto técnico

- **Comportamento atual:** PROVADO em 03/12/2026.
  - O teto, o piso e a tarifa ficam em `project_tarifas_da_hora`, ligada ao papel por
    `budget_role_id`. O combinado fica em `project_contrato.ao_bater_o_teto`
    (20261203190000).
  - A hora fica em `project_timesheets` (`project_member_id`, `work_date`, `hours`). Ela é guardada
    pelos gatilhos `guard_project_timesheet_entry` e `assert_project_accepts_entry`
    (20261123220000).
  - Em produção há 0 cargos com teto e 0 combinados.
- **Superfícies:**
  - timesheet (o salvar e a frase);
  - MCP `log_project_hours` (`apps/mcp-drive`);
  - sino do GP (US-0037);
  - aba do projeto para o consumo;
  - banco: o gatilho do teto, o consentimento (tabela nova) e a marca de não faturável.
- **Restrições:**
  - a regra fica no banco, para a tela e o MCP valerem igual (TD-0022);
  - a função recriada parte da versão em produção;
  - valores só com `financeiro:ler` (US-0089);
  - capacidade e linha na matriz para registrar o consentimento (ADR-0027);
  - nenhum texto explicativo na tela;
  - complexidade ≤ 7.
- **Provas esperadas:**
  - ensaio em BEGIN…ROLLBACK de cada combinado: 90%, no teto, acima do teto, consentimento, edição
    e exclusão de hora, e o projeto sem cobrança por hora;
  - testes da conta do mês, do quadro de consumo e da frase;
  - teste do MCP;
  - e2e do lançamento recusado.

## Implementação

> Preenchido ao implantar. Todo cenário aponta para a prova.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | — |
