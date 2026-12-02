# US-0075 — Perfis de acesso: ver e trocar quem tem cada perfil

- **Status:** Em desenvolvimento (implementada em 02/12/2026; aguarda o teste local do Victor)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Prioridade:** 6 na pasta de desenvolvimento
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Aprovada por / em:** Victor Couto, 02/12/2026, sobre o protótipo
  https://claude.ai/artifact/2Xx8NVxzp5c3xLhcKHRhGS#artboard-PerfisPessoas
- **Relacionadas:** US-0069 (matriz de Perfis de acesso), US-0066 (super-admin), ADR-0027 (capacidade
  por perfil), ADR-0058 (Configurações em página própria)

## Descrição

**Como** admin da conta,
**quero** ver quem tem cada perfil de acesso e trocar o perfil de uma pessoa numa lista,
**para** organizar o acesso do time sem caçar a função escondida na matriz.

### Contexto

O Victor não conseguia ver quem tem cada perfil nem trocar o perfil de alguém. A função existia, mas
escondida: a lista de pessoas ficava numa gaveta que só abria ao clicar no nome do perfil, no cabeçalho
da matriz de capacidades. Quem procura "quem é admin?" ou "passa a Carla para Gerente" não pensa em
abrir a matriz.

A tela de Perfis de acesso passa a ter duas visões na barra do topo, **Pessoas | Capacidades**, e abre
em Pessoas. Capacidades é a matriz de hoje, sem mudança.

### Escopo

- Inclui:
  - aba **Pessoas** em `/configuracoes/perfis`: busca por nome, filtro por perfil, tabela com Pessoa,
    Cargo, Perfil (seletor na linha) e Exceções (selo da capacidade com o prazo; "Convite pendente"
    para quem não aceitou o convite);
  - troca de perfil marcada na linha, com Salvar e Descartar na barra do topo; cada troca grava à
    parte, e a recusada continua marcada com o motivo;
  - super-admin (selo "Super-admin") e a própria pessoa (selo "Você") com o seletor desativado;
  - na aba Capacidades, o "N pessoas" do cabeçalho de cada perfil leva à aba Pessoas filtrada;
  - aba e filtro na URL;
  - a gaveta do perfil fica só com nome, capacidades e remoção.
- Não inclui:
  - criar, editar ou remover exceção (continua na tela Exceções; o selo leva para lá);
  - convidar pessoa ou reenviar convite;
  - mudança no banco (nenhuma migration).

## Critérios de aceite

**Cenário 1: abre em Pessoas**

- **Dado** que sou admin da conta;
- **Quando** abro Configurações › Perfis de acesso;
- **Então** vejo a aba Pessoas selecionada e a tabela com todas as pessoas que têm conta, com cargo,
  perfil e exceções;
- **E** quem não aceitou o convite tem o selo "Convite pendente", e quem tem exceção vigente tem o selo
  da capacidade com o prazo ("Ver margem · até 06/12"); exceção vencida não aparece.

**Cenário 2: filtra**

- **Dado** que estou na aba Pessoas;
- **Quando** escolho um perfil no filtro ou digito parte de um nome na busca;
- **Então** a tabela mostra só quem tem aquele perfil gravado e cujo nome contém o termo (sem acento
  nem caixa);
- **E** o filtro por perfil vai para a URL (`?perfil=<id>`).

**Cenário 3: troca e salva**

- **Dado** que estou na aba Pessoas;
- **Quando** troco o perfil de duas pessoas e clico em Salvar;
- **Então** as duas linhas ficam marcadas como alteradas até salvar, e Salvar só fica ativo com
  alteração;
- **E** depois de salvar, as duas pessoas passam a ter o perfil novo e as linhas deixam de estar
  marcadas.

**Cenário 4: descarta**

- **Dado** que troquei o perfil de alguém e não salvei;
- **Quando** clico em Descartar;
- **Então** a linha volta ao perfil gravado e nada é gravado.

**Cenário 5: super-admin e "Você" travados**

