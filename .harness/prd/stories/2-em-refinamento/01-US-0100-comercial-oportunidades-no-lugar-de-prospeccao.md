# US-0100 — Oportunidades no lugar de Prospecção, e o título pela empresa

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** EM REFINAMENTO (3 decisões pendentes, em "Pontos em aberto")
- **Módulo:** Comercial
- **Pipe:** os que começam no Comercial (Projetos e Fomento para clientes)
- **Épico:** Do Pipeline ao fim do projeto
- **Prioridade:** 1
- **Pedida por / em:** Victor Couto, 05/12/2026
- **Aprovada por / em:** —
- **Relacionadas:** US-0091 (serviço ao qualificar), US-0043 (renovação), US-0101, ADR-0040

## Descrição

**Como** pessoa do comercial,
**quero** que o quadro se chame Oportunidades em todo lugar e que cada card mostre a empresa, o
serviço e o nome da Oportunidade quando houver,
**para** não confundir Prospecção com Oportunidades e distinguir duas Oportunidades do mesmo cliente.

### Contexto

- **Já diz "Oportunidades":** o menu, o título da página, o botão "Nova oportunidade", a ajuda e o
  tour.
- **Ainda diz "Prospecção":** o endereço (`/comercial/prospeccao`); cinco textos de tela
  (Conciliação, o estado vazio e o Método das Métricas, o combo de empresa e um aviso de erro); as
  permissões em Perfis de acesso ("Ler a prospecção", "Editar a prospecção", num grupo que aparece
  como "prospeccao"); e o chat, cuja instrução manda dizer "Prospecção".
- **O card hoje:** o título é o nome próprio da Oportunidade, se houver, ou a empresa; a empresa só
  aparece embaixo quando há nome próprio. O serviço aparece mais abaixo, depois dos contatos e do
  responsável.
- **Números de 05/12/2026 (Origami):** 72 Oportunidades abertas, de 71 empresas; 1 empresa com duas;
  6 com nome próprio; 1 com serviço escolhido (o serviço entra ao qualificar, US-0091). 19
  notificações já enviadas guardam o endereço antigo.

### Escopo

- **Inclui:**
  - O endereço `/comercial/oportunidades`. O antigo redireciona e mantém o que vem depois do `?`.
  - Os atalhos antigos (`/pipeline`, `/crm`, `/comercial`, `/budgets`) vão direto ao endereço novo.
  - Os textos de tela, a ajuda e o tour.
  - As permissões em Perfis de acesso: nome do grupo e das duas permissões (decisão B).
  - O chat: instrução, descrições, cabeçalhos e mensagens falam "Oportunidades", e cada Oportunidade
    é citada pela empresa.
  - O card e a ficha: a empresa no título; o serviço e o nome abaixo (decisão A).
  - Diálogos e listas: a empresa, com o nome da Oportunidade quando houver.
  - Glossário, matriz de capacidades e ajuda atualizados.
- **Não inclui:**
  - Nomes internos: capacidades (`prospeccao:ler`, `prospeccao:editar`), tabelas, arquivos, o nome do
    servidor do chat (`og-pulse-prospeccao`) e das ferramentas dele.
  - "Prospecção" como atividade de prospectar (decisão C): o grupo "Prospecção" das Métricas, a seção
    "Prospecção" da ficha do serviço, a atividade interna do timesheet e o centro de custo.
  - Mensagens de erro raras escritas no banco ("Contato de prospecção não encontrado" e outras
    seis): mudar pede recriar sete funções. Ficam como dívida técnica (TD-0038), a corrigir quando
    cada função for mexida.
  - O link das notificações novas de renovação e de gatilho da empresa: continua saindo com o
    endereço antigo e chega pelo redirecionamento. Troca junto com a TD-0038.
  - O título padrão do orçamento e do projeto do Ganho, que continua como hoje.
  - O serviço na fala do chat.
  - Renomear as Oportunidades que já existem.

## Critérios de aceite

**Cenário 1: o endereço novo**

- **Dado** uma pessoa com acesso ao Comercial;
- **Quando** ela abre Comercial › Oportunidades pelo menu;
- **Então** o endereço é `/comercial/oportunidades` e a página se chama Oportunidades.

**Cenário 2: o endereço antigo continua valendo**

- **Dado** um link antigo, `/comercial/prospeccao?oportunidade=<id>`, de uma notificação já enviada
  ou de um favorito;
- **Quando** a pessoa abre o link;
- **Então** ela cai em `/comercial/oportunidades?oportunidade=<id>`, com a ficha aberta;
- **E** o mesmo vale para `?contato=`, `?empresa=` e `?aba=metricas`.

**Cenário 3: os atalhos antigos**

