# US-0092 — Etapa Proposta e Ganho só com o orçamento aceito

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Comercial
- **Pipe:** Projetos (e Fomento para clientes)
- **Épico:** Do Pipeline ao projeto (épico 4 de 25/11, item 4.2, parte a)
- **Prioridade:** 8
- **Aprovada por / em:** Victor Couto, 03/12/2026
- **Relacionadas:** US-0091, US-0058, US-0059 a US-0062, ADR-0017, ADR-0040

## Descrição

**Como** pessoa do comercial,
**quero** que o Pipeline mostre quando a Oportunidade está em Proposta e que o Ganho seja o aceite
do orçamento enviado,
**para** a etapa contar a verdade do orçamento e todo Ganho ter um orçamento aceito por trás.

### Contexto

Decisão do refino de 24/11/2026: Ganho só com orçamento aceito (item 4.2 do roadmap de 25/11).
Levantamento de 03/12/2026: o Pipeline vai de Oportunidade qualificada direto para Ganho, sem etapa
Proposta (`src/types/prospect.ts`); o Ganho não exige orçamento (`mark_prospect_won`,
20260928200000, só valida data e valor) e, quando há orçamento, aceita o vigente mesmo em Rascunho
(`estadoDoOrcamentoService.ts`, `useCloseBusinessDeal.ts`). Os estados do orçamento já existem
(Rascunho, Enviado, Aceito, Recusado, Vencido; US-0058).

## Critérios de aceite

**Cenário 1: enviar o orçamento leva para Proposta**

- **Dado** uma Oportunidade qualificada com um orçamento em Rascunho;
- **Quando** a pessoa envia o orçamento (marca como Enviado);
- **Então** a Oportunidade vai para a etapa Proposta sozinha.

**Cenário 2: mover para Proposta confirma o envio**

- **Dado** uma Oportunidade qualificada com um orçamento em Rascunho;
- **Quando** a pessoa move o card para Proposta;
- **Então** o sistema pergunta se o orçamento já foi enviado ao cliente;
- **E** ao confirmar, o orçamento vira Enviado e a Oportunidade fica em Proposta;
- **E** ao não confirmar, o card volta para onde estava;
- **E** sem nenhum orçamento, não há como ir para Proposta (o card não entra, e o banco recusa com a
  frase para a pessoa).

**Cenário 3: o orçamento recusado ou vencido devolve a Oportunidade**

- **Dado** uma Oportunidade em Proposta;
- **Quando** o orçamento enviado é recusado ou vence, e não há outro enviado;
- **Então** a Oportunidade volta para Oportunidade qualificada, pronta para um orçamento novo.

**Cenário 4: Ganho é o aceite do orçamento enviado**

- **Dado** uma Oportunidade em Proposta;
- **Quando** a pessoa marca Ganho (na tela ou pelo MCP);
- **Então** o orçamento enviado é aceito no mesmo passo, e o Ganho leva o valor dele;
- **E** sem orçamento enviado (sem orçamento, ou só com Rascunho), o Ganho é recusado na tela, no
  MCP e no banco, com a frase para a pessoa;
- **E** os Ganhos que já existem não mudam.

**Cenário 5: Perda em Proposta recusa o orçamento**

- **Dado** uma Oportunidade em Proposta;
- **Quando** a pessoa marca Perda com o motivo;
- **Então** o orçamento enviado vira Recusado, com o mesmo motivo;
- **E** não sobra orçamento enviado de Oportunidade perdida.

**Cenário 6: as Oportunidades que já existem**

- **Dado** as Oportunidades qualificadas que já têm um orçamento Enviado;
- **Quando** a história entra no ar;
- **Então** elas passam para Proposta;
- **E** as demais ficam onde estão.

## Decisões (Victor Couto, 03/12/2026)

1. A Oportunidade entra em Proposta automaticamente, ao enviar o orçamento, ou movida pela pessoa;
   movida sem o orçamento marcado como Enviado, o sistema confirma se ele já foi enviado ao cliente
   para concluir a mudança.
2. Ganho = aceite do orçamento enviado, num passo só; sem orçamento ou com Rascunho, não há Ganho.
3. Perda em Proposta recusa o orçamento enviado.

4. Orçamento recusado ou vencido, sem outro enviado, devolve a Oportunidade para Oportunidade
   qualificada (Cenário 3, confirmado no ok da história).

## Contexto técnico

- **Etapa:** `proposta` entra em `ProspectStage`, entre `qualificado` e `ganho`, com rótulo
  "Proposta", no quadro, nos filtros, nas métricas comerciais (`/comercial/metricas`) e no MCP
  (`list_prospecting_options`, `move_contact_stage`). Conferir o enum ou o CHECK de
  `prospects.stage` e o histórico de etapa.
- **Banco:** gatilhos em `prospects` (entrar em `proposta` exige orçamento Enviado; `ganho` só a
  partir de `proposta`, com orçamento Enviado, que é aceito na mesma transação; `descartado` a partir
  de `proposta` recusa o Enviado com o motivo) e em `budgets` (Enviado leva a Oportunidade para
  Proposta; Recusado ou Vencido sem outro Enviado a devolve para `qualificado`). Usar as funções de
  estado que já existem (`enviar_orcamento`, `registrar_resposta_do_orcamento`) e a marca
  `pulse.orcamento_estado`. Só com usuário, como as travas atuais. `mark_prospect_won` passa a
  exigir o orçamento Enviado.
- **Tela:** o diálogo de confirmar o envio ao mover para Proposta (`ConfirmarAcao`, padrão de
  botões); o Ganho (`CloseBusinessDialog`/`useCloseBusinessDeal`) sem o modo sem orçamento e sem
  aceitar Rascunho.
- **MCP:** `mark_contact_won` e `discard_contact` com as mesmas regras (TD-0022).
- **Depende de:** US-0091 (o serviço na Oportunidade) entra antes; a 4.2b (CNPJ de faturamento e
  herança completa no projeto) vem depois.
- **Provas:** ensaio em produção (BEGIN…ROLLBACK) de cada transição; testes de tela do diálogo de
  confirmação e do Ganho; teste do MCP; e2e do caminho Qualificada → Proposta → Ganho.
