# US-0092 — Etapa Proposta e Ganho só com o orçamento aceito

- **Status:** Em desenvolvimento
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

**Cenário 3: o orçamento recusado ou vencido avisa, e a Oportunidade fica em Proposta**

- **Dado** uma Oportunidade em Proposta;
- **Quando** o orçamento enviado vence, ou a pessoa registra que ele não foi aprovado (Recusado), e
  não há outro enviado;
- **Então** a Oportunidade continua em Proposta, com o aviso de orçamento vencido ou recusado no card
  e na ficha;
- **E** os caminhos são dois: ajustar e enviar uma nova versão (o aviso sai quando ela é enviada) ou
  marcar Perda;
- **E** a Oportunidade não volta de Proposta para as etapas anteriores, nem sozinha nem movida pela
  pessoa (na tela, no MCP e no banco).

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

4. Orçamento recusado ou vencido, sem outro enviado, NÃO devolve a Oportunidade: ela fica em
   Proposta com o aviso, e a pessoa ajusta e envia uma nova versão ou marca Perda. "Não tem outro
   caminho" (Victor, 03/12/2026, na junção com a US-0091; substitui a volta para Oportunidade
   qualificada aprovada no ok da história).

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

## Implementação

> Todo cenário aponta para a prova.

Branch `feat/us-0092-proposta-e-ganho-pelo-orcamento`. Migration
`20261203180000_proposta_e_ganho_pelo_orcamento` (ainda não aplicada; rollback em `supabase/rollback/`,
sem BEGIN/COMMIT), refeita em 03/12/2026 com as decisões do Victor. Ensaio em produção em
`supabase/tests/us-0092-proposta-e-ganho.sql` (r00 a r31c), com as migrations 170000 (US-0091) e
180000 coladas em sequência, rodado em 03/12/2026 dentro de BEGIN…ROLLBACK: **41 de 41 casos
passaram**. Ensaio único da junção com a US-0091 em `supabase/tests/us-0091-0092-juncao.sql` (as duas
migrations, os dois ensaios e os casos da junção j01 a j08 e k02): **80 de 80 casos com valor esperado
passaram**, mais 7 linhas informativas (de-para). Depois dos ensaios, em produção: 0 empresas e 0
orçamentos de ensaio, 0 Oportunidades em Proposta, as funções e colunas novas (das duas histórias)
não existem, `mark_prospect_won` segue com 3 argumentos, nenhuma renovação criada, as 4 Perdas com
Enviado intactas.

Funções do banco recriadas a partir da versão de **produção** (`pg_get_functiondef`):
`mark_prospect_won` (ganha `p_budget_id`), `prospects_outcome_rules` (Ganho também de `proposta`) e
`budgets_nasce_na_oportunidade` (nasce também em `proposta`). As demais são novas.

Testes (vitest, um arquivo por vez, depois da junção): `src/test/proposta.regras.test.ts` (33),
`src/test/proposta.tela.test.tsx` (22), `src/test/proposta.servicos.test.ts` (10),
`src/test/proposta.mcp.test.ts` (20), e os da US-0091 `servico-da-oportunidade.regras` (14),
`servico-da-oportunidade.telas` (13) e `mcp-prospeccao.servico` (7), todos passam. `e2e/proposta-e-ganho.spec.ts` e o Supabase
falso atualizados (condições no diálogo e `p_budget_id`), **não rodados** (a suíte pesada fica para o
ok do Victor). tsc do app 0 erros; typecheck do MCP com 1 erro, o mesmo do `main` (`tipo_conta`);
complexidade ≤ 7 nas funções novas e alteradas (as que passam de 7 nos arquivos tocados já passavam
antes: `Ficha`, `ProspectKanbanCard`, `handleDragEnd`, o handler de `move_contact_stage` e outras).

**Compatibilidade com o front em produção** (ADR-0026, a migration roda no build): um deploy só.
`mark_prospect_won` passa a ter 4 argumentos (`p_budget_id` com DEFAULT NULL) e a de 3 é apagada,
para o PostgREST não ficar com duas sobrecargas ambíguas: a chamada do front antigo, com 3
argumentos nomeados, cai na nova (ensaio r12). O Ganho do front antigo vem de Reunião feita ou
qualificada e já é recusado com a frase do PU001; em Proposta com um Enviado, o banco aceita sem
escolha. A escolha chega ao gatilho pela marca de transação `pulse.orcamento_do_ganho`, que
`orcamento_do_ganho` confere (o escolhido precisa ser Enviado da própria Oportunidade). Na janela, o
front antigo não mostra Proposta nas colunas (a ficha mostra a etapa crua).