- **Dado** os endereços `/pipeline`, `/crm`, `/comercial` e `/budgets`;
- **Então** cada um leva direto a `/comercial/oportunidades`.

**Cenário 4: nenhuma tela chama o quadro de Prospecção**

- **Então** a Conciliação manda registrar o Ganho "em Oportunidades", com o link para o endereço novo;
- **E** o estado vazio e o Método das Métricas falam de Oportunidades;
- **E** o combo de empresa mostra o grupo "Empresas do Comercial", e o aviso de erro fala em "empresa
  do Comercial";
- **E** a ajuda e o tour apontam para o endereço novo, e a ajuda descreve o card como ele passa a ser.

**Cenário 5: Perfis de acesso**

- **Dado** o admin em Configurações › Perfis de acesso;
- **Então** o grupo e as duas permissões aparecem com o nome decidido em B, e a explicação da
  permissão cita Empresas, Oportunidades, Contatos e Métricas;
- **E** quem tinha a permissão continua com ela: muda o nome, não o acesso.

**Cenário 6: o chat**

- **Dado** o chat com o servidor atualizado;
- **Quando** a pessoa pede as Oportunidades dela;
- **Então** o chat fala "Oportunidades", nunca "Prospecção", e cita cada uma pela empresa, com o nome
  da Oportunidade quando houver;
- **E** quem não atualizou continua ouvindo "Prospecção" até rodar o instalador de novo.

**Cenário 7: card só com a empresa**

- **Dado** uma Oportunidade sem serviço escolhido e sem nome próprio;
- **Então** o card mostra a empresa no título e nada abaixo dele além do que já mostra hoje.

**Cenário 8: card com serviço e nome**

- **Dado** uma Oportunidade com serviço escolhido e nome próprio;
- **Então** o título é a empresa, e logo abaixo vêm o serviço e o nome, no formato decidido em A;
- **E** o serviço deixa de aparecer na parte de baixo do card; sem serviço, o "Maior fit" continua
  onde está.

**Cenário 9: duas Oportunidades da mesma empresa**

- **Dado** uma empresa com duas Oportunidades abertas;
- **Então** os dois cards têm a empresa no título e se distinguem pelo serviço e pelo nome;
- **E** o aviso de "outra Oportunidade em andamento" continua no card.

**Cenário 10: Oportunidade de renovação**

- **Dado** uma Oportunidade aberta pela renovação de um projeto ("Renovação — <projeto>");
- **Então** o título é a empresa, e "Renovação — <projeto>" aparece abaixo, como nome.

**Cenário 11: a ficha**

- **Dado** a ficha de uma Oportunidade;
- **Então** o título é a empresa; abaixo vêm o serviço e o nome, e depois o responsável e o último
  contato;
- **Quando** a pessoa edita o nome pelo lápis e salva;
- **Então** o nome muda abaixo do título, na ficha e no card; com o nome vazio, fica só a empresa.

**Cenário 12: diálogos e listas**

- **Dado** os diálogos de Ganho, Perda, Qualificar, Reunião e Excluir, e as listas de Oportunidades
  no Cliente, no Contato e na origem do projeto;
- **Então** a Oportunidade é citada pela empresa, seguida do nome quando houver
  ("Prumo · Extensão do contrato").

**Cenário 13: a página da empresa**

- **Dado** a lista de Oportunidades na página de uma empresa;
- **Então** cada linha mostra o serviço e o nome, porque a empresa já é a página.

**Cenário 14: o filtro**

- **Dado** o filtro "Empresa" do quadro;
- **Então** ele continua achando pela empresa e pelo nome da Oportunidade.

**Cenário 15: acesso**

- **Dado** uma pessoa sem `prospeccao:ler`;
- **Então** o endereço novo e o antigo recusam como hoje.

## Decisões (Victor Couto)

1. (05/12/2026) "Oportunidades" em tudo que a pessoa vê: título da página, endereço
   (`/comercial/oportunidades`, com o antigo redirecionando), textos da tela, ajuda e a fala do chat.
   Nomes internos (capacidades, tabelas) ficam.
2. (05/12/2026) Título: sempre a empresa; abaixo, o serviço (quando escolhido) e o nome da
   Oportunidade, quando ela for identificada. Vale para o mesmo cliente com mais de uma Oportunidade.

## Pontos em aberto

### Decisões pendentes

| # | Pergunta | Opções (**recomendada** em negrito) |
|---|---|---|
| A | Como ficam o serviço e o nome abaixo do título, no card e na ficha? | **1) Uma linha para cada um, só as que existirem** · 2) Os dois na mesma linha ("Serviço · Nome") |
| B | Como se chama, em Perfis de acesso, a permissão que abre Empresas, Oportunidades, Contatos e Métricas? | **1) Grupo "Empresas e oportunidades", com "Ler empresas e oportunidades" e "Editar empresas e oportunidades"** · 2) Grupo "Oportunidades", com "Ler as oportunidades" e "Editar as oportunidades" · 3) Não mexer agora |
| C | "Prospecção" continua onde é a atividade de prospectar (grupo das Métricas, ficha do serviço, atividade interna do timesheet, centro de custo)? | **1) Continua** · 2) Troca também nas Métricas e na ficha do serviço |

