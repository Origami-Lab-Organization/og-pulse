# US-0065 — Configurações em página própria, com o mínimo para a conta funcionar

- **Status:** Pronto
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Configurações do admin e conta nova (ADR-0058), 1 de 3
- **Pedida por / em:** Victor Couto, refino de 30/11/2026, sobre o protótipo
  https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F
- **Depende de:** nada
- **Relacionadas:** US-0066 (regras da conta), US-0067 (configuração inicial); ADR-0032 (tour e guia),
  ADR-0027 (capacidade derivada de papel)

## Descrição

**Como** admin da empresa,
**quero** as configurações numa página própria, aberta pelo meu avatar, que mostre o que falta para a
conta funcionar,
**para** montar a empresa sem procurar parâmetro no menu do dia a dia e saber quando terminei.

### Contexto

Hoje "Configurações" é um grupo com onze telas no menu lateral, misturado ao trabalho diário. A entrada
pelo avatar leva direto a Perfis de acesso. Nada diz ao admin o que ainda falta configurar; o guia de
primeiros passos (ADR-0032) fala de pessoas, clientes e projetos, não dos parâmetros da empresa.

### Escopo

- Inclui:
  - sair o grupo "Configurações" do menu lateral;
  - entrar pelo menu do avatar, com o número de pendências para quem tem acesso às configurações;
  - página própria com menu lateral no mesmo padrão do Pulse (recolhe para ícones, um grupo aberto por
    vez) e "Voltar ao Pulse" no topo;
  - Visão geral como página inicial, em kanban: quantos dos itens obrigatórios estão prontos, as
    colunas A configurar, Em andamento e Pronto, os opcionais à parte e um atalho para a próxima
    pendência (ajuste do Victor em 30/11/2026, depois do primeiro teste);
  - pendência visível no próprio menu (item e grupo);
  - Minha conta para todo mundo (perfil, tema, notificações, senha, tour);
  - endereços antigos (`/admin/...`) levando ao endereço novo.
- Não inclui:
  - as regras novas de cada seção (super-admin, padrões da conta nova, endereço da empresa, regime
    escolhido, prazo da exceção): US-0066;
  - a configuração inicial da conta nova: US-0067;
  - o painel de uso que substitui o kanban quando a conta fica pronta: US-0068;
  - mudar o conteúdo das telas de cada parâmetro além do necessário para caberem na página nova.

## Critérios de aceite

**Cenário 1: o menu do dia a dia não tem mais Configurações**

- **Dado** qualquer pessoa logada;
- **Então** o menu lateral do Pulse não mostra o grupo "Configurações";
- **E** o menu do avatar mostra "Configurações".

**Cenário 2: a entrada mostra o que falta**

- **Dado** um admin com itens obrigatórios pendentes;
- **Quando** abre o menu do avatar;
- **Então** "Configurações" mostra quantos itens faltam;
- **E** o avatar tem um sinal de pendência.

**Cenário 3: a página abre na Visão geral, em kanban**

- **Dado** um admin;
- **Quando** entra em Configurações;
- **Então** vê "N de M para a conta funcionar" e as colunas A configurar, Em andamento e Pronto, cada
  cartão com o valor atual ou o que falta, levando à tela do item;
- **E** "Em andamento" tem o item começado que ainda não chegou ao pronto (papel cadastrado sem valor,
  serviço sem centro de custo ou inativo);
- **E** o que nasce pronto com a conta aparece em Pronto com a marca "Padrão";
- **E** os opcionais ficam fora das colunas, com o valor atual;
- **E** "Continuar" leva ao primeiro item pendente.

**Cenário 4: o progresso vem do dado**

- **Dado** um item pendente, por exemplo a Tabela de preços sem nenhum valor;
- **Quando** o admin cadastra um valor e salva;
- **Então** o item passa para Pronto e o contador sobe, sem nenhum "marcar como feito";
- **E** se o dado for apagado, o item volta a Falta.

**Cenário 5: a conta pronta**

- **Dado** todos os itens obrigatórios prontos;
- **Então** a Visão geral mostra "Conta pronta para funcionar" e o avatar perde o sinal de pendência.

**Cenário 6: menu igual ao do Pulse**