| Cenário / decisão | Como foi feito | Prova |
|---|---|---|
| 1. Enviar leva a Proposta | Gatilho `budgets_enviado_leva_a_proposta` (AFTER UPDATE OF status): qualificada vai a `proposta`. Vale para o prorrogar e o cron | ensaio r01, r10c; e2e |
| 2. Mover para Proposta confirma o envio | Banco: `prospects_proposta_exige_orcamento_enviado` (UPDATE) e `_ao_nascer` (INSERT), só com usuário. Tela: `ConfirmarAcao` "O orçamento já foi enviado ao cliente?" → `enviar_orcamento`. MCP: `move_contact_stage` com `orcamento_enviado` | ensaio r02 a r05, r07; tela "Cenário 2" (4); MCP "move_contact_stage para Proposta" (3); e2e |
| Decisão 1. Proposta sem volta | Sai `budgets_sem_enviado_devolve_a_oportunidade`. Gatilho `prospects_de_proposta_so_para_ganho_ou_perda` (BEFORE UPDATE OF stage, só com usuário, antes do BANT pelo nome): "Da Proposta, a Oportunidade só sai para Ganho ou Perda." (PU001). Tela: `travaDaProposta` no arrasto do quadro, e o "Voltar para…" some em Proposta (`previousStagesOf`). MCP: `move_contact_stage` recusa antes do banco. BANT: a origem `proposta` deixa de dispensar | ensaio r06, r06b, r08, r09, r10; regras "Proposta sem volta" (2) e "BANT"; serviços "de Proposta não se volta"; MCP "Proposta sem volta" (2) |
| Decisão 2. Aviso do orçamento vencido ou recusado | Coluna `budgets.estado_da_versao_anterior` + gatilho `budgets_lembra_a_versao_anterior` (a nova versão em Rascunho lembra como a anterior terminou). Regra pura `avisoDaProposta`/`orcamentoDoAviso` em `src/lib/prospecting/proposta.ts`, usada no card (`useAvisosDaProposta`, uma consulta por quadro) e na ficha (`AvisoDaPropostaNaFicha`: "Nova versão" ou "Abrir orçamento", e "Marcar perda"). MCP: linha "Aviso" no `get_contact` | ensaio r10b, r10c; regras "Decisão 2" (6); tela "Decisão 2" (5); MCP "get_contact" (2) |
| 4. Ganho é o aceite do Enviado | `prospects_ganho_pelo_orcamento` (só com usuário) e `prospects_ganho_aceita_o_orcamento` (aceita na mesma transação). Tela: `ProspectWonDialog` com o valor do orçamento. MCP: `mark_contact_won` recusa antes do banco | ensaio r11 a r18; tela "Cenário 4" (3); MCP "mark_contact_won" (3); e2e |
| Decisão 4. Ganho com o orçamento escolhido | `mark_prospect_won(…, p_budget_id)`; com mais de um Enviado sem escolha, o banco recusa ("Com mais de um orçamento enviado, escolha qual o cliente aceitou."). Tela: `EscolhaDoGanho` (rádio com mais de um Enviado; condições e valores com um). "Aceito" na página do orçamento abre o `ProspectWonDialog` com ele; fechar não grava nada. MCP: `orcamento_id` em `mark_contact_won` | ensaio r12, r16, r21, r22, r23; regras (3); tela "Decisão 4" (5); serviços (2); MCP "mais de um Enviado" (4); e2e (não rodado) |
| Decisão 3. Desfazer Ganho volta a Proposta | Gatilhos `prospects_desfazer_ganho_sem_orcamento` (Ganho antigo sem orçamento vai a qualificada) e `prospects_desfazer_ganho_devolve_o_orcamento` (Aceito volta a Enviado). Tela: `useDesfazerGanho`. MCP: `undo_contact_win` | ensaio r25, r26, r27; serviços "Desfazer Ganho" (2) |
| 5. Perda recusa | `prospects_perda_recusa_o_orcamento`: todo Enviado vira Recusado com `motivo_da_recusa` | ensaio r19a, r19b |
| Reabrir a Perda que estava em Proposta | `reopen_contact` leva a A abordar (regra de antes); o orçamento segue Recusado, com o motivo. Voltar a Proposta pede qualificar (BANT), nova versão e envio | ensaio r19c |
| 6. As que já existem (de-para) | Qualificadas com Enviado vão a `proposta` (com a data do envio no histórico); os 4 Enviados de Perdas viram Recusado com o motivo da Perda; os 4 em Respondeu/Reunião feita ficam | ensaio r20, r28, r29; Ganhos antigos intactos (r17) |
| Decisão 6. Motivo da recusa no orçamento | `MotivoDaRecusa` em `AcoesDoOrcamento` | tela "Decisão 6" |
| Decidido 8. Os outros Enviados viram Recusado no Ganho | `prospects_ganho_aceita_o_orcamento` aceita o escolhido e recusa os outros Enviados da Oportunidade com `motivo_da_recusa = 'outra_versao_aceita'` (no CHECK, fora da lista de Perda). Tela: "Motivo: Outra versão aceita" (`rotuloDoMotivoDaRecusa`). MCP: `mark_contact_won` diz quantos viraram Recusado | ensaio r22; regras (2); tela "Decisão 6" (1); MCP (2) |
| Decidido 9. Ganho só sai por Desfazer ou Perda | Gatilho `prospects_de_ganho_so_por_desfazer_ou_perda` (BEFORE UPDATE OF stage, só com usuário): de `ganho` só para `proposta` (o Desfazer) ou `descartado`, "Do Ganho, a Oportunidade só sai por Desfazer ganho ou Perda." (PU001). Tela: o "Voltar para…" some no Ganho (`previousStagesOf`) e o arrasto recusa com a frase (`travaDoGanho`). MCP: `move_contact_stage` recusa antes do banco (`exigirSaidaDoGanho`) e aponta `undo_contact_win` ou `discard_contact` | ensaio r30, r30b, r30c; junção c13a, c13; regras (3); MCP (2) |
| Decidido 10. Aceito pede a qualificação antes | Gatilho `budgets_aceito_pede_proposta` (BEFORE UPDATE OF status, pessoa pelo `auth.uid()`, porque o aceite passa por função SECURITY DEFINER): Aceito de orçamento de Oportunidade fora de Proposta ou Ganho é recusado, "Qualifique a Oportunidade e envie o orçamento antes de registrar o aceite." (PU001). Tela: o "Aceito" fica travado, com o motivo no tooltip (`travaDoAceito`); o "Recusado" segue livre | ensaio r31, r31b, r31c; regras (4); tela "Decisão 4" (3) |
| Junção US-0091: serviço em Proposta | 180000 recria `prospects_exige_servico` e os três gatilhos a partir da 170000, com `proposta`: entrar em Proposta sem serviço, nascer em Proposta sem serviço e tirar o serviço em Proposta são recusados, com a frase própria ("…para levá-la a Proposta.", "…em Proposta não fica sem serviço."). O envio por pessoa de orçamento de qualificada sem serviço é recusado (`budgets_enviado_leva_a_proposta`). MCP: `move_contact_stage` para Proposta leva `servico_id`; tela e MCP do Ganho gravam o serviço antes, se faltar | junção j01 a j08, k02; tela 0091 "Cenário 4" (2); MCP (2) |

