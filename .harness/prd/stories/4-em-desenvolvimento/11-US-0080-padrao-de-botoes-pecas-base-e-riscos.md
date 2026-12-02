# US-0080 — Padrão de botões: peças base e o fim das exclusões sem confirmação

- **Status:** Em desenvolvimento (implementada em 02/12/2026; aguarda o teste local do Victor)
- **Tipo:** técnica
- **Prontidão:** PRONTA
- **Épico:** Padrão de botões (aberto em 2026-12-02)
- **Prioridade:** 11 na pasta de desenvolvimento
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Aprovada por / em:** Victor Couto, 02/12/2026, sobre o quadro
  https://claude.ai/artifact/2Xx8NVxzp5c3xLhcKHRhGS#artboard-PadraoBotoes
- **Relacionadas:** `.harness/patterns/botoes.md` (a regra escrita), US-0069 (telas de configuração no
  padrão), US-0075 (Perfis de acesso, base deste branch)

## Descrição

**Como** pessoa que usa o Pulse,
**quero** que toda ação que apaga, remove, recusa ou desfaz alguma coisa me pergunte antes, com o
botão em vermelho,
**para** não perder dado por um clique errado e reconhecer de longe o que é perigoso.

### Contexto

O levantamento de 02/12/2026 achou ~900 botões, ~180 feitos à mão, ~15 ações que apagavam sem
confirmar e ~12 exclusões confirmadas com botão verde (o primário). Havia ainda `confirm()` do
navegador em quatro telas de Projetos e vermelho aplicado por classe, com hover por opacidade, em
quase quarenta confirmações.

O Victor aprovou um padrão para o sistema todo: quatro variantes (primário, secundário, discreto,
perigo), três tamanhos, posição fixa de cada botão, uma confirmação única, carregamento com spinner e
uma tabela de rótulos. Esta é a **primeira leva**: as peças base e a correção dos **riscos** (o que
apaga sem perguntar ou pergunta em verde). Tamanhos, posições e rótulos ficam para as levas por área.

### Escopo

- Inclui:
  - `Button` com `carregando` e os tamanhos `icone` (36px) e `icone-sm` (32px); `secondary`,
    `gradient` e `icon` marcados como legados.
  - `ConfirmarAcao` (a confirmação única), `useConfirmarAcao` (várias ações numa tela) e `MenuDaLinha`
    (o ⋯ das linhas).
  - `AlertDialogAction` com `variant` opcional (o padrão continua o primário).
  - Os riscos do levantamento, conferidos no código: destrutivo sem confirmação, `confirm()` nativo,
    confirmação destrutiva em verde e vermelho por classe com hover `/90`.
  - A regra em `.harness/patterns/botoes.md` e o item no `ai-review-checklist.md`.
- Não inclui:
  - Trocar tamanhos, posições, rótulos e variantes legadas nas telas (levas por área).
  - Migrar as linhas de tabela para o `MenuDaLinha` (levas por área).
  - O orçamento: `src/pages/BudgetForm.tsx`, `src/pages/BudgetDetail.tsx`, `src/components/budgets/*`,
    `src/lib/budget/*`, `src/lib/formatters.ts`, `src/types/budget.ts`, `src/types/cobrancaPorHora.ts`
    e `src/types/custosDoOrcamento.ts` (outra frente).

## Critérios de aceite

**Cenário 1: ação destrutiva pergunta antes**

- **Dado** uma ação que apaga, remove, recusa, desconecta, desfaz ou cancela algo real;
- **Quando** a pessoa clica nela;
- **Então** abre a confirmação com o título em pergunta ("Excluir “X”?") e o rodapé "Cancelar" →
  verbo explícito, à direita;
- **E** nada é gravado até ela confirmar.

**Cenário 2: o botão de confirmar é vermelho, pelo token**

- **Dado** a confirmação de uma ação destrutiva;
- **Então** o botão do verbo usa `variant="destructive"` (fundo e hover pelo token, sem opacidade);
- **E** nunca é o primário verde.

**Cenário 3: Cancelar não age e o foco começa nele**

- **Dado** a confirmação aberta;
- **Então** o foco está no Cancelar (Enter por engano não apaga);
- **Quando** a pessoa clica em Cancelar;
- **Então** a confirmação fecha e a ação não roda.

**Cenário 4: confirmar roda a ação, com carregamento**

- **Quando** a pessoa confirma;
- **Então** o botão mostra o spinner no lugar do ícone, mantém o rótulo e trava até a ação terminar;
- **E** a confirmação fecha ao terminar, ou fica aberta se a ação falhar.

**Cenário 5: sem `confirm()` do navegador**

- **Dado** o código em `src/` (fora do orçamento);
- **Então** nenhuma tela chama `confirm()`; a varredura falha se aparecer um.

**Cenário 6: confirmação não destrutiva**

- **Dado** uma ação que muda estado sem apagar (reabrir mês, iniciar ou concluir o desligamento);
- **Então** ela também pergunta, com o verbo no botão primário.

**Cenário 7: peças base**