- **Dado** a página de Configurações;
- **Então** o menu recolhe para ícones e expande pelo botão na borda, como o do Pulse;
- **E** abrir um grupo fecha o outro;
- **E** a pendência aparece no item, no grupo fechado e no ícone com o menu recolhido.

**Cenário 7: cada um vê o que pode**

- **Dado** uma pessoa sem acesso às configurações da empresa;
- **Quando** abre Configurações;
- **Então** vê só Minha conta, sem Visão geral nem contador de pendências.

**Cenário 8: link antigo continua funcionando**

- **Dado** um link salvo para `/admin/feriados` (ou outra tela antiga);
- **Quando** é aberto;
- **Então** leva à mesma tela no endereço novo.

**Cenário 9: salvar só aparece quando há mudança**

- **Dado** uma tela de parâmetro com formulário;
- **Então** "Salvar" e "Descartar" aparecem na barra do topo só depois de uma alteração.

## Itens obrigatórios e quando contam como prontos

Confirmado com o Victor em 30/11/2026. Os critérios de "pronto" que dependem das regras da US-0066
entram em vigor com ela; até lá, valem os da coluna "nesta história".

| Item | Pronto quando (regra final) | Nesta história |
|---|---|---|
| Minha conta (o admin no time) | cargo, senioridade, vínculo e valor mensal do admin preenchidos | entra na lista com a US-0066 |
| Empresa | CNPJ, razão social, nome fantasia e endereço completo | entra na lista com a US-0066 |
| Perfis de acesso | já nasce pronto | idem |
| Serviços | um serviço ativo com centro de custo e forma de cobrança | idem |
| Tabela de preços | um papel com valor/hora | idem |
| Financeiro | os 4 percentuais (despesas administrativas, impostos, comissão, margem líquida) | uma versão vigente salva (hoje os 4 campos nascem 0 e não distinguem "vazio") |
| Encargos e folha | regime escolhido pelo admin | perfil de encargos salvo |
| Centros de custo | já nasce pronto (3 padrão) | idem |
| Feriados e folgas | já nasce pronto (nacionais automáticos) | existe feriado no ano corrente |
| Atividades internas | já nasce pronto (5 padrão) | existe atividade |
| Lembretes de timesheet | já nasce pronto (ligados) | sempre pronto (padrão de código) |
| Exceções de acesso | opcional | opcional |
| Integrações | opcional | opcional |

## Decisões pendentes

- Nenhuma que mude o aceite.

## Hipóteses para validar

- O contador do avatar e a Visão geral só aparecem para quem tem `configuracao:editar`. Quem tem só
  `catalogo:editar` ou `integracoes:gerir` vê no menu as seções dele, sem a Visão geral.

## Contexto técnico

- **Objetivo observável:** configurações fora do menu lateral, numa página com menu próprio, e o
  progresso do mínimo para funcionar calculado do dado.
- **Termos do domínio:** configurações da empresa; mínimo para funcionar; item obrigatório, opcional;
  pendência. Glossário: Oportunidade/Pipeline, sem "Lead/CRM/Funil".
- **Comportamento atual:**
  - PROVADO — grupo "Configurações" com 11 filhas em `src/components/layout/sidebar-nav.ts`;
  - PROVADO — rotas `/admin/*` em `src/App.tsx`, cada uma com `RoleProtectedRoute`
    (`configuracao:editar`, `catalogo:editar`, `integracoes:gerir`);
  - PROVADO — `src/components/layout/UserMenu.tsx` leva a `/admin/perfis` quando `employee.isAdmin`;
  - PROVADO — o guia do dono deriva o progresso de contagens reais (`src/lib/ownerGuide.ts`,
    ADR-0032), sem gravar passo;
  - PROVADO — o passo "O que você vende" do guia aponta para `[data-tour="nav-/admin/servicos"]` e
    `nav-group-/admin`, que somem com a mudança; o gate `npm run check:tour` acusa.
- **Comportamento esperado:** ver critérios.
- **Superfícies conhecidas:** `sidebar-nav.ts`, `nav-config.ts`, `AppSidebar.tsx`, `AppLayout.tsx`,
  `UserMenu.tsx`, `App.tsx`, páginas `src/pages/Admin*.tsx`, `src/lib/ownerGuide.ts`,
  `.harness/capability-matrix.md`.