### Decisões tomadas na implementação (sem regra nova)

1. O Ganho aceita o Enviado ou um orçamento já Aceito (aceito na página do orçamento): a história só
   recusa "sem orçamento" e "só Rascunho". ~~Com vários Enviados, vale o mais recente.~~ Com vários
   Enviados, a pessoa escolhe (decidido em 03/12/2026).
2. A Perda recusa todo Enviado da Oportunidade, de qualquer etapa ("não sobra orçamento enviado").
3. ~~A devolução do Cenário 3 não acontece se existir um orçamento Aceito.~~ Sem devolução desde a decisão 4.
4. O orçamento continua podendo nascer com a Oportunidade em Proposta (já valia para a qualificada
   que tinha um Enviado).
5. ~~Voltar de Proposta para Oportunidade qualificada é correção e não passa pelo BANT.~~ Sem volta desde a decisão 4.
6. O modo sem orçamento do `CloseBusinessDialog` ficou só para os Ganhos de antes da história (2 sem
   orçamento e sem projeto).
7. Métricas: Proposta conta como etapa alcançada (reunião feita e qualificada); nenhum passo novo no
   funil das métricas.

### Decididos (Victor Couto, 03/12/2026)

1. **Desfazer Ganho** volta a Oportunidade para Proposta e devolve o orçamento a Enviado.
2. **Aceito leva ao Ganho.** Registrar "Aceito" na página do orçamento abre o diálogo do Ganho.
   Arrastar o card para Ganho também abre o diálogo: com mais de um orçamento Enviado, ele pergunta
   qual foi aceito; com um só, pede para confirmar que as condições e os valores do orçamento estão
   corretos.
3. **Nova versão do único Enviado:** a Oportunidade fica em Proposta, com o aviso até a nova versão
   ser enviada (decisão 4).
4. **4 orçamentos Enviados em Perdas antigas** viram Recusado num de-para, com o motivo da Perda
   (mesma regra da decisão 3).
5. **4 Enviados em Oportunidades em Respondeu/Reunião feita** ficam onde estão: não passaram pela
   qualificação. O próximo envio, depois de qualificar, leva a Proposta.