- **Dado** o `Button` com `carregando`;
- **Então** o ícone vira spinner, o rótulo fica e o botão trava;
- **E** `size="icone"` mede 36px e `size="icone-sm"` 32px;
- **E** o `MenuDaLinha` tem nome acessível, o perigo por último, separado e vermelho, e abre a
  confirmação.

## Decisões (Victor Couto, 02/12/2026)

- O padrão do quadro vale para o sistema todo; esta leva cobre as peças e os riscos.
- Cancelar férias muda o rótulo para "Cancelar solicitação"; o "Cancelar" do custo, para "Cancelar
  custo". Os demais textos ficam como estão até as levas por área.
- "Reabrir mês" da Jornada confirma, mas não é destrutivo (`perigo={false}`).
- Os três riscos do orçamento (remover profissional, material e fornecedor sem confirmação em
  `BudgetRolesEditor`, Materials e Suppliers) **ficam com a frente do orçamento**, que os corrige com
  o `ConfirmarAcao`/`MenuDaLinha` depois que esta pilha entrar.

## Pontos em aberto

### Decisões pendentes

- Nenhuma para esta leva.

### Hipóteses para validar

- Excluir notificação vai para a Lixeira (dá para restaurar). Confirmar também ali segue o
  levantamento; se ficar pesado no dia a dia, o Victor pode pedir para tirar.

### Provocações para produto

- "Arquivar" colaborador usa um botão cinza com hover por opacidade. Não é vermelho nem está na lista
  de perigo do quadro; fica para a leva de Pessoas decidir se vira secundário ou perigo.
- "Sair sem salvar" do cadastro de colaborador confirma em verde. O quadro não cita "descartar
  edição" como perigo; fica para a leva de Pessoas.

## Contexto técnico

- **Objetivo observável:** nenhuma ação destrutiva sem confirmação; toda confirmação destrutiva em
  vermelho pelo token; nenhum `confirm()` em `src/`.
- **Termos do domínio:** Oportunidade, Prospecção (nunca Lead/CRM/Funil).
- **Comportamento atual:** PROVADO no código em 02/12/2026 (lista abaixo).
- **Comportamento esperado:** os cenários acima.
- **Superfícies conhecidas:** `src/components/ui/{button,alert-dialog,confirmar-acao,menu-da-linha}.tsx`,
  `src/hooks/useConfirmarAcao.tsx`, `src/types/botoes.ts` e as telas da tabela abaixo.
- **Restrições e padrões aplicáveis:** `.harness/patterns/botoes.md`, `.harness/patterns/design-system.md`
  (só tokens), sem migration, complexidade ≤ 7, sem texto explicativo na tela.
- **Riscos para investigar:** `AlertDialogAction` com classe `bg-destructive` herdava o
  `active:bg-primary-active` verde do padrão (o `cn` não remove o que o vermelho não sobrescreve); por
  isso o `variant` foi para dentro do `AlertDialogAction` em vez de passar `buttonVariants` por classe.
- **Provas esperadas:** unitários das peças, integração por área, e2e com o Supabase falso e a
  varredura do `confirm()`.
- **Fora do escopo:** tamanhos, posições, rótulos e variantes legadas (levas por área); orçamento.

## O que foi corrigido (tela → ação → antes / depois)

### Comercial

| Tela | Ação | Antes | Depois |
|---|---|---|---|
| Ficha da oportunidade | Excluir oportunidade (menu) | Excluía direto | `ConfirmarAcao` "Excluir “{oportunidade}”?" |
| Ficha da oportunidade › Tarefas | Excluir tarefa | Excluía direto | `ConfirmarAcao` |
| Cliente › Stakeholders | Remover stakeholder | Removia direto | `ConfirmarAcao` "Remover “{nome}”?" |
| Base de empresas | Descartar | Botão primário verde | Botão perigo |
| Contato / arquivo / cliente | Excluir | Vermelho por classe, hover `/90` | `variant="destructive"` |

### Pessoas e rotina

| Tela | Ação | Antes | Depois |
|---|---|---|---|
| Timesheet da semana | Limpar | Apagava as horas da semana direto | `ConfirmarAcao` "Limpar as horas da semana?" |
| Minhas férias | Cancelar | "Cancelar", cancelava direto | "Cancelar solicitação", com `ConfirmarAcao` |
| Meu Kanban › Configurar | Excluir coluna | Excluía direto | `ConfirmarAcao` |
| Caixa de entrada | Excluir notificação (linha e detalhe) | Excluía direto | `ConfirmarAcao` |
| Jornada › Relatórios | Reabrir mês | Reabria direto | `ConfirmarAcao` não destrutivo |
| Desligamento › Financeiro | Remover ajuste | Removia direto | `ConfirmarAcao` |
| Desligamento › Documentos | Remover documento | Removia direto | `ConfirmarAcao` |
| Desligamento | Iniciar Processo / Concluir Desligamento | Mudava o status direto | `ConfirmarAcao` não destrutivo, com o verbo |
| Ponto › Reconhecimento facial | Remover biometria | Verde | Perigo |
| Ponto › Ajustes | Rejeitar ajuste | Verde | Perigo |
| Férias › Aprovação | Recusar | Verde | Perigo |
| Meu Kanban › Card | Desvincular | Verde | Perigo |
| Minha agenda | Desconectar conta Microsoft | Desconectava direto | `ConfirmarAcao` |
| Colaboradores, notas, vagas | Bloquear, inativar, excluir, benefícios, ferramentas, desligamento | Vermelho por classe, hover `/90` | `variant="destructive"` |

### Projetos e Estratégia

| Tela | Ação | Antes | Depois |
|---|---|---|---|
| Projeto › OKRs | Excluir objetivo e KR | `confirm()` do navegador | `ConfirmarAcao` |
| Projeto › Roadmap | Excluir marco | `confirm()` | `ConfirmarAcao` |
| Projeto › Stakeholders | Remover stakeholder | `confirm()` | `ConfirmarAcao` |
| Planejamento | Remover custo, objetivo e KR | Removia direto | `ConfirmarAcao` (o "x" de linha ainda não salva do formulário segue sem confirmar) |
| Card de atividade | Excluir tarefa | Excluía direto | `ConfirmarAcao` |
| Projeto › Custos | Cancelar | "Cancelar", cancelava o custo direto | "Cancelar custo", com `ConfirmarAcao` |
| Arquivos › Compartilhar (OneDrive) | Remover acesso | Removia direto | `ConfirmarAcao` |
| Projeto | Excluir projeto | `Dialog` comum | `ConfirmarAcao`, com a justificativa quando há atividade |
| Equipe | Desalocar | Verde | Perigo |
| Parcelas, cards, releases, documentos, pasta do OneDrive, e-mail, transcrição, equipe, Estratégia | Excluir / Remover / Arquivar | Vermelho por classe, hover `/90` | `variant="destructive"` |

### Configurações e Financeiro

| Tela | Ação | Antes | Depois |
|---|---|---|---|
| Custo da Hora | Excluir papel | Verde | Perigo |
| Perfis › Capacidades | Remover perfil | Verde | Perigo |
| Exceções | Remover exceção | Verde | Perigo |
| Painel da conta | Desativar acesso | Verde | Perigo |
| Integrações | Desconectar Conta Azul | Verde | Perigo |
| Serviços | Excluir / Desativar serviço | Verde | Perigo |
| Conciliação | Desfazer | Verde | Perigo |
| Feriados, fornecedores | Excluir | Vermelho por classe, hover `/90` | `variant="destructive"` |

## O que ficou para as levas por área

- **Tamanhos e posições:** alturas à mão (`h-6`, `h-7`), `size="icon"` de 40px, Excluir do registro à
  esquerda nos diálogos, ações da linha no `MenuDaLinha`, um primário por contexto.
- **Rótulos:** "Salvando…", "Excluindo…", "Descartando…" trocando o texto (vira `carregando`);
  "Rejeitar" → "Recusar"; maiúsculas ("Iniciar Processo", "Excluir Definitivamente", "Novo
  Desligamento"); "Tentar novamente".
- **Variantes legadas:** `secondary`, `gradient`, `bg-primary-deep`, `rounded-full`.
- **Remover arquivo do passo 4 do assistente de desligamento:** tira um arquivo escolhido e ainda não
  enviado; nada se perde, então não confirma.
- **Excluir tipo de atividade:** fica com a frente da US-0079 (Atividades internas), que mexe nessa tela.
- **Orçamento:** fica com a frente do orçamento (ver Decisões).

## Implementação

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1, 2, 3 | `src/test/botoes.riscos.integracao.test.tsx` › Comercial: excluir oportunidade; Pessoas e rotina: limpar a semana; cancelar férias; Configurações: excluir papel do Custo da Hora; Projetos: OKR |
| 1, 2, 3 | `e2e/botoes-confirmacao.spec.ts` › remover perfil: confirmação em vermelho; Cancelar não remove, Remover remove |
| 4 | `src/test/botoes.pecas.test.tsx` › ConfirmarAcao: confirmar chama a ação, carrega e fecha; se a ação falha, fica aberta |
| 5 | `src/test/botoes.sem-confirm-nativo.test.ts` › nenhum arquivo fora do orçamento chama confirm() |
| 6 | `src/test/botoes.pecas.test.tsx` › ConfirmarAcao: sem perigo, o botão é o primário |
| 7 | `src/test/botoes.pecas.test.tsx` › Button e MenuDaLinha |

- **Testes:** Vitest 808 passam e 15 falham, as mesmas 15 falhas antigas do `main`
  (portfolio.kanban 9, portfolio.permissions 3, allocation-hours-save 1, employee-allocation-panel 1,
  nav-config 1); novos: 13 unitários, 6 de integração e 2 da varredura. Playwright 11 de 11 (1 novo).
  `tsc` só com o erro antigo de `JornadaConfiguracoes.tsx`.
- **Commits / PR:** branch `feat/us-0080-botoes-risco` (sobre `feat/us-0075-perfis-pessoas`); PR a
  abrir depois do teste do Victor.
- **Implantada em:** —
