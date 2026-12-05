# US-0101 — Nova Oportunidade de quem já é cliente, já qualificada

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** EM REFINAMENTO (4 decisões pendentes, em "Pontos em aberto")
- **Módulo:** Comercial
- **Pipe:** os que começam no Comercial (Projetos e Fomento para clientes)
- **Épico:** Do Pipeline ao fim do projeto
- **Prioridade:** 1
- **Pedida por / em:** Victor Couto, 05/12/2026
- **Aprovada por / em:** —
- **Relacionadas:** US-0043 (Oportunidade de renovação), US-0038 (BANT para qualificar), US-0091
  (serviço ao qualificar), US-0100 (título pela empresa), ADR-0054, ADR-0056

## Descrição

**Como** pessoa do comercial,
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
  - Em empresa cliente (Cliente ativo ou Já foi cliente, a relação da carteira, ADR-0056), "Nova
    Oportunidade" abre a Oportunidade já em "Oportunidade qualificada" (decisão D).
  - O formulário pede: serviço (obrigatório, como ao qualificar), Budget e Timing com a evidência de
    cada um (decisão B), nome da Oportunidade (opcional) e responsável (quem abre, trocável).
  - Authority e Need entram pelo relacionamento com o cliente (decisão C).
  - A Oportunidade nasce com alavanca Expansão e aparece no quadro, na ficha e na página da empresa
    como qualquer outra; o aviso de "outra Oportunidade em andamento" vale para ela.
  - A ação fica disponível mesmo com outra Oportunidade em andamento na empresa.
  - No banco: a Oportunidade nasce por uma função que confere que a empresa é cliente, o serviço, as
    evidências de B e T e a permissão de quem chama; a trava do BANT continua valendo para todo o
    resto.
- **Não inclui:**
  - Abrir pelo projeto ou pela ficha do cliente (decisão A).
  - O chat: abrir Oportunidade de cliente pelo MCP fica para depois.
  - Contatos no formulário: entram depois, na ficha, como hoje.
  - Mudar a renovação (US-0043), que continua como está.
  - Mexer nas 8 Oportunidades de clientes que já estão andando.

## Critérios de aceite

**Cenário 1: a ação na empresa cliente**

- **Dado** uma empresa Cliente ativo ou Já foi cliente, e uma pessoa com "Editar empresas e
  oportunidades";
- **Quando** ela abre a página da empresa;
- **Então** há "Nova Oportunidade", que abre o formulário da Oportunidade qualificada;
- **E** com outra Oportunidade em andamento, "Abrir Oportunidade" continua sendo a ação principal e
  "Nova Oportunidade" fica disponível ao lado ou no menu.

**Cenário 2: empresa que não é cliente**

- **Dado** uma empresa sem Ganho nem projeto (só abordada, ou só com orçamento);
- **Então** a ação não aparece, e o caminho continua o de hoje (Mover para qualificação);
- **E** o banco recusa a função para essa empresa, com uma frase que diz por quê.

**Cenário 3: abrir com Budget e Timing comprovados**

- **Dado** o formulário, com o serviço escolhido e Budget e Timing com a evidência de cada um;
- **Quando** a pessoa confirma;
- **Então** a Oportunidade nasce em "Oportunidade qualificada", com o serviço, o nome (se houver), o
  responsável e a alavanca Expansão;
- **E** o BANT dela mostra Budget e Timing com o texto e a fonte informados, e Authority e Need pelo
  relacionamento com o cliente;
- **E** a ficha abre logo em seguida.

**Cenário 4: sem serviço, ou sem evidência de B ou T**

- **Dado** o formulário sem serviço, ou sem a evidência de Budget ou de Timing;
- **Então** "Abrir Oportunidade" fica desabilitado, e o banco também recusa.

**Cenário 5: o serviço já vem sugerido**

- **Dado** uma empresa cliente com projeto;
- **Então** o serviço vem escolhido com o do projeto mais recente; sem projeto, com o de maior fit,
  como ao qualificar; a pessoa pode trocar.

**Cenário 6: duas Oportunidades do mesmo cliente**

- **Dado** a Prumo com uma Oportunidade em andamento;
- **Quando** a pessoa abre outra, "Extensão do contrato";
- **Então** as duas aparecem no quadro com "Prumo" no título, distinguidas pelo serviço e pelo nome
  (US-0100), e o aviso de "outra Oportunidade em andamento" aparece nas duas.

**Cenário 7: o resto do caminho é o de sempre**

