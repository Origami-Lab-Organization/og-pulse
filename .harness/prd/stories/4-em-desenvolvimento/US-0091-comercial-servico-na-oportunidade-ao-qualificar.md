# US-0091 — O serviço é escolhido na Oportunidade, ao qualificar

- **Status:** Em desenvolvimento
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
- **E** Ganho antigo sem orçamento ganha o serviço do projeto que ele abriu; sem projeto com serviço
  do catálogo, fica sem serviço (decidido em 03/12/2026);
- **E** a Oportunidade de renovação (US-0043) nasce com o serviço do projeto que a abriu.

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

## Implementação

**Banco:** `supabase/migrations/20261203170000_servico_na_oportunidade.sql` (rollback em
`supabase/rollback/20261203170000_servico_na_oportunidade_rollback.sql`).

- `prospects.service_id` (FK `services`, `ON DELETE SET NULL`, índice). O serviço precisa ser do
  mesmo tenant e, quando é a pessoa quem escolhe, estar ativo (PU001).
- Qualificar e registrar Ganho sem serviço são recusados com PU001, pela pessoa, tanto ao mudar a
  etapa quanto ao criar a Oportunidade já qualificada. A recusa vale quando ela vem de etapa
  anterior. Voltar de Ganho ou Perda é correção, como no BANT, e não pede serviço.
- A Oportunidade qualificada ou em Ganho não fica sem serviço.
- O serviço da Oportunidade não troca se houver orçamento com serviço em Enviado, Vencido ou Aceito,
  incluindo os estados legados. Rascunho e Recusado não travam. Os rascunhos seguem o serviço da
  Oportunidade, junto com o modelo.
- Orçamento:
  - nasce com o serviço da Oportunidade (`budgets_servico_da_oportunidade`, também na versão nova);
  - não pode divergir dela (`budgets_servico_nao_diverge`);
  - de Oportunidade sem serviço, é recusado (`budgets_pede_servico_da_oportunidade`).
- De-para na própria migration: o serviço do orçamento aceito, senão o do vigente. Depois, as que
  ainda ficaram sem serviço ganham o do projeto (`servico_do_projeto`, que lê `projects.service_line`
  como `projeto_no_encerramento_com_renovacao`): a qualificada ou em Ganho, o do projeto que o Ganho
  abriu (`projects.prospect_id`, o primeiro se houver mais de um); a renovação, o do projeto renovado.
- Renovação da US-0043: o gatilho `prospects_de_renovacao_herda_servico` (BEFORE INSERT, antes da
  exigência e da conferência do catálogo pela ordem alfabética) põe o serviço do projeto renovado,
  mesmo que o catálogo o tenha desativado depois. A função `abrir_oportunidade_de_renovacao` não foi
  recriada: a de produção (conferida por `pg_get_functiondef` em 03/12/2026, igual à de
  20261203110000) fica como está, e o gatilho vale para qualquer caminho que crie a renovação. Projeto
  sem serviço do catálogo abre a renovação sem serviço, e a ficha pede.
- Compatibilidade com o front em produção: a migration roda no build (ADR-0026). Durante a janela
  do deploy e das abas abertas, o front antigo, ao qualificar sem serviço, recebe uma frase PU001
  limpa, e recarregar resolve. O cabeçalho da migration explica por que essa saída foi escolhida
  em vez de expandir/contrair.

**Front:**

- Escolha do serviço:
  - `QualificarOportunidadeDialog` (botão de avanço, cabeçalho da ficha e arrastar no quadro);
  - `SeletorDeServico` ("Linha › Serviço");
  - `useServicoSugerido`, que traz o de maior fit, ≥ 20 (ADR-0055).
- `ProspectWonDialog` pede o serviço a quem ainda não tem.
- Card e ficha:
  - o card mostra o serviço no lugar da pista do maior fit;
  - na ficha, o serviço aparece na seção Negócio e trava quando um orçamento sai;
  - "Novo orçamento" só aparece com o serviço escolhido.
- Orçamento:
  - `DadosComerciaisDoOrcamento` vem com o serviço da Oportunidade, com linha e serviço travados;
  - `motivoParaNaoOrcar` e `servicoDoNovoOrcamento` ficam em `salvarOrcamento.ts`.