### Hipóteses para validar

Nenhuma.

### Provocações para produto

- O chat ainda chama cada card de "contato" nas confirmações, porque as ferramentas nasceram com
  esse nome (`list_contacts`, `move_contact_stage`). Vale uma história para o chat falar
  "Oportunidade" em tudo?
- Quem usa o chat só recebe o texto novo ao rodar o instalador de novo. Falta um aviso de versão.

## Contexto técnico

- **Comportamento atual:** PROVADO em 05/12/2026, por varredura do código e consulta ao banco.
  - Rota única `/comercial/prospeccao` (`src/App.tsx`), sem sub-rotas, com `?oportunidade=`,
    `?contato=` (legado), `?empresa=` e `?aba=metricas`. Os redirecionamentos de hoje usam
    `<Navigate replace>` e perdem a query.
  - Regra do nome em `opportunityName` e `hasOwnOpportunityName` (`src/types/prospect.ts`), usada em
    cerca de 20 lugares. O chat tem regra própria (`nomeDoCard`, `apps/mcp-prospeccao/src/format.ts`):
    nome, senão contato, senão empresa.
  - O serviço fica em `prospects.service_id` e já chega ao card; o rótulo é resolvido no cliente
    (`useRotuloDoServico`). O nome próprio fica em `prospects.title`, sem regra de unicidade.
  - As quatro telas do Comercial pedem `prospeccao:ler`. Os rótulos das capacidades estão na tabela
    `capabilities` (`20260915100000_prospeccao_capability.sql`) e o domínio `prospeccao` não tem
    rótulo em `DOMAIN_LABELS` (`src/types/accessProfile.ts`).
  - O instalador do chat baixa o servidor uma vez (`public/mcp/install.sh`); não há atualização
    automática.
- **Superfície:**
  - Endereço: `src/App.tsx`, `sidebar-nav.ts`, `nav-config.ts`, `src/lib/tour.ts`,
    `src/content/helpTopics.ts` e os links em `RevenueOutsideProjects`, `AcoesDaEmpresa`,
    `paginaDaEmpresa`, `ProspeccaoMetricas`, `BudgetForm`, `ProspeccaoEmpresas` e
    `commercialContactService`.
  - Textos: `RevenueOutsideProjects`, `ProspectMetrics`, `MethodSheet`, `ProspectCompanySelect`,
    `useProspectCompanies`, `helpTopics`.
  - Título: `src/types/prospect.ts`, `ProspectKanbanCard`, `OpportunityHeader`,
    `CompanyOpportunityList` e os diálogos e listas que usam `opportunityName`.
  - Perfis de acesso: `src/types/accessProfile.ts` e uma migration que só troca rótulo e descrição
    das duas capacidades (se a decisão B não for "não mexer").
  - Chat: `apps/mcp-prospeccao/src/index.ts`, `format.ts`, `metricas.ts`, `data.ts`, o README e o
    exemplo do instalador; gerar o bundle de novo (`scripts/build-mcp-bundles.sh`) e subir a versão.
  - Documentos: `.harness/domain-glossary.md`, `.harness/capability-matrix.md`,
    `.harness/tech-debt/log.md` (TD-0038).
- **Restrições:**
  - O redirecionamento mantém `location.search`, como o `RedirectMeuProjeto` de `src/App.tsx`.
  - Nomes internos não mudam: nenhuma capacidade, tabela, arquivo ou ferramenta é renomeada.
  - A migration, se houver, só atualiza texto; ensaio em BEGIN…ROLLBACK. Mesclar aplica.
  - Sem texto explicativo na tela; tipos de props em `src/types`; complexidade até 7 por função.
- **Provas esperadas:**
  - Vitest: redirecionamento com e sem query; `nav-config`; a regra do título (empresa, serviço,
    nome, nas quatro combinações); o card; o cabeçalho da ficha com a edição do nome.
  - e2e: os três roteiros que hoje entram por `/comercial/prospeccao` passam a entrar pelo endereço
    novo, e um entra pelo antigo para provar o redirecionamento. Na mesma rodada, os dois de Alertas
    que ficaram sem executar (`alertas-de-renovacao`, `configuracoes-acoes`).
  - Chat: bundle gerado e a chamada de teste que o instalador já faz.
  - Migration (se houver): ensaio no banco ligado, conferindo que nenhum perfil perde a capacidade.