- **Dado** que estou na aba Pessoas;
- **Então** a linha do super-admin tem o selo "Super-admin" e o seletor desativado;
- **E** a minha linha tem o selo "Você" e o seletor desativado, com o rótulo "Seu perfil";
- **E** o banco recusa as duas trocas mesmo que a tela fosse contornada.

**Cenário 6: falha parcial**

- **Dado** que troquei o perfil de duas pessoas;
- **Quando** salvo e o banco recusa uma das trocas;
- **Então** a outra grava;
- **E** a recusada continua marcada, com o motivo em linguagem clara na linha e no aviso.

**Cenário 7: link do "N pessoas"**

- **Dado** que estou na aba Capacidades;
- **Quando** clico em "N pessoas" no cabeçalho de um perfil;
- **Então** vou para a aba Pessoas já filtrada por aquele perfil.

**Cenário 8: aba na URL**

- **Dado** que abri a aba Capacidades e depois a aba Pessoas pelo link do "N pessoas";
- **Quando** uso o voltar do navegador;
- **Então** volto à aba Capacidades;
- **E** um link com `?aba=capacidades` ou `?perfil=<id>` abre a visão pedida.

**Cenário 9: só ativos de cara**

- **Dado** pessoas ativas, com convite pendente, em desligamento e desligadas;
- **Quando** a aba Pessoas abre;
- **Então** aparecem só as ativas (convite pendente conta como ativa);
- **E** o filtro "Situação" mostra Em desligamento, Desligados ou Todos quando pedido, com o selo da
  situação na linha.

## Decisões (Victor Couto, 02/12/2026)

- Pessoas | Capacidades, nessa ordem, no controle segmentado da barra do topo; Pessoas é a aba que abre.
- Troca com Salvar e Descartar na barra do topo, como nas outras telas de Configurações.
- Super-admin e a própria pessoa travados na tela, como o banco já exige.

### Decisões do desenvolvimento (02/12/2026, para o Victor validar no teste)

- **Filtro pelo perfil gravado.** Ao trocar o perfil de alguém com um filtro ativo, a linha não some
  da lista no meio da troca.
- **Com alteração pendente, as abas travam.** O controle de abas e o "N pessoas" ficam desativados até
  salvar ou descartar. As alterações das duas abas ficam na página, então o voltar do navegador não as
  perde.
- **O filtro substitui a entrada do histórico.** Trocar o filtro não empilha histórico; trocar de aba
  e o link do "N pessoas", sim. Assim o voltar leva à aba anterior, e não a cada filtro testado.
- **Filtro de perfil que não existe mais** (link antigo) vale como "Todos os perfis".
- **Convite pendente** = `employees.must_change_password` ou `status = aguardando_confirmacao` (o
  mesmo critério do primeiro acesso).
- **Selo de exceção:** só a vigente; a que revoga aparece como "Sem <capacidade>"; o selo leva à
  tela Exceções.
- **Pessoa inativa** (bloqueada, arquivada, desligada, em desligamento) continua na lista, com o selo
  da situação: o "N pessoas" da matriz conta essas pessoas, e a lista filtrada precisa bater.
- **Ver x trocar.** A aba segue a capacidade da rota (`configuracao:editar`); sem
  `pessoa:editar-papel`, os seletores ficam desativados (a policy recusaria).
- **A gaveta perdeu a lista de pessoas e o "Mover".** A aba Pessoas faz as duas coisas para todos
  os perfis de uma vez. Nada mais dependia da lista da gaveta; `useAssignRole` saiu, substituído por
  `useAssignRoles`.

- Pessoas em desligamento ou desligadas aparecem só quando o usuário pede; de cara, só os ativos
  (Victor, 02/12/2026, ao testar na 8080). Bloqueados e arquivados aparecem só em "Todos".

## Pontos em aberto

### Hipóteses para validar

- O motivo da recusa da RLS ("Você não tem permissão… Só admin do tenant altera perfis") é o texto que
  já existia em `useAccessProfiles`; o Victor pode querer um texto sem "tenant".

### Provocações para produto

- Muitas pessoas com a mesma exceção indicam um perfil faltando (ADR-0027). A aba Pessoas mostra o
  selo, mas não agrupa; a tela Exceções já agrupa por capacidade.

