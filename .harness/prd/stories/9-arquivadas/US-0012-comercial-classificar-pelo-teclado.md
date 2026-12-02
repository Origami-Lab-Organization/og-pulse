# US-0012 — Classificar pelo teclado

- **Status:** Arquivada
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Empresas da Receita
- **Prioridade:** 4
- **Aprovada por / em:** Victor Couto, 02/12/2026 (depois arquivada)
- **Relacionadas:** US-0008, US-0010, US-0023 (Em qualificação)
- **Motivo do arquivamento:** Victor Couto, 02/12/2026: não chegou a ser desenvolvida e não é essencial agora; o foco é o mínimo para usar bem, e a evolução vem do feedback dos usuários e das métricas de produto.

## Descrição

**Como** pessoa do comercial,
**quero** navegar e decidir a Base de empresas pelo teclado,
**para** avaliar dezenas de empresas sem tirar a mão do teclado.

### Escopo

- Inclui, na lista da aba **Base de empresas**:
  - J e K (ou setas) movem a linha atual;
  - Enter abre a ficha;
  - Q faz o mesmo que "Mover para qualificação";
  - N marca "Não agora";
  - D abre o descarte com motivo.
- Não inclui:
  - atalhos fora desta tela;
  - atalhos configuráveis;
  - legenda ou dica de atalhos na tela. A tela não leva texto explicativo; o atalho fica só
    no nome acessível do botão (`aria-keyshortcuts`).

### Ajuste na aprovação (02/12/2026)

O texto original foi escrito antes das US-0011 e US-0023. Ao aprovar, ele foi alinhado à
tela atual:

- a aba "A classificar" não existe mais (US-0011 arquivada); a lista é a Base de empresas;
- "A abre oportunidade" virou **Q, mover para qualificação**: a empresa escolhida vai para
  Em qualificação (US-0023), e não direto para Oportunidade;
- saiu a legenda dos atalhos no rodapé, pela regra de não pôr texto explicativo na tela.

## Critérios de aceite

**Cenário 1: navegar**

- **Dado** a lista da Base de empresas;
- **Quando** aperto J ou seta para baixo (K ou seta para cima);
- **Então** a linha seguinte (anterior) fica destacada, com foco visível, e rola para ficar à vista.

**Cenário 2: decidir**

- **Dado** uma linha destacada;
- **Quando** aperto Q, N ou D;
- **Então** acontece o mesmo que o botão "Mover para qualificação", "Não agora" ou "Descartar"
  daquela empresa, com as mesmas janelas, permissões e mensagens.

**Cenário 3: abrir a ficha**

- **Dado** uma linha destacada;
- **Quando** aperto Enter;
- **Então** a ficha da empresa abre, como no clique.

**Cenário 4: digitando**

- **Dado** que o cursor está num campo de texto, numa janela aberta ou na ficha;
- **Então** os atalhos não disparam.

**Cenário 5: sem permissão**

- **Dado** que a pessoa não pode decidir a Base (o botão não aparece ou está desabilitado);
- **Quando** aperta Q, N ou D;
- **Então** nada acontece.

## Contexto técnico

- **Superfícies conhecidas:** aba Base de empresas em `src/pages/ProspeccaoEmpresas.tsx`
  (`EmpresasDaReceita`); ações em `src/components/prospeccao/empresa/AcoesDaEmpresa.tsx` e
  `src/components/prospeccao/receita/DecisaoNaBaseDialog.tsx`.
- **Restrições e padrões aplicáveis:** foco visível e acessibilidade — fonte:
  `../../../patterns/design-system.md`. Sem texto explicativo na tela.
- **Provas esperadas:** os atalhos acionam as mesmas ações dos botões; nada dispara em campo de
  texto, em janela aberta ou sem permissão.
- **Fora do escopo:** atalhos configuráveis; atalhos em outras abas.

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| — | — |