- **Dado** a Oportunidade aberta assim;
- **Então** ela segue para Proposta com o orçamento enviado e termina em Ganho ou Perda, com as
  mesmas regras de qualquer Oportunidade qualificada.

**Cenário 8: acesso**

- **Dado** uma pessoa sem "Editar empresas e oportunidades";
- **Então** a ação não aparece, e o banco recusa a função.

## Decisões (Victor Couto)

1. (05/12/2026) Nasce qualificada com BANT simplificado: pede evidência de Budget e Timing; Authority
   e Need vêm do relacionamento com o cliente.

## Pontos em aberto

### Decisões pendentes

| # | Pergunta | Recomendação |
|---|---|---|
| A | Onde fica a ação e quem pode? | Só na página da empresa, para quem tem "Editar empresas e oportunidades". Hoje todo perfil com `projeto:editar` também tem essa permissão, então o GP já consegue. |
| B | O que conta como evidência de Budget e Timing? | "Confirmado", com texto e fonte (ex.: "e-mail de 04/12"), como a confirmação do BANT de hoje. Indício não basta. |
| C | Como Authority e Need entram? | Gravados sozinhos como evidência confirmada, com a fonte "Cliente: <relação>" (ex.: "Cliente ativo, projeto Portal"), visíveis no BANT. A trava do banco não ganha exceção. |
| D | O "Nova Oportunidade" de hoje (que leva à Qualificação) continua para cliente? | Não: em empresa cliente, "Nova Oportunidade" passa a ser sempre a qualificada. |

### Hipóteses para validar

Nenhuma.

### Provocações para produto

- O chat poderia abrir a Oportunidade do cliente ("a Prumo quer estender, budget de 80 mil para
  janeiro"). Fica para uma história própria, se o uso pedir.
- A renovação (US-0043) e esta história fazem quase a mesma coisa por portas diferentes. Juntar as
  duas é assunto para quando houver uso das duas.

## Contexto técnico

- **Comportamento atual:** PROVADO em 05/12/2026, por leitura do código e consulta ao banco.
  - "Nova Oportunidade" da empresa cliente: `AcaoPrincipal` em
    `src/components/prospeccao/empresa/AcoesDaEmpresa.tsx`, só na fase `CLIENTE` (sem Oportunidade
    ativa), abre `ColocarParaAbordarDialog` (Qualificação). Fase: `faseDaEmpresa`
    (`src/lib/prospecting/faseDaEmpresa.ts`), relação da carteira `RELACOES_DA_CARTEIRA`.
  - Trava do BANT: `prospects_exige_bant_para_qualificar` (20261124100000; no INSERT desde
    20261203110000), nota comprovada ≥ 6 de 8 (confirmado 2, indício 1), sem "Não atende"; vale só
    para `authenticated`/`anon`.
  - Trava do serviço ao nascer qualificada: `prospects_exige_servico_ao_nascer_qualificada`
    (20261203180000).
  - Evidências: `prospect_bant_evidencias` (letra, estado, texto, fonte obrigatória no confirmado,
    origem `pessoa`/`ia`, situação).
  - Precedente: `abrir_oportunidade_de_renovacao` (definer, 20261203110000).
- **Superfície:**
  - Banco: função definer nova (ex.: `abrir_oportunidade_do_cliente`), com `assert_tenant_access`,
    `prospeccao:editar`, empresa cliente, serviço ativo e B/T válidos; grava a Oportunidade e as
    quatro evidências numa transação.
  - Tela: `AcoesDaEmpresa` (ação), diálogo novo (serviço com `SeletorDeServico`, B e T, nome,
    responsável), hook e service.
  - Documentos: glossário (Oportunidade de cliente), matriz de capacidades (a função nova sob
    `prospeccao:editar`), ajuda.
- **Restrições:**
  - Complexidade até 7; tipos de props em `src/types`; tokens do tema; sem texto explicativo na
    tela; nomenclatura Oportunidade/Pipeline.
  - A trava do BANT e a do serviço continuam iguais para todo o resto.
  - Migration com ensaio em BEGIN…ROLLBACK; mesclar aplica.
- **Provas esperadas:**
  - Ensaio no banco: abre para empresa cliente com B e T; recusa para empresa não cliente, sem
    serviço, sem B ou T, e para quem não tem a permissão.
  - Vitest: a ação por fase (cliente sem e com Oportunidade ativa, não cliente, sem permissão); o
    formulário (desabilitado sem serviço/B/T; serviço sugerido); a chamada da função.
  - e2e: abrir a Oportunidade do cliente pela página da empresa e ver a ficha qualificada.