- Regras em `src/lib/prospecting/servicoDaOportunidade.ts`. A etapa e o serviço vão no mesmo
  UPDATE (`stageUpdate`).

**MCP (TD-0022):**

- `move_contact_stage` e `mark_contact_won` recebem `servico_id`; sem ele, a frase do banco chega
  ao chat.
- `list_prospecting_options` lista os serviços ativos.
- Instruções atualizadas, versão 1.4.0.

**Testes:**

| Cenário | Como foi feito | Prova (teste ou evidência) |
|---|---|---|
| 1 | Gatilhos em `prospects` (PU001 sem serviço, serviço ativo e do tenant); diálogo de qualificar; serviço no card e na ficha; MCP com `servico_id` | `supabase/tests/us-0091-servico-na-oportunidade.sql` c01, c02, c08–c12, c15 — rodado em produção em 03/12/2026 (BEGIN…ROLLBACK), depois do merge do main: 26 de 26 (31 linhas, 5 só informativas: d01, d03, d04, d05 e r00); conferido depois que nada ficou gravado (sem a coluna, sem funções e gatilhos da história, última migration 20261203160000). `src/test/servico-da-oportunidade.telas.test.tsx` (abre a escolha sem mover direto; recusa PU001 por `mensagemParaUsuario`; card e ficha mostram o serviço; Ganho pede o serviço). `src/test/mcp-prospeccao.servico.test.ts` (com e sem serviço, Ganho, lista de serviços). `e2e/servico-na-oportunidade.spec.ts` (qualificar num UPDATE só; recusa do banco com a frase) |
| 2 | `servicoSugerido` sobre `fitsDoCatalogo` (≥ 20); seletor vazio sem fit | `src/test/servico-da-oportunidade.regras.test.ts` (maior nota; sem fit e abaixo de 20, vazio); `servico-da-oportunidade.telas.test.tsx` (vem com o de maior fit; sem fit, vazio e Qualificar desativado; o que a Oportunidade já tem prevalece); e2e (com fit, já escolhido; sem fit, espera a escolha) |
| 3 | Gatilhos em `budgets` (nasce com o serviço; não diverge; pede o serviço) e em `prospects` (travado por Enviado/Vencido/Aceito; rascunhos seguem); formulário com linha e serviço travados | Ensaio c03, c03b, c04, c05, c05b, c06, c07, c14; `servico-da-oportunidade.regras.test.ts` (o que trava; `motivoParaNaoOrcar`; `servicoDoNovoOrcamento`); `servico-da-oportunidade.telas.test.tsx` (orçamento novo com o serviço; linha e serviço não trocam; na ficha, troca até um Enviado); e2e (com orçamento Enviado, o seletor fica desativado) |
| 4 | De-para na migration: pelo orçamento (aceito, senão o vigente; Recusado fora) e, depois, pelo projeto do Ganho; renovação herda o serviço do projeto; Ganho sem orçamento nem projeto com serviço fica sem serviço; a próxima mudança para qualificado em diante pede o serviço (Perda não) | Ensaio d01–d06, c10, c11, c13, c15, c16, c16b, c17, c17b. Em produção (ensaio de 03/12/2026, depois do merge do main): das 49 qualificadas ou em Ganho, **0** ganharam serviço pelo orçamento (os 26 com orçamento só têm orçamentos sem serviço) e **29 Ganhos** ganharam o serviço do projeto (d05; nenhum Ganho tem projetos com serviços diferentes; em 1 o serviço do projeto está desativado no catálogo, e fica assim mesmo). Ficam sem serviço 8 qualificadas e 12 Ganhos. Renovações abertas em produção: 0. A renovação de um projeto com serviço nasce com ele (c16b); a de projeto sem serviço do catálogo nasce sem (c17b) |

- **Verificações (03/12/2026, depois do merge do main e das decisões; sem suíte completa nem e2e, para
  não pesar a máquina do Victor):**
  - `tsc` do app sem erros;
  - vitest só da história, um arquivo por vez: `servico-da-oportunidade.regras` 14 de 14,
    `servico-da-oportunidade.telas` 13 de 13, `mcp-prospeccao.servico` 7 de 7;
  - typecheck do MCP: 1 erro, antigo (`index.ts:299`, de 23/09/2026), fora da história.
