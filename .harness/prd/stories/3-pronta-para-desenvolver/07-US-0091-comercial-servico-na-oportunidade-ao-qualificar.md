# US-0091 — O serviço é escolhido na Oportunidade, ao qualificar

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Comercial
- **Pipe:** Projetos (e Fomento para clientes)
- **Épico:** Do Pipeline ao projeto (épico 4 de 25/11, item 4.1)
- **Prioridade:** 7
- **Aprovada por / em:** Victor Couto, 03/12/2026
- **Relacionadas:** US-0046, US-0047, US-0058, US-0038, US-0024, ADR-0055

## Descrição

**Como** pessoa do comercial,
**quero** escolher o serviço da Oportunidade quando ela vira Oportunidade qualificada,
**para** o orçamento, o projeto e os números do Pipeline saberem desde cedo o que está sendo
vendido.

### Contexto

Decisão do refino de 24/11/2026 (`refino-fluxo-comercial-a-projeto.md`, Pipeline): "O serviço é
escolhido na Oportunidade, ao qualificar." Hoje só o orçamento guarda o serviço
(`budgets.service_id` e `revenue_model_id`, 20261130100000); a Oportunidade (`prospects`) não tem
serviço, e qualificar só exige o BANT (US-0038, 20261124100000). A US-0046 deixou o serviço na
Oportunidade para este épico.

Pelo mapa de módulos (03/12/2026), o Comercial vende projetos e também fomento para clientes. O
serviço escolhido aqui é o que, mais adiante, diz para onde a Oportunidade vai depois do Ganho
(Projetos ou Fomento), pela linha do serviço no catálogo.

## Critérios de aceite

**Cenário 1: qualificar pede o serviço**

- **Dado** uma Oportunidade com o BANT que permite qualificar;
- **Quando** a pessoa a leva para Oportunidade qualificada (na tela ou pelo MCP);
- **Então** precisa escolher um serviço ativo do catálogo;
- **E** sem serviço, o banco recusa a mudança de etapa com uma frase para a pessoa (PU001);
- **E** o serviço fica na Oportunidade e aparece no card e na ficha.

**Cenário 2: o de maior fit já vem escolhido**

- **Dado** uma empresa com nota de fit por serviço (US-0014, US-0047);
- **Quando** a pessoa vai qualificar;
- **Então** o seletor já vem com o serviço ativo de maior nota de fit da empresa, e ela confirma
  ou troca;
- **E** sem nota de fit, o seletor vem vazio.

**Cenário 3: o orçamento segue o serviço da Oportunidade**

- **Dado** uma Oportunidade qualificada com serviço;
- **Quando** alguém cria um orçamento para ela;
- **Então** o orçamento nasce com o serviço da Oportunidade e não troca;
- **E** para mudar o serviço, troca-se na Oportunidade, o que só é possível enquanto nenhum
  orçamento dela foi enviado ou aceito.

**Cenário 4: as Oportunidades que já existem**

- **Dado** as Oportunidades já qualificadas ou em Ganho, sem serviço;
- **Quando** a história entra no ar;
- **Então** quem tem orçamento ganha o serviço dele: o do aceito, senão o do vigente;
- **E** as que não têm orçamento pedem o serviço na próxima vez que alguém as mover para uma etapa
  de Oportunidade qualificada em diante (Perda não pede);
- **E** Ganho antigo sem orçamento fica sem serviço.

## Decisões (Victor Couto, 03/12/2026)

1. O orçamento fica travado no serviço da Oportunidade; mudar o serviço é na Oportunidade.
2. Ao qualificar, o serviço de maior fit já vem escolhido; a pessoa confirma ou troca.
3. As antigas ganham o serviço pelo orçamento; as sem orçamento pedem na próxima mudança de etapa.

## Contexto técnico

- **Banco:** `prospects.service_id` (FK para `services`, `ON DELETE SET NULL`), com o mesmo
  `tenant_id` do serviço. O gatilho de qualificar (`prospects_exige_bant_para_qualificar`, US-0038,
  e o de INSERT da US-0043) passa a exigir também o serviço, com PU001, ao entrar em `qualificado`
  ou `ganho` (só com usuário, como hoje). Gatilho em `budgets`: no INSERT, `service_id` vem da
  Oportunidade; no UPDATE, não pode divergir dela. Trocar o serviço da Oportunidade é recusado se
  houver orçamento Enviado ou Aceito.
- **De-para (Cenário 4):** na mesma migration, `UPDATE prospects` a partir do orçamento aceito,
  senão do vigente (a regra de `orcamentoVigente`); registrar quantas linhas em produção no ensaio.
- **Tela:** o seletor de serviço no passo de qualificar (`EmQualificacao` e onde mais a etapa muda
  para `qualificado`), com o de maior fit pré-escolhido (`fitDoCatalogo.ts`); serviço no card e na
  ficha; o orçamento mostra o serviço sem deixar trocar (`DadosComerciaisDoOrcamento`).
- **MCP:** `move_contact_stage` para `qualificado` recebe o serviço (ou falha com a frase do banco);
  `list_prospecting_options` lista os serviços ativos. Mesma regra nos dois lados (TD-0022).
- **Capacidade:** nenhuma nova; qualificar segue `prospeccao:editar`.
- **Provas:** ensaio em produção (BEGIN…ROLLBACK) do gatilho, do orçamento travado e do de-para;
  testes de tela (seletor com o de maior fit, recusa sem serviço); teste do MCP.