- **Restrições e padrões aplicáveis:** tokens do tema implementado, sem texto explicativo na tela
  (padrão do time), estados e foco visíveis, WCAG AA — `.harness/patterns/design-system.md`;
  toda rota nova declara a capacidade — `boundaries.md` e ADR-0027; o progresso não é persistido —
  ADR-0032 e ADR-0058.
- **Contratos existentes:** PROVADO — capacidades `configuracao:editar`, `catalogo:editar`,
  `integracoes:gerir` em `src/lib/access/capabilities.ts`.
- **Riscos para investigar:**
  - a US-0058 (outra janela) altera `src/pages/AdminFinanceiro.tsx`, `capabilities.ts` e
    `capability-matrix.md`: mover a página para a moldura nova sem reescrever o conteúdo dela;
  - contagens da Visão geral leem dado financeiro (preço, percentuais): ler só "existe/não existe",
    sem trazer valor, e respeitar a RLS do tenant;
  - âncoras do tour e do guia que apontam para o menu antigo.
- **Provas esperadas:** cenários 1 a 9; o item volta a Falta quando o dado some (cenário 4); pessoa
  sem `configuracao:editar` não vê a Visão geral nem o contador (cenário 7); `check:tour` verde.
- **Fora do escopo:** regras da US-0066 e o diálogo da US-0067.

## Implementação

Branch `feat/us-0065-configuracoes`, a partir do `origin/main` de 30/11/2026. Sem migration.

- **Menu:** o grupo Configurações saiu de `NAV_ITEMS`; os itens da página moram em
  `CONFIG_NAV_ITEMS` no mesmo `sidebar-nav.ts` (o `check:tour` lê as rotas dali). O `AppSidebar`
  recebe itens, título, "Voltar ao Pulse" e as urls pendentes; o `AppLayout` troca o menu quando a
  rota começa com `/configuracoes`. As telas `Admin*.tsx` não mudaram (a US-0058 mexe em
  `AdminFinanceiro.tsx`).
- **Kanban (ajuste de 30/11):** `montarKanban` e a etapa de cada item (`EtapaDoItem`) na mesma regra;
  duas contagens a mais (`servicosCadastrados`, `precosCadastrados`) para saber o que foi começado.
- **Mínimo para funcionar:** regra em `src/lib/configuracoes/minimoParaFuncionar.ts`, contratos em
  `src/types/configuracao.ts`, contagens `head: true` em `src/services/configuracaoMinimaService.ts`,
  hook `useConfiguracaoMinima`. Qualquer gravação bem-sucedida dentro da página reconta.
- **Telas novas:** `ConfiguracoesVisaoGeral` e `MinhaConta`.
- **Avatar:** "Configurações" com o número de pendências e o sinal no avatar; senha, tour e primeiros
  passos foram para Minha conta.
- **Rotas:** `/configuracoes/...` com as capacidades de antes; `/admin/*` redireciona (com a busca);
  o retorno do Conta Azul continua em `/admin/integracoes/conta-azul/retorno`.
- **Tour e guia:** passos "catalog" e "admin" e o passo de catálogo do guia apontam para o menu
  novo e para o avatar (`data-tour="menu-conta"`). `npm run check:tour` verde.

- **Rewrite da Vercel:** `configuracoes` entrou na lista de segmentos do `vercel.json` (sem isso o F5
  em `/configuracoes` dava 404); `check-app-routes` verde.

**Provas automáticas (30/11/2026, refeitas com o kanban):** 80 testes em 7 arquivos; suíte com 498
passando e as mesmas 15 falhas antigas. Antes do kanban: 58 testes novos em 7 arquivos `src/test/configuracao*.test.ts(x)`,
cobrindo a regra do mínimo (cenário 4 incluso: o item volta a Falta quando o dado some), as contagens
`head: true` sem coluna de valor, as rotas com a mesma capacidade de antes, o redirecionamento de
`/admin/*` com a busca, o menu (grupo, bolinha, recolhido, um grupo por vez, colaborador só com Minha
conta), o avatar, a Visão geral, Minha conta e a recontagem depois de gravar. Suíte completa: 491
passam; as 15 falhas são de 5 arquivos que falham igual no `origin/main` limpo (alocação e portfólio,
sem relação com esta história). Build, `check:tour` e `check-app-routes` verdes; lint do projeto com o
mesmo total do `origin/main`.

Provas pendentes: conferir na tela, no localhost, os cenários 1 a 9.