## Contexto técnico

- **Objetivo observável:** ver o perfil de todo mundo numa tabela e trocar vários de uma vez.
- **Termos do domínio:** perfil de acesso (`tenant_roles`), vínculo da pessoa (`user_tenant_roles`,
  um perfil por conta), exceção (`user_capability_overrides`), super-admin (`tenants.super_admin_user_id`).
- **Comportamento anterior:** PROVADO — a lista de pessoas e o "Mover" viviam na gaveta
  `AccessProfileDrawer`, aberta só pelo nome do perfil no cabeçalho da matriz.
- **Comportamento esperado:** aba Pessoas como entrada da tela; matriz em Capacidades.
- **Superfícies:** `src/components/settings/AccessProfilesSettings.tsx` (abas e URL),
  `PessoasDosPerfis.tsx`, `TabelaDePessoas.tsx`, `CapacidadesDosPerfis.tsx` (a matriz de antes),
  `MatrizDePerfis.tsx` (link do "N pessoas"), `AccessProfileDrawer.tsx` (sem pessoas),
  `src/lib/configuracoes/pessoasDosPerfis.ts` (regras puras), `src/hooks/useAccessProfiles.ts`
  (`useAssignRoles`), `src/services/accessProfileService.ts` (`convitePendente`).
- **Restrições:** a tela não é a barreira. O banco recusa trocar o próprio perfil (policy
  "Admins can assign roles to others"), rebaixar o super-admin (`trg_guarda_perfil_do_super_admin`) e
  deixar a conta sem quem gere perfis (`assert_tenant_keeps_profile_admin`). Cada troca é uma
  requisição; uma recusa não desfaz as outras (padrão de `AdminPrecos.tsx`).
- **Riscos:** a invariante do último administrador é DEFERRED; num ROLLBACK ela nunca é avaliada. O
  teste de banco a deixa IMMEDIATE.
- **Fora do escopo:** migration, convite, edição de exceção.

## Implementação

**Banco:** nenhuma migration. O teste de integração do banco é
`supabase/tests/us-0075-perfis.sql`, rodado em produção em 02/12/2026 dentro de uma transação
desfeita (`npx supabase db query --linked -f supabase/tests/us-0075-perfis.sql`). O script escolhe
as pessoas pelo dado atual: um admin ativo que não é o super-admin (A), outro admin (B), um
colaborador sem a capacidade (C) e um perfil sem a capacidade (DP). Resultado:

| Item | Resultado |
|---|---|
| r1 — admin troca o perfil de outra pessoa | PASSOU |
| r2 — admin não troca o próprio perfil | PASSOU (42501, RLS) |
| r3 — super-admin não é rebaixado | PASSOU (42501, `trg_guarda_perfil_do_super_admin`) |
| r4 — sem `pessoa:editar-papel` não troca (upsert) | PASSOU (42501, RLS) |
| r5 — sem `pessoa:editar-papel` não troca (UPDATE direto) | PASSOU (0 linhas) |
| r6a — admin não tira a gestão de perfis do último perfil que a tem | PASSOU (23514, invariante) |
| r6b — nem sem RLS se move o último que gere perfis | PASSOU (23514, invariante) |

Pela aba Pessoas, a conta não tem como ficar sem quem gere perfis: quem troca não troca o próprio
perfil e continua gerindo, e o super-admin conta sempre. Por isso r6 prepara o cenário (tira o
super-admin e passa os outros admins para outro perfil, dentro da transação) e prova a guarda pelos
dois caminhos que ainda existem. Depois da execução, a conta Origami seguia com 5 Admin, 2 Gerente e
14 Colaborador, o mesmo super-admin e nenhuma linha alterada.

**Front:**

- `src/components/settings/AccessProfilesSettings.tsx`: abas Pessoas | Capacidades, aba e filtro na
  URL, alterações das duas abas na página;
- `src/components/settings/PessoasDosPerfis.tsx` e `TabelaDePessoas.tsx`: a aba Pessoas;
- `src/components/settings/CapacidadesDosPerfis.tsx`: a matriz de antes (era o conteúdo de
  `AccessProfilesSettings`);
