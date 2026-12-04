# US-0099 — O chat avisa do Ganho sem projeto e diz como criar

- **Status:** Arquivada (Victor Couto, 04/12/2026)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Comercial
- **Pipe:** Projetos
- **Épico:** Do Pipeline ao projeto (épico 4 de 25/11, continuação do item 4.2, parte b)
- **Prioridade:** 1
- **Aprovada por / em:** Victor Couto, 04/12/2026
- **Relacionadas:** US-0093 (decisão 6), US-0092, ADR-0060, TD-0022

## Descrição

**Como** pessoa do comercial que consulta uma Oportunidade pelo chat,
**quero** que a ficha do contato avise quando o Ganho está sem projeto e diga como criá-lo,
**para** que nenhum Ganho fique sem projeto por falta de saber o próximo passo.

### Contexto

- Desde a US-0093 o Ganho cria o projeto. O Ganho registrado antes dela, ou pelo front antigo na
  janela do deploy, pode ter ficado sem projeto.
- Na ficha do chat (`get_contact`), o Ganho sem projeto aparece só como "Projeto: ainda não
  criado", sem aviso nem próximo passo.
- A descrição da ferramenta diz que criar o projeto "é pela tela". Desde a US-0093 o chat também
  cria, com `create_project_from_win`, quando há orçamento aceito.
- Hoje (04/12/2026) há dois Ganhos sem projeto, os dois sem orçamento aceito: um no tenant de
  demonstração e um na Origami.
- Decisão do Victor Couto em 03/12/2026, na US-0093 (decisão 6): virar uma história pequena.

### Escopo

- **Inclui:**
  - aviso na ficha do contato em Ganho sem projeto, com o próximo passo;
  - a descrição do `get_contact` passa a dizer que o projeto do Ganho com orçamento aceito se
    cria pelo chat.
- **Não inclui:**
  - criar pelo chat o projeto do Ganho sem orçamento (continua pela ficha, no "Criar projeto");
  - o aviso na lista de contatos e na agenda;
  - recusar Ganho novo sem projeto (contração combinada para por volta de 10/12, decisão 1 da
    US-0093).

## Critérios de aceite

**Cenário 1: Ganho com orçamento aceito e sem projeto**

- **Dado** um contato em Ganho, com orçamento aceito e sem projeto;
- **Quando** a pessoa abre a ficha dele pelo chat;
- **Então** a ficha avisa "Ganho sem projeto" e indica criar o projeto pelo chat
  (`create_project_from_win`), com as mesmas perguntas do Ganho.

**Cenário 2: Ganho sem orçamento e sem projeto**

- **Dado** um contato em Ganho, sem orçamento aceito e sem projeto;
- **Quando** a pessoa abre a ficha dele pelo chat;
- **Então** a ficha avisa "Ganho sem projeto" e indica criar o projeto pela ficha na tela, em
  "Criar projeto".

**Cenário 3: Ganho com projeto**

- **Dado** um contato em Ganho com projeto;
- **Quando** a pessoa abre a ficha;
- **Então** a ficha mostra o projeto e a situação, como hoje, sem aviso.

**Cenário 4: fora do Ganho**

- **Dado** um contato em qualquer outra etapa;
- **Quando** a pessoa abre a ficha;
- **Então** nada muda (o aviso da proposta, quando houver, continua igual).

## Decisões (Victor Couto)

1. (03/12/2026) O aviso de Ganho sem projeto no `get_contact` vira uma história pequena (decisão 6
   da US-0093).
2. (04/12/2026) **Arquivada.** Todo Ganho gera projeto obrigatoriamente (US-0093), e a trava de
   ≈10/12 faz o banco recusar Ganho novo sem projeto. O aviso serviria a um caso antigo só: o Ganho
   da UNIFOR-MG (27/10/2026, sem orçamento nem valor), que o Victor desfaz na tela antes da trava.
   O código ficou no branch `feat/us-0099-ganho-sem-projeto-no-chat`, sem merge.
3. (04/12/2026) Os três projetos da Origami sem Oportunidade de origem (Gestão de Portfólio,
   Nuno.io, Lei do Bem Prumo) ficam como estão: são anteriores ao fluxo do Ganho.

## Pontos em aberto

### Decisões pendentes

- Nenhuma.

### Hipóteses para validar

- Nenhuma.

### Provocações para produto

- O Ganho da Origami sem projeto (27/10/2026, sem orçamento e sem valor) talvez não seja um Ganho
  de verdade, ou o projeto exista sem vínculo com a Oportunidade. Vale o comercial conferir; não
  muda esta história.

## Contexto técnico

- **Comportamento atual:** PROVADO em 04/12/2026. `negocio` e `avisoDoNegocio` em
  `apps/mcp-prospeccao/src/format.ts` mostram "ainda não criado" e só avisam da proposta; a
  descrição do `get_contact` (`apps/mcp-prospeccao/src/index.ts`) diz que criar projeto é pela tela.
- **Superfície:** só o MCP da Prospecção (formatação e descrição da ferramenta) e o teste. Sem
  migration, sem tela.
- **Restrições:**
  - "orçamento aceito" pela mesma regra do Ganho (`orcamentoVigente`, status `approved`);
  - o nome Oportunidade, nunca Lead;
  - complexidade ≤ 7;
  - o MCP chega a cada pessoa ao reinstalar (bundle em `public/mcp/`).
- **Provas esperadas:** teste da ficha nos 4 cenários (como `src/test/proposta.mcp.test.ts`).

## Implementação

> Preenchido ao implantar. Todo cenário aponta para a prova.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | — |
