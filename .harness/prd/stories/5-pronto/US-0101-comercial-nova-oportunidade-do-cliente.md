# US-0101 — Nova Oportunidade de quem já é cliente, já qualificada

- **Status:** Pronto (PR #204, mesclado em 05/12/2026)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Comercial (com a entrada pelo projeto, em Projetos)
- **Pipe:** os que começam no Comercial (Projetos e Fomento para clientes)
- **Épico:** Do Pipeline ao fim do projeto
- **Prioridade:** 1
- **Pedida por / em:** Victor Couto, 05/12/2026
- **Aprovada por / em:** Victor Couto, 05/12/2026
- **Relacionadas:** US-0043 (Oportunidade de renovação), US-0038 (BANT para qualificar), US-0091
  (serviço ao qualificar), US-0100 (título pela empresa), ADR-0054, ADR-0056

## Descrição

**Como** pessoa do comercial, ou GP do projeto,
**quero** abrir uma Oportunidade para um cliente que pediu extensão ou contrato novo direto em
"Oportunidade qualificada", comprovando só Budget e Timing,
**para** não levar quem já é cliente pelas etapas de quem ainda não conhecemos.

### Contexto

- **Hoje:** na página de uma empresa cliente, "Nova Oportunidade" leva a empresa para
  Qualificação, como se fosse nova; dali ela segue A abordar, Em cadência, Respondeu, Reunião… até
  juntar BANT 75 só com evidências aceitas. Com uma Oportunidade em andamento, o botão vira "Abrir
  Oportunidade" e não há como abrir uma segunda.
- **Só a renovação (US-0043) nasce qualificada:** aberta pelo GP no projeto, nos últimos dias antes
  do fim (prazo da US-0098), uma vez por projeto, sem BANT, pela função do banco.
- **Números de 05/12/2026 (Origami):** 29 empresas clientes. 7 delas têm Oportunidade aberta (8
  Oportunidades), todas andando pelas etapas de empresa nova (Qualificação, Respondeu, Reunião).
  10 Ganhos foram de empresas que já tinham Ganho antes. Nenhum perfil com `projeto:editar` deixa de
  ter "Editar empresas e oportunidades".
- **Exemplo:** a Prumo, cliente com projeto em andamento, pediu extensão do contrato ou um contrato
  novo.

### Escopo

- **Inclui:**
  - **Página da empresa cliente** (Cliente ativo ou Já foi cliente, a relação da carteira,
    ADR-0056): "Nova Oportunidade" oferece dois caminhos, "Do zero" (a Qualificação de hoje) e "Já
    qualificada" (decisões 2 e 5). Fica disponível também com outra Oportunidade em andamento.
  - **Projeto** (de cliente, nunca interno nem produto, em andamento: Planejamento, Entrega de Valor
    ou Encerramento): "Nova Oportunidade" abre a extensão, já qualificada, para o GP que gere o
    projeto (decisões 2 e 6).
  - **O formulário da qualificada** pede: serviço (obrigatório, como ao qualificar), Budget e Timing
    confirmados, com texto e fonte (decisão 3), nome da Oportunidade (opcional) e responsável (quem
    abre, trocável).
  - **Authority e Need** entram sozinhos como evidência confirmada, com a fonte "Cliente: <relação>"
    (decisão 4), e aparecem no BANT.
  - **Pelo projeto**, o formulário já vem com o nome "Extensão — <projeto>", o serviço do projeto e o
    GP como responsável, tudo trocável; a Oportunidade fica ligada ao projeto, e o projeto mostra as
    Oportunidades de extensão abertas, com o link (decisão 6).
  - A Oportunidade nasce com alavanca Expansão e aparece no quadro, na ficha e na página da empresa
    como qualquer outra; o aviso de "outra Oportunidade em andamento" vale para ela.
  - No banco: a Oportunidade nasce por função do banco que confere a empresa cliente (ou o projeto),
    o serviço, as evidências de B e T e a permissão de quem chama; grava a Oportunidade e as quatro
    evidências numa transação. As travas do BANT e do serviço continuam iguais para todo o resto.
- **Não inclui:**
  - A ficha antiga do cliente (`/clients/:id`), aberta só por quem não lê o Comercial.
  - O chat: abrir Oportunidade de cliente pelo MCP fica para depois.
  - Contatos no formulário: entram depois, na ficha, como hoje.
  - Aviso no sino quando o GP abre a extensão.
  - Mudar a renovação (US-0043), que continua como está.
  - Mexer nas 8 Oportunidades de clientes que já estão andando.

## Critérios de aceite

**Cenário 1: os dois caminhos na página da empresa cliente**

- **Dado** uma empresa Cliente ativo ou Já foi cliente, e uma pessoa com "Editar empresas e
  oportunidades";
- **Quando** ela clica em "Nova Oportunidade" na página da empresa;
- **Então** escolhe entre "Do zero", que abre a Qualificação de hoje, e "Já qualificada", que abre
  o formulário;
- **E** com outra Oportunidade em andamento, "Abrir Oportunidade" continua sendo a ação principal e
  "Nova Oportunidade" fica disponível ao lado.

**Cenário 2: empresa que não é cliente**

- **Dado** uma empresa sem Ganho nem projeto (só abordada, ou só com orçamento);
- **Então** "Já qualificada" não aparece, e o caminho continua o de hoje (Mover para qualificação);
- **E** o banco recusa a função para essa empresa, com uma frase que diz por quê.

**Cenário 3: abrir com Budget e Timing confirmados**

- **Dado** o formulário, com o serviço escolhido e Budget e Timing confirmados, cada um com texto e
  fonte;
- **Quando** a pessoa confirma;
- **Então** a Oportunidade nasce em "Oportunidade qualificada", com o serviço, o nome (se houver), o
  responsável e a alavanca Expansão;
- **E** o BANT mostra Budget e Timing com o texto e a fonte informados, e Authority e Need
  confirmados com a fonte "Cliente: <relação>" (ex.: "Cliente ativo, projeto Portal");
- **E** a ficha abre logo em seguida.

**Cenário 4: sem serviço, ou sem a fonte de B ou T**

- **Dado** o formulário sem serviço, ou com Budget ou Timing sem texto ou sem fonte;
- **Então** "Abrir Oportunidade" fica desabilitado, e o banco também recusa.

**Cenário 5: o serviço já vem sugerido na página da empresa**

- **Dado** uma empresa cliente com projeto;
- **Então** o serviço vem com o do projeto mais recente; sem projeto, com o de maior fit, como ao
  qualificar; a pessoa pode trocar.

**Cenário 6: a extensão pelo projeto**

- **Dado** o GP de um projeto de cliente em Planejamento, Entrega de Valor ou Encerramento;
- **Quando** ele clica em "Nova Oportunidade" no projeto;
- **Então** o formulário vem com o nome "Extensão — <projeto>", o serviço do projeto e ele como
  responsável, e pede Budget e Timing confirmados;
- **E** ao confirmar, a Oportunidade nasce qualificada, ligada ao projeto.

**Cenário 7: o projeto mostra a extensão**

- **Dado** um projeto com Oportunidade de extensão aberta;
- **Então** o projeto mostra a Oportunidade, com a etapa e o link para a ficha;
- **E** quando ela termina em Ganho ou Perda, sai da lista do projeto.

**Cenário 8: projeto que não abre extensão**

- **Dado** um projeto Concluído, Cancelado, interno ou produto;
- **Então** "Nova Oportunidade" não aparece no projeto, e o banco recusa;
- **E** para o cliente de um projeto concluído, o caminho é a página da empresa.

**Cenário 9: duas Oportunidades do mesmo cliente**

- **Dado** a Prumo com uma Oportunidade em andamento;
- **Quando** alguém abre outra, "Extensão — Portal";
- **Então** as duas aparecem no quadro com "Prumo" no título, distinguidas pelo serviço e pelo nome
  (US-0100), e o aviso de "outra Oportunidade em andamento" aparece nas duas.

**Cenário 10: o resto do caminho é o de sempre**

- **Dado** a Oportunidade aberta por qualquer das duas portas;
- **Então** ela segue para Proposta com o orçamento enviado e termina em Ganho ou Perda, com as
  mesmas regras de qualquer Oportunidade qualificada.

**Cenário 11: acesso**

- **Dado** uma pessoa sem "Editar empresas e oportunidades", ou que não gere o projeto;
- **Então** a ação não aparece na tela correspondente, e o banco recusa a função.

## Decisões (Victor Couto)

1. (05/12/2026) Nasce qualificada com BANT simplificado: pede evidência de Budget e Timing; Authority
   e Need vêm do relacionamento com o cliente.
2. (05/12/2026) O botão "Nova Oportunidade" abre a opção de uma do zero ou já qualificada, na página
   do cliente, e também dentro do projeto, como forma de extensão.
3. (05/12/2026) Budget e Timing contam como "Confirmado", com texto e fonte, como a confirmação do
   BANT de hoje. Indício não basta.
4. (05/12/2026) Authority e Need são gravados sozinhos como evidência confirmada, com a fonte
   "Cliente: <relação>", visíveis no BANT. A trava do banco não ganha exceção.
5. (05/12/2026) Na página do cliente, o caminho pela Qualificação continua, como a opção "Do zero"
   do mesmo botão.
6. (05/12/2026) Pelo projeto: só em projeto de cliente em andamento ou no encerramento. A
   Oportunidade fica ligada ao projeto, nasce com o nome "Extensão — <projeto>" e o serviço do
   projeto (trocáveis), o GP como responsável, e o projeto mostra a Oportunidade de extensão com o
   link.

## Pontos em aberto

### Decisões pendentes

Nenhuma.

### Hipóteses para validar

Nenhuma.

### Provocações para produto

- O chat poderia abrir a Oportunidade do cliente ("a Prumo quer estender, budget de 80 mil para
  janeiro"). Fica para uma história própria, se o uso pedir.
- A renovação (US-0043) e a extensão pelo projeto fazem quase a mesma coisa por portas diferentes.
  Juntar as duas é assunto para quando houver uso das duas.
- O comercial não fica sabendo quando o GP abre a extensão, a não ser pelo quadro. Um aviso no sino
  pode vir com feedback.

## Contexto técnico

- **Comportamento atual:** PROVADO em 05/12/2026, por leitura do código e consulta ao banco.
  - "Nova Oportunidade" da empresa cliente: `AcaoPrincipal` em
    `src/components/prospeccao/empresa/AcoesDaEmpresa.tsx`, só na fase `CLIENTE` (sem Oportunidade
    ativa), abre `ColocarParaAbordarDialog` (Qualificação). Fase: `faseDaEmpresa`
    (`src/lib/prospecting/faseDaEmpresa.ts`), relação da carteira `RELACOES_DA_CARTEIRA`. A lista de
    Clientes abre a página da empresa para quem lê o Comercial.
  - Trava do BANT: `prospects_exige_bant_para_qualificar` (20261124100000; no INSERT desde
    20261203110000), nota comprovada ≥ 6 de 8 (confirmado 2, indício 1), sem "Não atende"; vale só
    para `authenticated`/`anon`. Com as quatro letras confirmadas, a nota é 100.
  - Trava do serviço ao nascer qualificada: `prospects_exige_servico_ao_nascer_qualificada`
    (20261203180000).
  - Evidências: `prospect_bant_evidencias` (letra, estado, texto, fonte obrigatória no confirmado,
    origem `pessoa`/`ia`, situação).
  - Precedentes: `abrir_oportunidade_de_renovacao` e `exigir_quem_gere_o_projeto` (definer,
    20261203110000); a renovação liga a Oportunidade ao projeto por `prospects.renovacao_do_projeto_id`.
  - Fase do projeto: `portfolio_stage` (`planning`, `value_delivery`, `results_presentation`,
    `learning_case`, `completed`) e `cancelled_at`; "em andamento" é `emAndamento`
    (`src/lib/projetoEmAndamento.ts`).
- **Superfície:**
  - Banco: coluna `prospects.extensao_do_projeto_id` (FK para `projects`, `ON DELETE SET NULL`);
    funções definer `abrir_oportunidade_do_cliente` (empresa; `prospeccao:editar`) e
    `abrir_extensao_do_projeto` (projeto; quem gere o projeto, como a renovação), as duas com
    `assert_tenant_access`, serviço ativo e B/T confirmados com fonte, gravando a Oportunidade e as
    quatro evidências numa transação; erros em `PU001`.
  - Tela: `AcoesDaEmpresa` (os dois caminhos), diálogo novo da Oportunidade qualificada (serviço com
    `SeletorDeServico`, B e T, nome, responsável), a ação e a lista de extensões no projeto, hooks e
    services.
  - Documentos: glossário (Oportunidade de cliente e extensão), matriz de capacidades (as funções
    novas), ajuda.
- **Restrições:**
  - Complexidade até 7; tipos de props em `src/types`; tokens do tema; sem texto explicativo na
    tela; nomenclatura Oportunidade/Pipeline.
  - As travas do BANT e do serviço continuam iguais para todo o resto.
  - Migration com ensaio em BEGIN…ROLLBACK; mesclar aplica.
- **Provas esperadas:**
  - Ensaio no banco: abre pela empresa cliente e pelo projeto com B e T; recusa para empresa não
    cliente, projeto concluído/cancelado/interno, sem serviço, sem fonte em B ou T, e para quem não
    tem a permissão ou não gere o projeto.
  - Vitest: os dois caminhos por fase (cliente sem e com Oportunidade ativa, não cliente, sem
    permissão); o formulário (desabilitado sem serviço/B/T; sugestões da empresa e do projeto); a
    ação e a lista no projeto por fase; as chamadas das funções.
  - e2e: abrir pela página da empresa e pelo projeto e ver a ficha qualificada.

## Implementação

- **Branch:** `feat/us-0101-oportunidade-do-cliente`.
- **Banco** (`20261205120000_oportunidade_do_cliente.sql`, rollback em `supabase/rollback/`):
  - `prospects.extensao_do_projeto_id` (FK `projects`, `ON DELETE SET NULL`, índice parcial).
  - `relacao_de_cliente_da_empresa` (interna): a regra da relação (`_shared/relacao.ts`) pela raiz
    do CNPJ — projeto do cliente ou da Oportunidade, Ganho ou "Cliente antes do Pulse"; devolve a
    relação, o projeto mais recente, o serviço dele e a fonte de A e N.
  - `cliente_da_empresa` (tela, `prospeccao:ler`): com Oportunidade em andamento, a relação da Base
    mostra "Sendo abordada" e esconde o cliente; esta função responde se a empresa é cliente.
  - `gravar_oportunidade_qualificada_do_cliente` (interna): confere serviço ativo, B e T com texto e
    fonte, limites e responsável do tenant; grava a Oportunidade (qualificada, Expansão) e as quatro
    evidências numa transação.
  - `abrir_oportunidade_do_cliente` (empresa, `prospeccao:editar`) e `abrir_extensao_do_projeto`
    (projeto, `exigir_quem_gere_o_projeto`; recusa concluído, cancelado, interno e produto; a empresa
    vem de `empresa_do_cliente_do_projeto`). Erros em `PU001`.
- **Tela:**
  - Página da empresa (`AcoesDaEmpresa`): cliente sem Oportunidade em andamento → "Nova
    Oportunidade" com "Do zero" e "Já qualificada"; com Oportunidade em andamento (ou em
    Qualificação) → a ação de sempre e, ao lado, "Nova Oportunidade" só com "Já qualificada" ("Do
    zero" sairia recusado: a Qualificação não abre uma segunda). Não cliente → como antes.
  - `OportunidadeQualificadaDialog`: serviço (`SeletorDeServico`), Budget e Timing (o que sabemos e
    fonte), nome e responsável; desabilitado até completar; ao abrir, a ficha.
  - Projeto: "Nova Oportunidade" nas ações do cabeçalho (`NovaOportunidadeDoProjeto`) e "Oportunidades
    de extensão" na Visão Geral (`ExtensoesDoProjeto`), nas duas versões (com e sem valores).
  - Regras em `src/lib/prospecting/oportunidadeDoCliente.ts`; serviço
    `oportunidadeDoClienteService.ts`; hooks `useOportunidadeDoCliente.ts`; tipos
    `src/types/oportunidadeDoCliente.ts`.
- **Provas:**
  - Ensaio no banco de produção, em BEGIN…ROLLBACK (`supabase/tests/us-0101-oportunidade-do-cliente.sql`),
    05/12/2026: 24 de 24. t18 (quem edita projeto sem gerir aquele) não se aplicou: no tenant, todos
    com `projeto:editar` gerem o projeto escolhido; a recusa vem de `exigir_quem_gere_o_projeto`, a
    mesma da renovação (ensaio US-0043 r03). Não há serviço inativo no tenant (t10 sem caso).
  - Vitest: `us-0101.oportunidade-do-cliente.test.tsx` (25).
  - e2e: `oportunidade-do-cliente.spec.ts` (5: extensão pelo projeto; projeto concluído sem a ação;
    cliente com Oportunidade em andamento abre outra pela página da empresa; cliente sem Oportunidade
    vê "Do zero" e "Já qualificada"; não cliente segue para a Qualificação). Suíte e2e inteira: 50 de 50.
  - O e2e achou um defeito: o quadro só abre a ficha pelo link se a Oportunidade estiver na lista
    guardada, que ainda não tinha a nova. Ao abrir, a lista guardada sai e o quadro a carrega de novo.
- **Docs:** glossário, matriz de capacidades (duas linhas) e ajuda (Clientes).