- `src/components/settings/MatrizDePerfis.tsx`: "N pessoas" vira link; vira texto com a matriz
  alterada;
- `src/components/settings/AccessProfileDrawer.tsx`: sem a lista de pessoas e o "Mover";
- `src/lib/configuracoes/pessoasDosPerfis.ts`: URL, filtro, busca, trava, trocas, o que salvar e
  selos de exceção;
- `src/hooks/useAccessProfiles.ts`: `useAssignRoles` (grava as trocas, separa gravadas e recusadas,
  um aviso só) e o motivo claro para a recusa do super-admin;
- `src/services/accessProfileService.ts`: `convitePendente` na lista de pessoas.

| Cenário | Prova |
|---|---|
| 1 | `src/test/perfis.pagina.integracao.test.tsx › abre em Pessoas, com quem tem conta, o perfil de cada um, travas e selos`; `e2e/perfis-de-acesso.spec.ts › abre em Pessoas, com o perfil de cada pessoa e os selos`; `src/test/perfis.pessoas.logica.test.ts › selos de exceção` |
| 2 | `perfis.pagina.integracao › filtra por perfil (na URL, sem empilhar histórico) e busca por nome`; `e2e › filtra por perfil, com o filtro na URL`; `perfis.pessoas.logica › filtro e busca` |
| 3 | `perfis.pagina.integracao › troca dois perfis, marca as linhas e salva as duas`; `e2e › troca um perfil e salva: o upsert vai com a pessoa, a conta e quem trocou`; `perfis.pessoas.servico › useAssignRoles › grava todas…`; SQL r1 |
| 4 | `perfis.pagina.integracao › Descartar volta tudo ao gravado, sem gravar nada` |
| 5 | `perfis.pagina.integracao › abre em Pessoas…`; `e2e › o super-admin e a própria pessoa aparecem travados`; `perfis.pessoas.logica › linha travada`; SQL r2, r3 |
| 6 | `perfis.pagina.integracao › falha parcial…`; `e2e › falha parcial…`; `perfis.pessoas.servico › useAssignRoles › falha parcial…` |
| 7 | `perfis.pagina.integracao › "N pessoas" de um perfil abre Pessoas já filtrada…`; `e2e › Capacidades → "N pessoas" abre Pessoas filtrada…` |
| 8 | os dois acima (voltar do navegador); `perfis.pagina.integracao › o link direto abre a aba e o filtro pedidos…`; `perfis.pessoas.logica › aba e filtro na URL` |
| Ver x trocar | `perfis.pagina.integracao › quem vê Configurações sem pessoa:editar-papel só lê…`; SQL r4, r5 |
| Invariante | SQL r6a, r6b |

**Testes:**

- unitários: `src/test/perfis.pessoas.logica.test.ts` (19) e `src/test/perfis.pessoas.servico.test.tsx`
  (8, serviço e hook sobre o PostgREST falso de `src/test/fakes/bancoDosPerfis.ts`);
- integração do front: `src/test/perfis.pagina.integracao.test.tsx` (11, a página inteira com hooks e
  serviços reais; só o cliente do Supabase e a sessão são falsos);
- os 3 testes de Perfis de `src/test/configuracoes.telas-padrao.test.tsx` passaram a abrir em
  `?aba=capacidades` (já falhavam na base, sem `QueryClient` para o `useSuperAdmin`);
- ponta a ponta: `e2e/perfis-de-acesso.spec.ts` (6), Playwright com chromium headless. Infraestrutura
  nova: `playwright.config.ts` (Vite na porta 8091 apontado para `http://pulse-e2e.supabase.test`,
  domínio que não resolve), `e2e/fakes/supabaseFalso.ts` (sessão fictícia de admin no `localStorage` e
  todas as chamadas ao Supabase respondidas no navegador) e o script `npm run test:e2e`.

- **Commits:** ver o log do branch `feat/us-0075-perfis-pessoas` (`feat(configuracoes)` e
  `test(configuracoes)` da US-0075).
- **Implantada em:** —