6. O `motivo_da_recusa` aparece na página do orçamento.
7. O modo sem orçamento do `CloseBusinessDialog` sai quando os 2 Ganhos antigos tiverem projeto
   (fora desta história).
8. **Os outros Enviados quando um é aceito** viram Recusado no mesmo passo do Ganho, com o motivo
   "outra versão aceita". É um motivo próprio, fora da lista de Perda. Vale para tela, MCP e banco.
9. **O Ganho só sai por Desfazer (→ Proposta) ou Perda.** O "Voltar para…" some no Ganho como em
   Proposta. O banco recusa com PU001 qualquer outra saída do Ganho pela pessoa, e o MCP também.
10. **"Aceito" de Oportunidade fora de Proposta** (Respondeu, Reunião feita, qualificada sem envio)
    pede a qualificação antes: o botão fica travado com o motivo no tooltip, e o banco recusa com
    PU001.
11. Itens 3, 4 e 7 do "Para decidir" anterior seguem a recomendação: o aviso "Orçamento em rascunho"
    fica; o Desfazer de Ganho antigo sem orçamento leva à qualificada; quem não tem `orcamento:ler`
    não vê o aviso.
12. O aceite pela API sem passar pelo Ganho (`registrar_resposta_do_orcamento`) fica para a
    TD-0032. Fora de Proposta, ele já é recusado pelo banco (decidido 10).

### Para decidir

1. **3 Oportunidades vão para Proposta sem serviço pelo de-para** ("Empresa teste", "BancoMax
   S.A.", "Indústrias Omega S.A.", ensaio j00a). São qualificadas com Enviado, e nenhum orçamento
   ou projeto delas tem serviço. Em Proposta, o serviço pode ser escolhido na ficha (o Enviado
   delas não tem serviço, então não trava), e o Ganho pede o serviço antes (tela, MCP e banco).
   Recomendação: aceitar e escolher o serviço das 3 na ficha depois do deploy.
2. **5 qualificadas antigas sem serviço** (de-para da US-0091): levar a Proposta, mover ou enviar o
   orçamento é recusado com "Escolha o serviço da Oportunidade para levá-la a Proposta.". Na tela,
   o mover para Proposta não abre o seletor de serviço, como o qualificar abre. Hoje nenhuma delas
   tem Rascunho (j00b). Recomendação: aceitar, porque a escolha é um clique na seção Negócio.
3. **Desfazer Ganho não revive os "outra versão aceita".** O aceito volta a Enviado e os outros
   seguem Recusado. Recomendação: manter. Se o cliente voltar a outra versão, a pessoa faz uma nova
   versão.
4. **Janela do deploy:** o "Desfazer ganho" do front antigo manda `qualificado`. Com a trava do
   Ganho, o banco recusa com a frase até a página recarregar (a migration roda no build).
   Recomendação: aceitar, porque recarregar resolve.

### Integração com a US-0091

- O branch `feat/us-0091-servico-na-oportunidade` (09bf6bb3) foi juntado neste em 03/12/2026
  (merge 5e0119f7). A 170000 (US-0091) roda antes da 180000, e o de-para dela dá serviço às
  qualificadas antes de elas irem para Proposta. **A 170000 não muda.**
- A 180000 recria só `prospects_exige_servico` e os três gatilhos dela
  (`prospects_exige_servico_para_qualificar`, `prospects_exige_servico_ao_nascer_qualificada`,
  `prospects_nao_fica_sem_servico`), partindo da versão da 170000. A mudança é `proposta` no WHEN
  e a frase própria de Proposta. Nenhuma outra função ou gatilho da 0091 é recriado. Sem
  dispensa da origem `proposta`, nem no serviço, nem no BANT. O rollback da 180000 devolve as
  quatro à versão da 170000.
- Conflitos resolvidos somando as duas regras:
  - `move_contact_stage` leva `servico_id`, `orcamento_enviado` e a trava de Proposta;
  - `mark_contact_won` leva `orcamento_id` e `servico_id`;
  - `marcarGanho` e `markProspectWon` gravam o serviço antes do Ganho e mandam `p_budget_id`;
  - o diálogo do Ganho tem a escolha do orçamento e o seletor de serviço;
  - `ETAPAS_COM_SERVICO` inclui `proposta`;
  - o Supabase falso do e2e junta os dois cenários.
- Ensaio da junção da 0091, caso c13 (Desfazer de Ganho antigo sem serviço): pelo decidido 9, a
  volta direta a qualificada é recusada (c13a), e o Desfazer, que passa por Proposta, segue aceito.
- Renovação da US-0043: nasce qualificada com o serviço do projeto, e o envio do orçamento leva a
  Proposta e ao Ganho, com o serviço do projeto (j07, j08).
