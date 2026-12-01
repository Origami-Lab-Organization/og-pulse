# US-0069 — Telas de configuração no mesmo padrão, como no protótipo

- **Status:** Pronto
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, 30/11/2026, depois da crítica de design das telas entregues na
  US-0065 ("pode seguir com a crítica e corrigir tudo"); protótipo
  https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F
- **Depende de:** US-0065 (página de Configurações)
- **Relacionadas:** US-0066 (super-admin, empresa, padrões), US-0058 (altera a tela Financeiro)

## Descrição

**Como** admin,
**quero** que todas as telas de configuração funcionem do mesmo jeito e sem texto para ler,
**para** configurar sem aprender cada tela de novo.

### Contexto

A US-0065 trocou a moldura das Configurações, mas as 11 telas de parâmetro continuaram como eram. A
crítica de design de 30/11/2026 achou: frases explicativas e termos internos ("tenant", chave técnica
de capacidade) na tela; o botão "Novo" em quatro lugares e tamanhos; "Salvar" sempre ativo e em
posições diferentes (o Financeiro tem dois); ícones e tamanhos de fonte fora do padrão; três jeitos de
mostrar carregamento; e telas bem diferentes do protótipo (Perfis, Preços, Encargos, Exceções).

### Escopo

- Inclui o **padrão comum**, em todas as telas:
  - título na barra do topo, sem frase de descrição;
  - "+ Novo …" na barra do topo, sempre igual;
  - "Salvar" e "Descartar" na barra do topo, só quando há alteração; nas telas com vigência
    (Financeiro, Encargos), a data "Vale a partir de" junto;
  - tabela densa com o estado vazio dentro dela; sem frase de "clique em…";
  - cartão com título curto e sem ícone; texto em caixa de frase; carregamento com esqueleto;
  - nenhum termo interno na tela ("tenant", chave técnica).
- Inclui o **redesenho do protótipo** em:
  - **Perfis de acesso:** matriz capacidade × perfil; abrir o perfil continua mostrando as pessoas;
  - **Exceções:** tabela Pessoa, Capacidade, Efeito, Desde;
  - **Tabela de preços:** grade papel × Júnior, Pleno e Sênior;
  - **Encargos e folha:** grade encargo × CLT e Pró-labore, com total;
  - **Financeiro:** percentuais e metas, um "Salvar" só, histórico de versões a um clique;
  - **Feriados:** seletor de ano; **Lembretes:** horário de Brasília;
  - **Serviços, Centros de custo, Atividades, Integrações:** o padrão comum.
- Não inclui:
  - as regras novas da US-0066 (super-admin travado, regime escolhido, feriados automáticos, prazo da
    exceção, padrões da conta nova);
  - mudar regra de cálculo, permissão ou o que cada tela grava.

## Critérios de aceite

**Cenário 1: salvar só com alteração**

- **Dado** uma tela de configuração com formulário;
- **Então** a barra do topo não mostra "Salvar";
- **Quando** o admin altera um campo;
- **Então** "Salvar" e "Descartar" aparecem na barra;
- **E** "Descartar" volta aos valores salvos.

**Cenário 2: criar sempre do mesmo lugar**

- **Dado** uma tela com cadastro (perfis, exceções, serviços, papéis, centros, feriados, atividades);
- **Então** "+ Novo …" está na barra do topo.

**Cenário 3: sem texto para ler**

- **Dado** qualquer tela de configuração;
- **Então** não há frase de descrição, dica que repete o rótulo nem "clique em…";
- **E** não aparecem "tenant" nem chaves técnicas.

**Cenário 4: perfis numa matriz**

- **Dado** a tela Perfis de acesso;
- **Então** cada linha é uma capacidade e cada coluna um perfil, com a quantidade de pessoas;
- **Quando** o admin marca ou desmarca células e salva;
- **Então** cada perfil alterado grava as capacidades dele, com as mesmas travas de hoje (o último
  perfil que gere perfis não perde essa capacidade).

**Cenário 5: preços em grade**

- **Dado** a Tabela de preços;
- **Então** cada linha é um papel e as colunas são as senioridades, com o valor por hora;
- **E** a tela não perde o que existe hoje (papéis inativos e arquivados continuam acessíveis).

**Cenário 6: nada muda no que é gravado**

- **Dado** qualquer tela redesenhada;
- **Então** o que ela grava, quem pode gravar e as regras de vigência continuam iguais.

## Decisões pendentes

- Nenhuma que mude o aceite.

## Hipóteses para validar

- O Financeiro é redesenhado sem mexer no que a US-0058 acrescenta à mesma página (validade do
  orçamento); se a US-0058 entrar antes, o redesenho a acompanha.

## Contexto técnico

- **Comportamento atual:** inventário da crítica de 30/11/2026 (PROVADO, por arquivo e linha, no
  levantamento da sessão).
- **Restrições:** tokens do tema implementado; sem texto explicativo (padrão do time); WCAG AA;
  mudanças em permissão passam pelos mesmos serviços e travas de hoje (`accessProfileService`,
  guarda `assert_tenant_keeps_profile_admin`); vigência (ADR-0036).
- **Riscos:** matriz de perfis gravando vários perfis de uma vez (falha parcial precisa ser visível);
  grade de preços sobre `role_rates` (papel × senioridade × status); conflito com a US-0058 em
  `AdminFinanceiro.tsx`.
- **Provas esperadas:** cenários 1 a 6; testes de tela por tela; suíte e build verdes.