- **Verificações (antes do merge):**
  - `tsc` sem erros;
  - vitest: 110 arquivos, 1239 testes verdes;
  - ESLint: 0 avisos nas linhas novas;
  - complexidade ≤ 7 nas funções novas, e nenhuma função tocada passou do que tinha;
  - `vite build` ok;
  - e2e: 4 de 4 do spec novo, e a suíte inteira com 27 de 27 (porta 8091, Supabase falso, `--workers=2`; com mais workers, specs de Feriados e Perfis estouram tempo por carga da máquina, e passam isolados).
  - O typecheck do MCP tem 6 erros, os mesmos do `main`.
- **Commits / PR:** branch `feat/us-0091-servico-na-oportunidade`. Sem PR por enquanto.
- **Implantada em:** —

## Decididos (Victor Couto, 03/12/2026: seguir as quatro recomendações)

Feito: 1 e 2 na migration (seção 6) e no ensaio; 3 e 4 ficam como estavam.

1. **Ganhos antigos com projeto.** O de-para pelo orçamento não achou nada em produção: os
   orçamentos antigos não têm serviço. 29 Ganhos têm projeto com serviço do catálogo
   (`projects.service_line`).
   **Recomendação:** completar o de-para com o serviço do projeto do Ganho, numa migration
   pequena, com ensaio.
2. **Renovação da US-0043.** A Oportunidade de renovação nasce qualificada sem serviço; o gatilho
   de INSERT só pede o serviço da pessoa, e a renovação nasce por função do banco.
   **Recomendação:** a renovação herda o serviço do projeto que a abriu.
3. **"Enviado" inclui Vencido.** Foi interpretado assim: um orçamento Vencido saiu para o cliente
   e trava a troca; Recusado não trava.
   **Recomendação:** manter.
4. **Orçamento de Oportunidade sem serviço é recusado.** Isso inclui as qualificadas antigas sem
   serviço: a tela esconde "Novo orçamento" até alguém escolher o serviço na ficha.
   **Recomendação:** manter, porque a escolha é um clique na seção Negócio.

## Junção com a US-0092 (registro)

O Victor decidiu (03/12/2026) que a Oportunidade nunca volta de Proposta para qualificada. Então
`prospects_exige_servico_para_qualificar` não precisa dispensar a origem `proposta`. Na junção com a
US-0092 (migration 20261203180000), `prospects_nao_fica_sem_servico` deve valer também na etapa
`proposta`: o WHEN dele passa a `NEW.stage IN ('qualificado', 'proposta', 'ganho')`, e
`prospects_exige_servico` ganha a frase da etapa Proposta. A 20261203180000 não recria
`abrir_oportunidade_de_renovacao` nem toca no serviço (conferido em 03/12/2026).

**Feito na junção (03/12/2026).** O branch desta história foi juntado no da US-0092 (merge
5e0119f7). A 170000 não mudou. A 180000 recria `prospects_exige_servico` e os três gatilhos a partir
da versão da 170000:

- `proposta` entra no WHEN;
- há frases próprias de Proposta;
- a origem `proposta` não tem dispensa.

O envio de orçamento de qualificada sem serviço pela pessoa é recusado, porque levaria a
Oportunidade a Proposta sem serviço. Desde a US-0092, o Ganho sai de Proposta com o orçamento
Enviado e só volta por Desfazer. Por isso o caso c13 do ensaio passou a usar o Desfazer, e a volta
direta para qualificada é recusada (c13a). O ensaio único das duas migrations
(`supabase/tests/us-0091-0092-juncao.sql`) teve 80 de 80 casos certos: os 27 desta história, os 41
da US-0092 e 12 da junção. Os testes desta história foram adaptados ao Ganho pelo orçamento e
passam: regras 14, telas 13, MCP 7.

O de-para levou 3 Oportunidades a Proposta sem serviço, e 5 qualificadas antigas seguem sem
serviço. Os dois casos estão em "Para decidir" na US-0092.