## Implementação

Mesmo branch da US-0065 (`feat/us-0065-configuracoes`), em commit próprio; vai no mesmo PR.

- **Blocos comuns** (`src/components/configuracoes/`): `BarraDeSalvar` (Salvar e Descartar na barra só
  com alteração, com a vigência ao lado quando a tela grava versão), `BotaoNovo`, `ControleSegmentado`,
  `CartaoDeConfiguracao` com `LinhaVazia`, `LinhaDeAjuste`. As ações chegam à barra do topo por
  `AcoesDaPagina` (portal para `#pulse-acoes-da-pagina` no `AppHeader`).
- **Sem descrição na barra:** o `AppLayout` descarta a `description` das páginas em `/configuracoes`, sem
  editar as 11 páginas (o `AdminFinanceiro.tsx`, que a US-0058 altera, ficou intocado).
- **Telas:**
  - Perfis: matriz capacidade × perfil (`MatrizDePerfis`, regras em `lib/configuracoes/matrizDePerfis.ts`);
    cada perfil alterado grava pelo mesmo `useSaveRoleProfile`; a última "gerir perfis" não desmarca; a
    gaveta continua, aberta pelo nome do perfil, e fica bloqueada com alteração pendente;
  - Exceções: tabela Pessoa, Capacidade, Efeito, Motivo, Desde (sem chave técnica nem "tenant");
  - Preços: grade papel × senioridade com valor editável (`lib/configuracoes/gradeDePrecos.ts`); grava só
    `hourlyRate` das células alteradas; estado (Ativos, Inativos, Arquivados) no segmentado; mover e
    excluir valem para o papel. `RoleRatesTable` e `DeleteRoleRateDialog` saíram (sem outro uso);
  - Encargos: uma tabela encargo × CLT e Pró-labore, com 13º e férias, total e FGTS do aprendiz;
  - Financeiro: percentuais com "custo × fator" e a meta de projeto; "Salvar nova versão" com a vigência
    na barra; histórico de versões numa lateral; Metas do portfólio com ano no segmentado;
  - Feriados: um ano por vez (corrente e seguinte), Data, Dia, Nome, Tipo (`lib/configuracoes/feriadosDoAno.ts`);
  - Lembretes: horário de Brasília na tela, UTC no banco (`lib/configuracoes/horarioDeBrasilia.ts`); saíram
    "(UTC)" e os canais "Em breve";
  - Centros, Atividades: tabela com o ativo no switch; Integrações: sem frases, títulos no padrão;
  - Serviços: título "Serviços", "+ Linha" pela barra, tamanho de fonte da escala.
- **Minha conta (US-0065):** cartão da pessoa com foto, nome e cargo, e os dados que existirem (e-mail,
  perfil de acesso, jornada, último acesso), como texto e não campo; tema em dois cartões (Claro,
  Escuro); "Conta e ajuda" com senha, tour e primeiros passos; "Visão geral" mostra "9/11" no menu.

**Provas (30/11/2026):** 37 testes novos (`configuracoes.padrao`, `configuracoes.barra`,
`configuracoes.telas-padrao`): Salvar só com alteração e na barra; Lembretes gravam em UTC o que a tela
mostra em Brasília; Encargos total e Descartar; Preços gravam só a célula alterada; Perfis gravam por
perfil e travam a última "gerir perfis"; Feriados por ano. Suíte: 535 passam, as mesmas 15 falhas
antigas. Build, tipos, lint dos arquivos tocados, `check:tour` e `check-app-routes` verdes.

Fica de fora, conscientemente: renomear um papel inteiro na Tabela de preços (o diálogo de edição era por
linha papel × senioridade; renomear por ele separava o papel). Se fizer falta, vira ajuste.

### Releitura (01/12/2026, Victor)

Aprovada no protótipo https://claude.ai/artifact/4cw4xaX4ZBoQsFN2tHtfYE (15 telas), branch
`feat/configuracoes-releitura`, sobre a parte 3b da US-0066. Sem migration.

- **Barra do topo:** "+ Novo …" verde com o rótulo inteiro em todas as telas; Salvar sempre visível e
  ativo só com alteração (Descartar e vigência aparecem junto); as páginas perderam descrição e trilha.
- **Visão geral:** número com a barra de progresso; cartões com resumo, "Padrão" ou check, e seta.
- **Empresa:** Salvar desativado com obrigatório vazio (todos menos complemento); a tela abria em branco
  (corrigido também no PR #136).
- **Financeiro:** "Política de preço" com a composição do preço (custo, despesas, comissão, impostos e
  margem numa barra), impostos só leitura vindos de Impostos; meta de projeto e metas do portfólio com
  ano em lista.
- **Centros de custo:** coluna "Em uso" (serviços, projetos, atividades). **Encargos:** vírgula.
  **Feriados:** selo "era dd/mm" no nacional movido. **Preços:** "—" na célula vazia, "+" ao passar.
- **Perfis, Exceções, Atividades, Integrações, Serviços:** faixas, selos, linhas e cartão no padrão do
  protótipo.
- **Alertas (nova, `/configuracoes/alertas`):** lembretes de timesheet e o mapa dos outros avisos, sempre
  ligados; Lembretes saiu do menu Rotina e `/configuracoes/lembretes` redireciona. Configurar os outros
  avisos é a US-0073.

O teste `configuracoes.barra` ainda espera o Salvar escondido sem alteração (testes desligados nesta fase).
