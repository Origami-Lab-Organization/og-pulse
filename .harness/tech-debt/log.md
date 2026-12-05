# Log de Divida Tecnica

> **Duas series de numeracao convivem neste arquivo.** A serie antiga (agosto, itens de
> alocacao e telas) e a serie da onda de perfis (PUL-198, setembro) reiniciaram a contagem,
> entao existe mais de um `TD-0011`, `TD-0016`, `TD-0017` e `TD-0018`. Referencia por
> numero sozinho e ambigua: citar sempre a origem, como "TD-0017 (serie PUL-198)". Unificar
> a numeracao e divida deste proprio log, e esta registrada abaixo como TD-0021.

## Aberto

- TD-0038 (aberto na US-0100, 05/12/2026; **decisão do Victor Couto**): **mensagens do banco ainda
  dizem "prospecção".** O quadro se chama Oportunidades em tudo que a pessoa lê, menos em sete
  funções do banco, cujas mensagens raras chegam à tela pela frase do erro: "Contato de prospecção
  não encontrado." (`mark_prospect_won`, `set_prospect_stage`, `prospect_activities_advance`,
  `prospect_activities_set_sequence`, `prospect_tasks_inherit_parent`), "Empresa de prospecção não
  encontrada." (`prospect_company_partners_guard`) e "Registrar o Ganho e criar o projeto é de quem
  edita a Prospecção." (`criar_projeto_do_ganho`). Mudar pede recriar as sete funções, várias
  definer, só por texto; ficou fora da US-0100. Junto vai o link das notificações novas, que ainda
  sai com `/comercial/prospeccao` e chega pelo redirecionamento: `avisar_renovacao_aberta`
  (20261203110000) e a Edge Function `company-watch` (`supabase/functions/company-watch/index.ts`).
  Próximo passo: ao mexer em cada função, trocar a frase ("Oportunidade não encontrada.", "Empresa
  não encontrada.", "...é de quem edita empresas e oportunidades.") e o link para
  `/comercial/oportunidades`; o redirecionamento do endereço antigo fica para os links já enviados.

- TD-0037 (aberto na US-0087, 02/12/2026; **decisão do Victor Couto**): **projeto concluído
  editado pela API.** Só a tela impede o GP de editar os dados de um projeto concluído
  (`isReadOnly` em `ProjectDetail`, que libera só quem tem `pessoa:editar-papel`); a policy de
  UPDATE de `projects` (`projeto:editar` + `can_manage_project`, 20260904220000) não olha a fase,
  então o GP grava pelo PostgREST nome, datas, cliente e condições comerciais do concluído. Horas e
  custos já têm guarda no banco (`guard_project_timesheet_entry`/`guard_project_cost_entry`,
  US-0030) e reabrir é `projeto:reabrir` (US-0043). Achado ao montar a tabela "Quem pode o quê"
  da `capability-matrix.md`. Próximo passo: gatilho BEFORE UPDATE em `projects` que, com usuário,
  recuse mudar o projeto com `portfolio_stage = 'completed'` sem `projeto:gerir-qualquer` (PU001),
  deixando passar o que a reabertura e o cancelamento gravam; ensaio com GP e admin.
  **Ampliado na US-0095 (04/12/2026, decisão do Victor Couto):** o mesmo vale para o projeto com a
  marca Cancelado. A tela deixa o cancelado só em leitura e o gatilho `a_status_segue_a_situacao`
  protege a marca (tirar só com `projeto:reabrir`), mas a policy de UPDATE não olha
  `cancelled_at`: o GP ainda grava os outros campos do cancelado pela API. O gatilho deste item
  recusa também `cancelled_at IS NOT NULL`, deixando passar `desfazer_cancelamento_do_projeto`.
  Corrigir antes de lançar o produto.

- TD-0036 (aberto na revisão do PR #151, orçamento composto, 02/12/2026): o seed do tenant de
  demonstração (`supabase/functions/seed-demo-tenant/index.ts`, seção 12) insere os dois orçamentos
  dos projetos de exemplo sem `prospect_id` e ignora o erro. Depois da migration 20261202230000, o
  gatilho `budgets_nasce_na_oportunidade` recusa esses inserts: a conta de demonstração nasce sem
  orçamento (`budget1`/`budget2` nulos, projetos sem `budget_id`), sem derrubar o seed. Não é uma
  troca simples: (1) os orçamentos são do cliente Tech e do Meridian, e as Oportunidades do seed
  (seção 13, criadas depois) são de outras empresas; (2) o gatilho força Rascunho no insert, e o
  seed quer um Aceito (projeto em andamento) e um Enviado, estados que só mudam pelas funções do
  banco (`enviar_orcamento`, `registrar_resposta_do_orcamento`), que exigem `auth.uid()` com a
  capacidade, e o seed roda com a service role. Próximo passo: criar no seed as Oportunidades
  (Oportunidade qualificada e Ganho) das empresas desses clientes antes dos orçamentos, gravar
  `prospect_id` e levar os estados por uma função de seed `security definer` que ligue
  `pulse.orcamento_estado` na transação (ou aceitar os dois como Rascunho), e passar a checar o
  erro do insert.

- TD-0035 (aberto no teste de ponta a ponta das US-0058 a US-0064, 01/12/2026; **decisão do
  Victor em 02/12/2026: corrigir antes de lançar o Pulse como produto para outras empresas**):
  a aprovação do orçamento fora da regra é garantida pela **tela**, não pelo banco. Fora da regra
  significa margem abaixo do mínimo ou comissões acima do máximo. Quem tem `orcamento:editar`
  consegue, com um UPDATE direto pela API, limpar `budgets.margin_override_pending` (e marcar
  `margin_override_approved`) e depois enviar e aceitar o orçamento sem a decisão do admin. O
  banco não sabe calcular a margem: a regra está em TS (BudgetForm, custos e comissões da
  US-0063). O aceite com a pendência marcada já é recusado (`registrar_resposta_do_orcamento`,
  20261201120000), mas a marca pode ser apagada antes. Hoje o risco é aceito porque só o time
  interno usa o sistema e o contorno exige chamar a API. Próximo passo: calcular a margem no banco
  a cada gravação, ou travar as colunas da aprovação para que só o admin as altere por uma função
  definer. É uma história própria; a garantia no banco pede ADR. Mesmo tipo de dívida da TD-0032.

- TD-0034 (aberto em 02/12/2026, fila de Configurações): o app sai num pacote só
  (`assets/app-*.js`), já com cerca de 5 MiB, e o service worker do PWA (ADR-0043) pré-carrega
  esse arquivo inteiro. O limite do pré-carregamento subiu de 5 para 8 MiB em `vite.config.ts`
  porque, acima dele, o `vite-plugin-pwa` derruba o build de produção. Próximo passo: carregar
  as rotas sob demanda (`React.lazy` por página, começando por Configurações, Orçamento e
  Analytics) e voltar o limite para 5 MiB; conferir que o PWA continua abrindo as telas sem rede.

- TD-0033 (aberto na US-0074, 02/12/2026): **migration registrada sem efeito.** O baseline da
  migração para o Supabase próprio (ADR-0026) gravou em `supabase_migrations.schema_migrations`
  as 55 migrations de 17/07 a 31/08 com `created_by = 'baseline-migracao-supabase-proprio'` e
  `statements` vazio, partindo do princípio de que o banco restaurado já as tinha. Não tinha:
  o Lovable parou de aplicar depois de 17/07. O `db push` passa a pular essas versões para
  sempre, e o drift fica invisível. Provado em 02/12 na família de `employee_versions`:
  20260721190000 e 20260721200000 (colunas; corrigidas por 20261202190000), o índice
  `employee_versions_one_open_per_employee` e o cron `activate-scheduled-employee-versions-daily`
  de 20260721150000, o corpo de `activate_scheduled_employee_versions` de 20260721210000/
  20260721220000, a RPC `cancel_scheduled_employee_version` de 20260721230000/20260721240000 e a
  constraint de 20260721250000 (esta já no ADR-0026). Consequência hoje: marco agendado para
  data futura nunca chega à ficha, e "Cancelar marco agendado" falha. O diff heurístico das
  outras versões do baseline (`ADD COLUMN`, `CREATE TABLE/FUNCTION/INDEX/POLICY`, cron) só achou
  objetos renomeados ou removidos por migrations posteriores, mas não substitui um diff de
  catálogo. Bloqueio: decisão do Victor, porque religar o cron passa a escrever em `employees`
  todo dia e o índice/constraint falham se houver sobreposição na linha do tempo. Próximo passo:
  migration que reaplique 20260721150000 (índice e cron), 20260721220000 e 20260721240000 depois
  do backfill da US-0074, e um `supabase db diff` contra o replay das migrations para fechar o
  resto do baseline.

- TD-0032 (aberto na US-0039, 24/11/2026): "abaixo do orçado, o planejamento só conclui com
  aprovação do admin" é garantido pela **tela**, não pelo banco. O resultado planejado depende
  da regra de custo em TS (`computeProjectCosts`, US-0025) e do orçamento; o banco não sabe
  calculá-lo, então a policy de `projects` UPDATE aceita `portfolio_stage = 'value_delivery'` de
  quem gere o projeto, com ou sem aprovação. Dois caminhos contornam hoje: o arrastar do card de
  Planejamento para Entrega de Valor no quadro do portfólio (US-0035) e um UPDATE direto. O
  histórico do pedido fica em `project_planning_approvals`, então o contorno é rastreável.
  Atualização (24/11/2026, mesma entrega): o arrastar para fora de Planejamento saiu do quadro
  (decisão do Victor); sobra o UPDATE direto. Próximo passo: se precisar de garantia no banco,
  uma função
  `conclude_project_planning` que exija o pedido aprovado quando o resultado gravado no pedido
  for menor que o orçado. Decisão de produto + arquitetura: pede conversa com o Victor e ADR.

- TD-0031 (aberto na US-0034/US-0036, 23/11/2026): a margem bruta do portfólio e o sino de
  margem dos cards calculam o forecast de **cada projeto ativo no cliente**
  (`src/services/portfolioForecastService.ts` + `usePortfolioForecasts`), carregando projeto,
  alocações, horas, custos e orçamento de um por um. Foi escolhido para dar o MESMO número da
  aba Financeiro (US-0025/US-0026/US-0031) sem duplicar a regra em SQL. Custo: muitas
  consultas por abertura do portfólio (cerca de 6 por projeto ativo), com cache de 5 min.
  Próximo passo: medir o tempo com o portfólio real; se pesar, uma função no banco
  (`SECURITY INVOKER`, para o RLS continuar sendo a barreira) que devolva, por projeto e mês, o
  planejado e o realizado, e o TS aplica a regra do forecast em cima. Decisão de arquitetura:
  pede ADR.

- TD-0030 (achado no typecheck da entrega do Meu Kanban, 21/10): `npx tsc -p
  tsconfig.app.json --noEmit` falha na HEAD com um erro so, em
  `src/pages/JornadaConfiguracoes.tsx:63`: o objeto montado a partir do formulario tem todos os
  campos opcionais e `TimeTrackingSettings` (`src/hooks/useTimeTrackingSettings.ts`) exige
  `tolerancia_entrada_minutos`. O build do Vite passa porque nao checa tipo, entao o erro nao
  bloqueia nada e por isso passou despercebido; o custo e que o typecheck do app nunca sai
  limpo, e erro novo some no meio do antigo. Provado reproduzindo numa worktree limpa da HEAD
  (sem nenhuma mudanca da sessao). Proximo passo: tipar o formulario com os campos obrigatorios
  (ou completar com os valores atuais antes de salvar) e conferir que a tela de Configuracoes
  da Jornada continua salvando igual.

- TD-0029 (achado no ensaio local da migration do Meu Kanban, 21/10):
  `supabase/migrations/20260427200000_personal_kanban.sql` tem duas crases soltas no fim da
  linha `created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()``, e o arquivo nao e SQL valido.
  Producao nao e afetada (a migration ja esta aplicada e o historico nao reexecuta), mas
  qualquer banco montado a partir do repo — `supabase db reset`, stub de teste, ambiente novo —
  quebra nesse arquivo. No ensaio de 21/10 a crase foi removida com `sed` so na copia local.
  Proximo passo: remover as crases do arquivo. Nao muda o schema nem o checksum que importa
  para producao, mas confirmar com `supabase migration list` que a versao continua marcada
  como aplicada.

- TD-0028 (achado ao conferir as historias da onda S2 contra producao, 17/09): `supabase
  migration list` mostra QUATRO migrations aplicadas em producao **sem arquivo no
  repositorio** — `20260915100000`, `20260915110000`, `20260915120000` e `20260915130000`,
  todas de 15/09, com a coluna `Local` vazia nas quatro. Fura o boundary "nao alterar schema
  Supabase sem migration versionada": o schema de producao carrega quatro alteracoes que
  ninguem consegue ler, revisar ou reproduzir a partir do repo, e a proxima migration nasce
  sobre um estado desconhecido. Tambem quebra a paridade que o stub de teste depende (ver
  `db-testing`): um stub montado pelo repo nao e mais igual a producao. Nao investigado — o
  Italo optou por olhar depois (17/09). Proximo passo, ANTES de escrever qualquer migration
  nova: descobrir a origem (branch ou outra maquina com os arquivos? aplicadas pelo
  dashboard?) e, se nao houver arquivo em lugar nenhum, extrair o SQL de
  `supabase_migrations.schema_migrations` (coluna `statements`) e versionar as quatro no repo.

- TD-0027 (achado ao investigar "editei projeto que nao gerencia", 04/09): existem DOIS
  tenants com o nome "Origami Lab". O de 21/01 tem 3 funcionarios, 0 projetos e 5 pessoas com
  perfil; o de 27/01 tem 20 funcionarios e 24 projetos, e e o real. O primeiro parece residuo
  da migracao do Lovable. Consequencia pratica: toda consulta agregada por nome de cliente
  soma dois clientes, e a tela de perfis mostra dois conjuntos de "Admin/Gerente/RH/Colaborador".
  Nao foi mexido — apagar tenant e destrutivo e precisa de decisao. Verificar antes se as 3
  pessoas do residuo tem login ativo.

- TD-0026 (achado ao alinhar tela e RLS, 04/09): `project_activity_settings` tem policy
  `ALL` com apenas isolamento por cliente. Ou seja, qualquer pessoa do cliente escreve a
  configuracao do quadro de QUALQUER projeto — colunas, WIP, sprints. A interface restringe a
  quem pode administrar o projeto, entao a direcao e segura hoje, mas a barreira nao existe:
  quem chamar a API direto passa. Mesma familia do achado dos cartoes de kanban. Correcao:
  policy por `can_manage_project`, como as irmas `project_activity_tasks` e `project_folders`.

- TD-0025 (achado ao alinhar tela e RLS, 04/09): a escrita de hora planejada em
  `project_member_months` exige `financeiro:editar` por cliente, sem escopo de projeto. A
  decisao de escopo do gerente ("edita so o que gerencia") vale para `projects` e para as 20
  filhas que usam `can_manage_project`, mas NAO para hora planejada: ali um gerente alcanca
  qualquer projeto do cliente. A tela ja restringe ao projeto proprio, entao ninguem esta
  fazendo isso pela interface — a policy e que nao acompanha a decisao. Correcao: somar
  `can_manage_project` ao predicado, medindo o impacto antes.

- TD-0023 (achado ao expor lancamento de hora pelo MCP, 04/09): em `project_timesheets` as
  duas colunas de autoria apontam para tabelas DIFERENTES —
  `created_by` referencia `employees(id)` e `updated_by` referencia `auth.users(id)`. Passar
  o mesmo id nas duas estoura foreign key, e foi o que aconteceu no primeiro teste da
  ferramenta. Nao e ambiguidade teorica: qualquer codigo novo que grave apontamento erra em
  metade das vezes, e o erro so aparece em runtime. Padronizar em `employees(id)`, que e o
  que o resto do schema usa para autoria, com migration que converte os valores existentes.

- TD-0022 (aberto em 04/09, com a escrita de Oportunidade pelo MCP): a regra de escrita de
  dominio passa a existir em DOIS lugares — `src/services/leadService.ts` para a tela e
  `apps/mcp-drive/src/writes.ts` para o chat. Hoje a duplicacao e pequena e consciente (os
  campos simples e o Follow Up, que sao tres colunas), e as operacoes com efeito colateral
  ficaram DE FORA do MCP exatamente para nao duplicar: fechar negocio orquestra 282 linhas
  em `useCloseBusinessDeal` (ativa orcamento, cria projeto, calcula valor) e dar perda
  arquiva e marca follow-ups como `skipped`. Mas duplicacao pequena e como a divergencia
  comeca: no dia em que a tela mudar a regra, o chat continua com a antiga e ninguem
  percebe, porque os dois "funcionam".
  **Contraste que vale registrar:** o lancamento de HORA, exposto no mesmo dia, nao duplicou
  regra nenhuma — a RLS de `project_timesheets` ja carrega alocacao da propria pessoa,
  recusa de periodo travado e o custo por trigger, entao a ferramenta so monta a linha. Onde
  a regra esta no banco, expor pelo MCP nao cria divida; onde esta na aplicacao, cria.
  **Correcao durradoura:** mover a operacao para UMA implementacao que os dois consomem —
  funcao no banco com `SECURITY INVOKER` (roda como quem chama, entao a RLS continua sendo
  a barreira) exposta como RPC. A tela chama a RPC, o MCP chama a mesma RPC. Enquanto nao
  houver, toda mudanca em regra de escrita de Oportunidade tem de conferir os dois arquivos
  — e o `ai-review-checklist.md` passa a pedir isso.

- TD-0021 (deste log, aberto em 04/09): a numeracao colidiu entre a serie de agosto e a da
  onda de perfis, e ha ID repetido com significados diferentes. Enquanto nao for unificada,
  toda citacao precisa dizer a serie. Correcao: renumerar uma das series em ordem
  cronologica, atualizando as referencias em ADRs, checklist e mensagens de commit que
  citam TD por numero.


- TD-0020 (PUL-211, achados na correcao do bucket `employee-photos`): dois residuos que a
  correcao de tenant NAO resolve. (a) **28 objetos na raiz do bucket**, nenhum com pasta de
  tenant; 20 estao referenciados por `employees.foto_url` e 8 nao estao referenciados por
  ninguem. A escrita neles passa a ser negada pela policy nova, o que e inofensivo — o fluxo
  do produto nunca sobrescreve foto, sobe objeto novo com nome aleatorio e regrava
  `foto_url`. Limpar os 8 orfaos exige a API de storage, nao SQL: renomear
  `storage.objects.name` por SQL move o registro sem mover o arquivo, e a foto quebra.
  (b) **o bucket e publico** (`storage.buckets.public = true`) e a policy de SELECT nao
  filtra tenant, com `roles = public`. Para bucket publico isso e quase irrelevante na
  pratica — a leitura por URL publica passa pelo CDN e nao chega a avaliar RLS — mas
  significa que **qualquer pessoa com a URL ve a foto de qualquer tenant**, e as URLs sao
  previsiveis o suficiente para constarem em `foto_url`. Fechar de verdade exige tornar o
  bucket privado e servir por URL assinada, o que muda o carregamento de toda tela que
  mostra avatar — decisao de produto, nao correcao de policy. Mesma situacao vale para
  `company-logos`. Registrar e decidir; nao mexer por conta.

- TD-0019 — RESOLVIDO em 04/09 (migrations 20260904230000 e 240000), com a decisao de
  aposentar o mecanismo antigo. As 20 policies que ainda decidiam por papel viraram: as 7 de
  governanca do modelo passaram a `pessoa:editar-papel`, e 13 ganharam vocabulario novo —
  `estrategia:editar` (Admin+Gerente), `ferias:administrar`, `lancamento:desfazer` e
  `alocacao:ler-tudo` (so-admin). Paridade zero nas cinco, pessoa por pessoa, medida contra o
  schema real. **A objecao registrada aqui continua verdadeira em tese**: a governanca do
  mecanismo passou a ser decidida pelo proprio mecanismo, e a unica rede e a invariante do
  ultimo administrador (20260902170000) — que existe para isso e recusa a operacao que
  deixaria o tenant sem ninguem capaz de gerir perfis.
- TD-0018 — RESOLVIDO em 04/09 (migrations 20260904210000 e 20260904220000), com a decisao
  P4 respondida pelo negocio: gerente edita apenas o projeto que gerencia. As 20 policies de
  `projeto:editar` passaram a compor capacidade E relacao; nas filhas o escopo entrou DENTRO
  do EXISTS que resolve `projects p`, senao valeria para qualquer projeto do tenant. O
  `has_role(admin)` de dentro de `can_manage_project` saiu, substituido pela capacidade
  `projeto:gerir-qualquer` (so-admin) — um passo da aposentadoria do mecanismo antigo.
  Impacto medido antes de aplicar: 27 de 174 pares pessoa x projeto perdem edicao, 2 pessoas
  afetadas. A descricao de `projeto:editar` na tela deixou de prometer mais do que o banco
  aplica.
  **Registro original:**
- TD-0018 (registrado em PUL-201 grupo 3, DECISAO DE PRODUTO pendente): a matriz diz que
  gerente edita projeto e financeiro "apenas onde e o gerente responsavel" (escopo PM), mas
  as policies VIGENTES de `projects`, `project_costs`, `project_commissions` etc. usam
  qualquer-gerente. A virada preservou o vigente (dia 1 = dia 0). Estreitar para PM e toggle
  de politica, nao mecanismo — exige decisao (P4 da matriz) e mudanca de policy para
  `has_capability(...) AND can_manage_project(...)`. Enquanto nao decidir, a descricao de
  `projeto:editar` na tela diz "apenas onde a pessoa e o gerente responsavel" e o banco NAO
  aplica isso — a descricao promete mais restricao do que existe.
- TD-0014 (achado em PUL-200/PUL-208): o historico de migrations **nao aplica do zero**, e
  ha **dois trilhos de migration sobrepostos** no mesmo diretorio — um com nomes de UUID
  (Lovable) e um com nomes descritivos (manual), unidos pela migracao do ADR-0026.
  `supabase start` falha em `20260311214619` com `relation "activity_types" already
  exists`. Sete grupos de tabela falhariam do zero: activity_types, activity_type_employees,
  activity_timesheets, subscriptions, budget_subscriptions, project_subscriptions e
  strategy_guardrails. Ha tambem `CREATE TYPE time_entry_type` duplicado, 15 nomes de
  policy criados 2-3x e 8 nomes de trigger duplicados.

  **DECISAO (02/09): nao reaplicar o historico antigo.** Corrigir a duplicacao foi
  avaliado e descartado — nenhum ambiente reaplica o historico, entao o conflito e inerte
  na pratica. Consequencias aceitas:

  1. **Nao existe ambiente reproduzivel.** A prova de paridade da PUL-209, que e o gate
     para virar as policies em PUL-201, so pode ser feita contra o banco real. O contorno
     usado em PUL-200 — harness em Postgres puro com stub das dependencias — cobre
     sintaxe, paridade das policies tocadas e logica de has_capability, mas nao paridade
     sobre dados reais.
  2. **Migration nova e validada primeiro em producao**, porque o deploy aplica no build
     de Production (scripts/vercel-build.sh, ADR-0026).

  **Incerteza que a decisao NAO resolve** — os pares nao sao todos duplicatas identicas, e
  qual trilho o banco aplicou muda o schema efetivo:

  - `subscriptions` (20260320022644 vs 20260320120000/1/2): a versao UUID tem
    `CHECK (category IN (...))`, `CHECK (billing_cycle IN (...))` e `NOT NULL DEFAULT`; a
    descritiva tem as mesmas colunas nullable e sem CHECK.
  - `strategy_guardrails` (20260428000000 vs 20260428124325): a descritiva tem
    `tenant_id UUID NOT NULL REFERENCES tenants(id)`; a versao UUID nao tem a foreign key.
  - `activity_types` e as duas tabelas irmas: semanticamente identicas (so formatacao).

  Ou seja: pode nao haver CHECK em `subscriptions` nem FK de tenant em
  `strategy_guardrails`, e nao se sabe sem olhar o catalogo. Proximo passo, quando houver
  acesso de leitura ao banco: `SELECT ... FROM pg_constraint` nessas duas tabelas, e
  `pg_policies` para fechar tambem a lacuna INFERIDA de .harness/capability-matrix.md.
- TD-0012 — RESOLVIDO EM PARTE em 04/09, e o resto rebaixado de risco para limpeza. O
  mecanismo antigo foi aposentado: `user_roles`, o tipo `app_role`, `has_role`,
  `is_admin_or_manager` e `is_manager_in_tenant` sairam do banco, e nenhuma policy, funcao,
  Edge Function ou tela os le. **Ficam** as colunas `employees.system_role` e
  `employees.is_gerente`, por decisao explicita: deixaram de ser fonte concorrente na
  PUL-203 e hoje sao PROJECAO derivada por trigger, como `isAdmin` no front. Cerca de
  quarenta arquivos as leem para exibir; remover e limpeza cosmetica com superficie de
  regressao grande e valor de seguranca zero, porque ninguem decide acesso por elas. A
  sincronia passou a disparar na mudanca de PERFIL e na mudanca da matriz do perfil, que sao
  as novas fontes.
- TD-0024 (aberto em 04/09, na aposentadoria): as tabelas de reembolso guardam 124 linhas de
  um modulo retirado do produto (ADR-0007). As policies delas foram convertidas para
  `lancamento:desfazer` para nao segurar a aposentadoria, mas isso e predicado de espera: o
  destino do dado (arquivar, exportar, descartar) e decisao de produto que ninguem tomou.
- TD-0001: `allocationService.allocateToProject` / `deallocateFromProject` e a regra
  `canEditProject` do EmployeeAllocationPanel ficaram sem teste (testes desativados na
  sessao de 2026-06-19). E logica de negocio + autorizacao por recurso (ADR-0002/0005).
  Cobrir com Vitest: editar/alocar/desalocar habilitado so para admin ou PM dono;
  somente-leitura para gerente nao-PM. Ref ADR-0002 ("detalhe read-only para gerente
  nao-PM" ja consta como teste esperado).
- TD-0003: `useAnalyticsFilterOptions` usa cast `as any[]` na resposta do join
  `projects → employees` porque o Supabase SDK não infere tipos de joins com alias
  (`manager:employees`). Solução: gerar tipos via `supabase gen types` e tipar o
  resultado do join explicitamente. Baixa prioridade — sem impacto funcional ou de segurança.
- TD-0002: "Papel no projeto" no painel de alocacao usa os cargos da equipe como
  sugestao, nao papeis especificos de projeto. Se o time precisar de taxonomia de
  papeis de projeto (ex.: Tech Lead, PO), modelar tabela/enum dedicada no banco —
  candidata a ADR proprio. Mesma limitacao ja existe no ProjectTeamSection (campo livre).
- TD-0003 (ADR-0006): concluir a limpeza final da migracao de alocacao de equipe.
  Fase 1 (backfill + guarda anti-dupla-contagem) escrita em
  20260619160000_backfill_role_allocations_phase1.sql. Fases 2/3 parcialmente
  concluidas em 20260619170000_complete_role_allocations_cutover.sql: snapshot
  `cost_per_hour` no `project_role_allocations`, RPCs de alocacao lendo o modelo
  novo como fonte canonica de planejamento, painel salvando por `allocation_id`
  e analytics planejado usando o snapshot novo. Pendente: Fase 4 — nao deletar
  `project_members`/`project_member_months` ate migrar `project_timesheets`,
  `MonthlyTimesheetView`, `useProjectTimesheets`, fluxos de correcao/aprovacao e
  relatorios que ainda dependem de `project_member_id`.

- TD-0004: `ProjectPlanningOverviewTab` usa `as any` (suprimido com
  `eslint-disable-next-line @typescript-eslint/no-explicit-any`) em dois pontos:
  (1) `.update({ portfolio_stage, status, start_date })` — `portfolio_stage` não consta
  nos overloads gerados do SDK; (2) `.from('notifications' as any).insert(notifications
  as any)` — tabela `notifications` sem tipagem gerada. Workaround: comentários
  `eslint-disable-next-line` nos três locais afetados. Solução definitiva: rodar
  `supabase gen types` para gerar `Database` atualizado; adicionar `portfolio_stage`
  ao mapeamento em `projectService.update`. Status: aberto. Prioridade: baixa —
  sem impacto funcional ou de segurança. Próximo passo: próxima rodada de geração
  de tipos do Supabase.

### TD-001 — cast `as any` em benefitService e toolService
- **Status**: aberto
- **Prioridade**: baixa
- **Arquivos**: `src/services/benefitService.ts`, `src/services/toolService.ts`
- **Impacto**: perda de type-safety nas chamadas ao Supabase client nestes dois services enquanto a dívida existir; sem impacto em runtime pois os retornos são recastados para os tipos corretos (`as unknown as BenefitDB[]`).
- **Causa raiz**: tabelas `benefits` e `tools` criadas via migration ainda não foram aplicadas no ambiente, portanto o `types.ts` gerado automaticamente não as conhece. O Supabase client rejeita `.from('benefits')` e `.from('tools')` no nível de tipo.
- **Próximo passo**: após o PM rodar as migrations no Supabase, executar `supabase gen types typescript --local > src/integrations/supabase/types.ts`, remover o `as any` e o comentário `eslint-disable` de ambos os services. Remover também os casts `as unknown as BenefitDB[]` / `as unknown as ToolDB[]` desnecessários.

### TD-002 — `(employee as any)[field]` no acesso dinâmico a campos versionados
- **Status**: aberto
- **Prioridade**: baixa
- **Arquivos**: `src/pages/EmployeeDetail.tsx`, `src/components/employees/EmployeeFormDialog.tsx`
- **Impacto**: perda de type-safety na comparação de campos versionados; sem impacto em runtime pois os nomes dos campos batem com os da interface `Employee` gerada por `dbToEmployee`.
- **Causa raiz**: o array `versionedFields` usa nomes camelCase do `FormData` (ex: `salarioMensal`, `jornadaDiaria`) que não são reconhecidos pelo TypeScript como índices válidos de `Employee` sem cast explícito.
- **Próximo passo**: tipar `versionedFields` como `Array<keyof Employee & keyof FormData>` e usar uma função de comparação com assinatura tipada, eliminando o cast `as any`.

### TD-003 — cast `as any` em vacationService (tabelas de férias)
- **Status**: aberto
- **Prioridade**: baixa
- **Arquivos**: `src/services/vacationService.ts`, `src/components/inbox/InboxVacationDetail.tsx`
- **Impacto**: perda de type-safety nas chamadas ao Supabase client para `vacation_requests`, `vacation_request_approvals`, `notifications` e `user_roles` enquanto a dívida existir; sem impacto em runtime (retornos recastados para `VacationRequestDB` / `VacationApprovalDB`). A lógica crítica de negócio (saldo e aprovação) está extraída e testada em `src/lib/vacationBalanceCalculator.ts` e `src/lib/vacationApproval.ts`, fora do service.
- **Causa raiz**: tabelas `vacation_requests` e `vacation_request_approvals` criadas em `supabase/migrations/20260619120000_vacation_management.sql` ainda não aplicadas no ambiente, então o `types.ts` gerado não as conhece (mesma situação do TD-001, ver ADR-0003).
- **Próximo passo**: após aplicar a migration no Supabase, rodar `supabase gen types typescript --local > src/integrations/supabase/types.ts`, remover os `as any` e o `eslint-disable` do `vacationService.ts`.

### TD-0008 — cast `as any` em useTimesheetOnboarding (coluna/RPC fora dos tipos gerados)
- **Status**: aberto
- **Prioridade**: baixa
- **Arquivos**: `src/hooks/useTimesheetOnboarding.ts`
- **Impacto**: `supabase/migrations/20260722000000_timesheet_onboarding.sql` adiciona as colunas `employees.timesheet_onboarding_seen`/`timesheet_onboarding_seen_at` e a RPC `complete_timesheet_onboarding()`, mas o `src/integrations/supabase/types.ts` gerado ainda não os conhece (migration não rodada no ambiente/tipos não regenerados). O hook usa `(supabase.from('employees') as any)` e `(supabase.rpc as any)('complete_timesheet_onboarding')` para contornar — mesma situação do TD-0001/TD-0003 (onboarding geral). Sem risco funcional (a query é defensiva: erro/coluna ausente sempre resulta em `seen: true`, nunca força o onboarding indevidamente).
- **Causa raiz**: migration nova ainda não aplicada no ambiente onde os tipos foram gerados pela última vez.
- **Próximo passo**: depois de aplicar a migration, rodar `supabase gen types typescript --local > src/integrations/supabase/types.ts` e remover os casts `as any`.

### TD-0007 — motor de auto-save de timesheet duplicado (linha antiga + hook novo)
- **Status**: aberto
- **Prioridade**: média
- **Arquivos**: `src/hooks/useCellAutosave.ts`, `src/components/timesheets/TimesheetWeekRow.tsx`
- **Impacto**: a lógica sensível de auto-save de célula (debounce 2s, flush no blur, retry 5s, anti-flick `editedValuesRef`, cap 12h, guard offline) agora existe em DOIS lugares: extraída no hook `useCellAutosave` (consumido pela nova experiência de `/my-timesheet` e componentes de grade) e ainda inline dentro de `TimesheetWeekRow` (usado por `TimesheetByProject`, `TimesheetByEmployee` e `GlobalSaveIndicator` — telas admin/PM). Risco de divergência futura se uma cópia mudar e a outra não.
- **Causa raiz**: decisão consciente de NÃO refatorar `TimesheetWeekRow` na substituição de `/my-timesheet` — sem rede de testes automatizados no projeto (testes desativados), tocar no motor da linha compartilhada admin/PM traria risco de regressão em código financeiro sem verificação. O hook foi portado verbatim da linha, então as cópias começam idênticas.
- **Próximo passo**: quando houver testes/QA cobrindo `TimesheetByProject` e `TimesheetByEmployee`, refatorar `TimesheetWeekRow` para consumir `useCellAutosave` (mesma extração já validada na nova grade), eliminando a duplicação.

### TD-0006 — LaborCostSection (Custos) não reconcilia com o KPI de custo realizado quando a equipe do projeto já mudou
- **Status**: aberto
- **Prioridade**: média
- **Arquivos**: `src/hooks/useProjectLaborBreakdown.ts`, `src/components/projects/detail/costs/LaborCostSection.tsx`
- **Impacto**: o KPI "Custo Incorrido"/"Custo Realizado" (`ProjectFinancialTab.tsx`, `ProjectOverviewTab.tsx`, `ProjectCostsTab.tsx`) agora soma TODOS os timesheets do projeto por `project_id`, incluindo lançamentos cujo `project_member_id` não corresponde a nenhum membro atual (equipe trocada ao longo do projeto — caso real encontrado no projeto "Prumo Obras - Fase 2": R$135.613,01 lançados vs. R$145,12 mostrados antes da correção). `useProjectLaborBreakdown` (detalhamento por pessoa na aba Custos) continua atribuindo custo só a membros atuais — lançamentos órfãos não aparecem em nenhuma linha, então a soma da tabela por pessoa pode ficar menor que o KPI do topo da aba nesses projetos.
- **Causa raiz**: não há hoje um jeito de resolver a identidade (nome do colaborador) de um `project_member_id` que não está mais em `project.members` — precisaria de um registro histórico (ex.: `project_team_rows` com status `deallocated`) mapeado de volta para `employee_id`.
- **Próximo passo**: usar `project_team_rows`/histórico de desalocação para resolver a identidade de membros removidos e adicionar uma linha "Ex-membros" (ou similar) no `LaborCostSection` somando o que não resolve para ninguém atual, fechando a reconciliação centavo a centavo mencionada no comentário de `useProjectLaborBreakdown.ts`.

### TD-0005 — backfill de cost_per_hour não cobre projetos planning/paused
- **Status**: aberto
- **Prioridade**: baixa
- **Arquivos**: `supabase/migrations/20260721170000_backfill_active_project_cost_snapshots.sql`, `supabase/migrations/20260721160000_employee_cost_snapshot_admission_termination_window.sql`
- **Impacto**: `project_member_months`/`project_timesheets` de projetos com status `planning`/`paused` mantêm o `cost_per_hour` antigo (sem o recorte de admissão/desligamento) até serem recalculados. Sem impacto na margem exibida hoje para projetos ativos — decisão de escopo explícita (usuário pediu recálculo só para projetos ativos).
- **Causa raiz**: `recalculate_employee_cost_snapshots_for_active_projects()` filtra por `projects.status = 'active'`.
- **Próximo passo**: quando um projeto `planning`/`paused` virar `active`, rodar `SELECT public.recalculate_employee_cost_snapshots(employee_id)` para cada colaborador alocado nele (ou reexecutar a função de backfill, que é idempotente). Considerar futuramente disparar isso automaticamente na transição de status do projeto.

### TD-0009 — Alteração manual de função no Supabase (fora de migration) reverteu filtro de negócio sem deixar rastro
- **Status**: instância corrigida (`20260722150000_reapply_aloca_em_projetos_allocation_filter.sql`); risco de processo continua aberto
- **Prioridade**: alta
- **Arquivos**: `supabase/migrations/20260722150000_reapply_aloca_em_projetos_allocation_filter.sql`, `supabase/migrations/20260722090000_employee_allocation_eligibility.sql` (ADR-0010)
- **Impacto**: durante a sessão de 2026-07-22, alguém rodou `CREATE OR REPLACE FUNCTION public.get_allocation_employee_month_summary` direto no SQL Editor do Supabase (provavelmente ao resolver, em paralelo, o bug de visibilidade de PM que motivou `20260722130000_project_role_allocations_pm_tenant_read.sql`), a partir de uma versão da função anterior ao filtro `aloca_em_projetos` recém-adicionado (`20260722090000`). O `CREATE OR REPLACE` reescreveu a função inteira e apagou o filtro silenciosamente — sem erro, sem aviso, sem nenhuma migration registrando a mudança. Sintoma: colaborador marcado como "não aloca em projetos" continuava aparecendo na grade de Alocação mesmo com o banco e o RLS corretos, confirmado só depois de comparar `pg_get_functiondef()` contra as migrations do repositório.
- **Causa raiz**: alteração de função de banco feita fora do fluxo de migration versionada — viola `.harness/boundaries.md` ("Nao alterar schema Supabase sem migration versionada"). `CREATE OR REPLACE FUNCTION` não avisa sobre divergência com a última versão versionada; drift fica invisível até alguém comparar manualmente.
- **Próximo passo**: nenhuma alteração de função/policy/trigger deve ser aplicada direto no SQL Editor — sempre via migration, mesmo para "correções rápidas" durante debugging em paralelo. Se recorrer, considerar um script de CI que rode `pg_get_functiondef` das funções críticas de alocação/folha e diffe contra o corpo esperado nas migrations, para detectar drift automaticamente.

### TD-0016 — Stack local do Supabase não sobe: replay das migrations falha
- **Status**: aberto
- **Prioridade**: alta
- **Arquivos**: `supabase/migrations/` (falha ao aplicar a migration que cria `activity_types`)
- **Impacto**: `npx supabase start` não conclui — o replay do histórico quebra ao criar `activity_types`. Consequências práticas: ninguém consegue regenerar `src/integrations/supabase/types.ts` localmente (é o que sustenta TD-0008, TD-0011 e TD-0015, todos "cast `as any` até rodar gen types"), não dá para testar migration antes de aplicar, e a skill `db-testing` do Harness não tem ambiente descartável para rodar. Toda validação de RLS e trigger vira inspeção manual de SQL.
- **Causa raiz**: não diagnosticada. O erro aparece ao executar o `CREATE TABLE activity_types`; a migration isolada parece válida, então a hipótese mais provável é ordem/dependência entre migrations antigas ou divergência entre o schema real (evoluído pelo painel do Lovable Cloud) e o histórico versionado — mesma família do TD-0009.
- **Próximo passo**: rodar `npx supabase start --debug` para capturar o erro real do Postgres, e comparar o schema remoto com o replay local (`supabase db diff`). Se a divergência for grande, o caminho provável é uma migration de squash/baseline consolidando o estado atual, o que também destrava a regeneração de tipos.

### TD-0015 — cast `as any` em project_folders e project_files.folder_id
- **Status**: aberto
- **Prioridade**: baixa
- **Arquivos**: `src/services/projectFolderService.ts`, `src/services/projectFileService.ts`
- **Impacto**: a tabela `project_folders` e a coluna `project_files.folder_id` foram criadas em `20260811170000_project_folders.sql`, mas o `src/integrations/supabase/types.ts` gerado ainda não as conhece. Mesma situação de TD-0008/TD-0011 — sem risco funcional (RLS e triggers continuam sendo aplicados pelo Postgres), só a tipagem estática do client fica cega nessas duas bordas. O mapeamento de linha é tipado à mão por `ProjectFolderRow`/`ProjectFileRow`, então o formato esperado está explícito no código.
- **Causa raiz**: **não há caminho para regenerar os tipos hoje.** Verificado em 2026-08-11: o caminho local falha porque a stack não sobe (TD-0016), e o remoto (`npx supabase gen types typescript --project-id vkriobpmolgopbbpqeky`) responde `Your account does not have the necessary privileges to access this endpoint` — o projeto é gerenciado pelo Lovable Cloud e a conta não tem acesso à API de plataforma do Supabase (mesma limitação registrada no ADR-0016 sobre o dashboard bruto). As migrations em si JÁ foram aplicadas; o problema é só a geração de tipos.
- **Impacto ampliado**: esta é a causa raiz comum de TD-0008, TD-0011 e TD-0015 — todos "cast `as any` até rodar gen types". Nenhum deles fecha enquanto isso não for destravado, o que explica por que ficam abertos há meses.
- **Próximo passo**: destravar o acesso, por uma das vias — (a) obter um `SUPABASE_ACCESS_TOKEN` com privilégio no projeto, se o Lovable permitir emitir; (b) resolver o TD-0016 e gerar contra a stack local; (c) migrar para um Supabase próprio (alternativa já considerada e adiada no ADR-0016). Com qualquer uma delas: `supabase gen types typescript > src/integrations/supabase/types.ts` e trocar os acessores `folders()`/`filesTable()` pelo `supabase.from(...)` tipado, removendo os `eslint-disable`.

### TD-0014 — `project.members` (modelo antigo) ainda é lido como se fosse a equipe do projeto
- **Status**: aberto
- **Prioridade**: alta
- **Arquivos**: `src/components/projects/ProjectDetailDialog.tsx`, `src/components/projects/ProjectMembersTable.tsx`, `src/components/projects/detail/ProjectCostsTab.tsx`, `src/hooks/useProjectLaborBreakdown.ts`, `src/components/projects/detail/ProjectCostBreakdownChart.tsx`, `src/components/projects/detail/ProjectOverviewTab.tsx` (cálculo financeiro), `src/components/timesheets/TimesheetByProject.tsx`, `src/components/timesheets/AdminWeekEditDialog.tsx`, `src/components/timesheets/weekly/WeeklyTimesheetGrid.tsx`
- **Impacto**: o ADR-0006 tornou `project_role_allocations` a fonte única de alocação, mas `project.members` (tabela `project_members`) continua sendo lido como "a equipe do projeto" em várias telas. Como o backfill correu uma vez e só na direção legado→novo, todo projeto montado pela aba Equipe tem `project_members` vazio. Consequência observada em produção no projeto "Cobrança Automática": a Visão Geral mostrava "0 membro(s) alocado(s)" convivendo com R$ 8.876,48 de custo realizado, e o checklist de início travava em "Pelo menos 1 membro com horas alocadas · 0 pessoas" com o projeto já em execução e gente alocada. Três consumidores foram corrigidos nesta sessão (card da Visão Geral removido, contagem do checklist e destinatários da notificação de início de execução); os listados acima seguem no modelo antigo. Os de timesheet são os mais delicados: `project_timesheets` ainda referencia `project_member_id`, então não é troca de fonte, é a Fase 4 do ADR-0006.
- **Causa raiz**: a Fase 3 do ADR-0006 (cutover de leitura) foi executada só parcialmente. Não há guarda impedindo novo código de ler `project.members` como equipe, e o tipo `ProjectWithRelations` continua expondo o campo sem marcação de legado.
- **Próximo passo**: separar os consumidores em dois grupos e tratar diferente — (a) os que querem "quem está alocado" devem migrar para `useProjectAllocations`/`useTeamAllocationRows` agora; (b) os de timesheet dependem da migração de `project_timesheets` (Fase 4) e não devem ser tocados antes dela. Marcar `ProjectWithRelations.members` como deprecated com comentário apontando para o ADR-0006 ajuda a estancar novos usos enquanto a Fase 4 não vem.
- **Atualização 2026-08-11**: o defeito também estava em **RLS**, não só em tela. `can_view_project_document` (20260619150000) resolvia "membro do projeto" por `project_members`, então a equipe alocada não enxergava arquivo nenhum do projeto — e `ProjectDetail.tsx` calculava `isMember` da mesma forma, escondendo a própria aba Arquivos. Ambos corrigidos (migration `20260811160000`, que introduz `is_project_team_member` com fallback legado). Vale varrer o resto das policies atrás de outras que resolvem participação por `project_members`.
- **Atualização 2026-11-23**: mais um consumidor fora da lista: `src/hooks/useProjectLaborBreakdown.ts` (seção Mão de Obra da aba Despesas). Ele monta `memberToEmployee` a partir de `project.members`, e `calculateRealizedLaborCost` (`src/lib/roleAllocationCosts.ts`) descarta a hora lançada quando não acha o `project_member_id`. Evidência no projeto Projeto Fator S | UFLA (Paraíso): a seção mostrava Victor Couto com "60h / 0h" e realizado R$ 0,00, enquanto a aba Equipe mostrava 28h realizadas e o KPI "Custo realizado" da mesma aba somava R$ 3.671,67 de mão de obra (o KPI não depende da pessoa, porque usa o `cost_per_hour` gravado na hora lançada). Ainda falta confirmar no banco qual vínculo falha nesse projeto (linha ausente em `project_members`, outro `project_member_id`, ou a consulta de `project_members` em `projectService.getById` falhando em silêncio, já que o erro é ignorado com `members ?? []`). Correção funcional registrada como **US-0027**. Achado junto: `new Date(work_date)` lê a data em UTC e joga a hora do dia 1º para o mês anterior no fuso de Brasília.

### TD-0013 — Total da aba Equipe soma desalocados ocultos sem sinalizar
- **Status**: aberto
- **Prioridade**: média
- **Arquivos**: `src/components/projects/team/TeamAllocationTable.tsx` (`footerTotals`, botão "Mostrar desalocados")
- **Impacto**: `footerTotals` soma `activeRows` **e** `deallocatedRows`, mas as linhas de desalocado só são renderizadas quando `showDeallocated` está ligado. Com o toggle desligado — que é o default — o rodapé "Total" não bate com a soma das linhas visíveis e nada na tela explica a diferença. Observado num projeto real: linhas visíveis somavam 84h/68h em jun/26 contra 92h/80h no Total (8h planejadas e 12h realizadas vindas de uma pessoa desalocada oculta), e 108h/95h contra 114h/101h em jul/26. Quem lê o Total conclui que a tela está com defeito, ou reporta o número errado para fora. O KPI de Alocação GPO (ADR-0018) herda a mesma base e, portanto, a mesma ambiguidade.
- **Causa raiz**: o toggle de visibilidade foi tratado como filtro de exibição de linhas, sem contrapartida no agregado do rodapé — nem excluindo do total, nem sinalizando a inclusão.
- **Próximo passo**: decidir e aplicar UMA das duas leituras, não as duas: (a) o Total inclui desalocados e passa a sinalizar isso quando eles estão ocultos (ex.: "inclui 1 desalocado" no rodapé, com o mesmo texto no popover do KPI); ou (b) o Total passa a seguir o toggle, e o KPI segue junto. É decisão de produto — a opção (a) preserva o número atual e não altera nenhum histórico de leitura. Descoberto durante o ADR-0018; deixado fora daquele diff por escolha explícita de escopo.

### TD-0011 — cast `as any` em service_line_avg_tickets (tabela/RPCs fora dos tipos gerados)
- **Status**: resolvido por remoção (2026-08-11) — o subsistema de ticket médio foi removido inteiro (frontend e banco) pela migration `20260811120000_drop_service_avg_tickets.sql`. Os arquivos que carregavam os casts deixaram de existir. Ver ADR-0017.
- **Prioridade**: baixa
- **Arquivos**: `src/hooks/useServiceLineAvgTicketsMap.ts`, `src/services/serviceLineAvgTicketService.ts` (removidos)
- **Impacto**: a migration `20260806130000_service_line_avg_tickets.sql` cria a tabela `service_line_avg_tickets` e as functions `get_service_line_avg_tickets()`/`recalculate_service_line_avg_tickets_now()`, mas o `src/integrations/supabase/types.ts` gerado ainda não as conhece (migration não aplicada no ambiente onde os tipos foram gerados pela última vez). Mesma situação de TD-0008/TD-0001/TD-0003 — sem risco funcional (erros de RLS/policy continuam sendo pegos em runtime pelo Postgres, só a tipagem estática do client fica cega).
- **Causa raiz**: migration nova ainda não aplicada no ambiente onde os tipos foram gerados pela última vez.
- **Próximo passo**: depois de aplicar a migration, rodar `supabase gen types typescript --local > src/integrations/supabase/types.ts` e remover os casts `as any`/`supabase.rpc as any` desses dois arquivos.

### TD-0010 — Semana sem nenhum projeto nunca é detectada como "enviada"
- **Status**: aberto
- **Prioridade**: média
- **Arquivos**: `src/components/timesheets/weekly/WeeklyTimesheetGrid.tsx` (`allProjectsLocked`)
- **Impacto**: `allProjectsLocked` retorna sempre `false` quando `projects.length === 0`. Um colaborador que só lança horas em atividades internas (sem nenhum projeto alocado naquela semana) nunca vê "Semana enviada" no rodapé, o botão "Enviar semana" nunca desabilita (pode reenviar indefinidamente), e mesmo depois do fix de 2026-07-29 — que passou a usar `allProjectsLocked` como override para travar QUALQUER linha da semana enviada, inclusive atividades nunca tocadas — as células de atividade continuam editáveis indefinidamente para esse perfil, porque o sinal de "semana travada" nunca liga.
- **Causa raiz**: o único sinal de "semana enviada" hoje é agregado a partir de `project_timesheets`/`project_timesheet_submissions`, por projeto. Não existe uma submissão de semana (ou de atividades internas) independente de projeto.
- **Próximo passo**: modelar um sinal explícito de "semana enviada" que não dependa de existir pelo menos um projeto — ex.: submissão por atividade análoga a `project_timesheet_submissions`, ou uma submissão de semana agregada por colaborador. É decisão de produto, não só de código — candidato a ADR se afetar mais de uma tela.

### TD-0012 — Gate de orçamento do pipeline existe só no frontend
- **Status**: aberto
- **Prioridade**: média
- **Arquivos**: `src/services/leadService.ts` (`updateLeadStage`), `src/components/crm/LeadDetailDialog.tsx` (`canAdvanceFrom`), `src/components/crm/LeadKanbanBoard.tsx` (drag & drop)
- **Impacto**: a exigência de `budget_id` para avançar de Proposta Enviada para Negociação é validada apenas no cliente. `updateLeadStage` grava `crm_stage` sem checar nada, e não há CHECK constraint, trigger nem policy RLS no banco impedindo uma oportunidade chegar a `negotiation` ou `closed` sem orçamento. Qualquer chamada direta ao PostgREST com um token válido do tenant contorna a regra. Também há duplicação: a mesma regra vive em dois lugares no frontend, com mensagens diferentes, e pode divergir.
- **Causa raiz**: a regra nasceu como validação de UX (GP-J3) e nunca foi promovida a invariante de domínio no banco.
- **Próximo passo**: mover o gate para o banco — trigger `BEFORE UPDATE` em `leads` validando a transição, ou uma RPC `advance_lead_stage` que centralize as pré-condições e vire o único caminho de escrita de `crm_stage`. Descoberto durante o ADR-0017; fora do escopo daquele diff.

### TD-0001 — `as any` em Edge Functions de alertas de parcelas
- **Status:** aberto
- **Prioridade:** baixa
- **Arquivo:** `supabase/functions/notify-installment-alerts/index.ts`
- **Impacto:** Deno não tem inferência automática das respostas do Supabase JS SDK; os casts `as any` existem nos campos `installment_number`, `value`, `invoice_date` e `projects` dos registros retornados pela query. Sem risco funcional imediato — mas reduz segurança de tipos e pode mascarar erros de schema no futuro.
- **Próximo passo:** Criar interfaces tipadas para as rows de `project_installments` + `projects` no contexto Deno (ou extrair um tipo compartilhado via `supabase gen types`), removendo os casts.



## Resolvido

### TD-0011 — Leitura de curriculo era cross-tenant (serie PUL-198 / PUL-207)
- **Status**: resolvido em 2026-09-04
- **Como**: policy `Recruiters can read curriculos in their tenant` (20260902150000) passou a exigir `ur.tenant_id::text = (storage.foldername(name))[1]`, comparando em texto de proposito. Aplicada em producao; PUL-207 concluida.
- **Registro original**:
- TD-0011 (PUL-198, ADR-0027; issue: PUL-207): policy `Recruiters can read curriculos`
  (20260817230000) checa `user_roles.role IN ('admin','manager','rh')` **sem
  `tenant_id`** e sem restricao de path no bucket. Admin/gerente/RH de um tenant le
  curriculo de candidato de qualquer outro tenant. Viola boundaries.md ("nao expor
  dados entre tenants"). Todas as policies vizinhas da mesma migration tem o predicado
  com tenant — parece omissao, nao decisao. Correcao independe da matriz de capacidades
  e nao deveria esperar a onda. Divergencia D6 em .harness/capability-matrix.md.

### TD-0013 — is_manager_in_tenant consolidada (serie PUL-198 / PUL-208)
- **Status**: resolvido em 2026-09-04
- **Como**: as duas funcoes de corpo identico foram consolidadas em `is_admin_or_manager` (20260902120000) e as policies dependentes recriadas, sem mudanca de acesso. O inventario resultante alimentou a virada da PUL-201. PUL-208 concluida.
- **Registro original**:
- TD-0013 (PUL-198, ADR-0027; issue: PUL-208): consolidar `is_manager_in_tenant` e
  `is_admin_or_manager` — corpos identicos desde 20260331013008
  (`user_roles.role IN ('admin','manager')`). O nome `is_manager_in_tenant` sugere
  recorte que a funcao nao faz, e a policy de `employees` que a usa foi escrita quando
  o corpo era `employees.is_gerente = true`. Divergencia D2.

- Preencher discovery completo do Harness com time, cliente, compliance e restricoes reais.
- Revisar migrations Supabase antigas para identificar decisoes arquiteturais que merecem ADR.
- Confirmar padrao oficial de lock/aprovacao de timesheets e documentar em pattern dedicado se necessario.

### TD-0015 — mcp-activities usava service_role (serie PUL-198)
- **Status**: resolvido em 2026-09-04
- **Como**: migrado para chave publicavel + login com credenciais da pessoa, no padrao de `apps/mcp-drive/src/supabase.ts`. O MCP passou a operar sob a RLS, entao capacidade e tenant valem para ele como para o navegador.
- **Registro original**:
- TD-0015 — RESOLVIDO em 02/09. `apps/mcp-activities` usava `SUPABASE_SERVICE_KEY`, que
  bypassa RLS e com ela o `tenant_id`: um LLM lia e escrevia o kanban de qualquer tenant, e
  nenhuma capacidade do ADR-0027 o alcancava. Migrado para o padrao de
  `apps/mcp-drive/src/supabase.ts` — chave publicavel mais login com as credenciais da
  propria pessoa, sessao 0600 em arquivo proprio. Junto com isso, `tenant_id` e autoria
  (`created_by`, `changed_by`, `archived_by`) deixaram de ser parametro de tool: vinham do
  modelo, que podia apontar outro tenant ou atribuir a mudanca a outra pessoa, e agora
  derivam da sessao. Regra registrada em .harness/docs/architecture/integrations.md: MCP
  nunca usa service_role.

### TD-0016 — strategy_guardrails.tenant_id sem foreign key (serie PUL-198)
- **Status**: resolvido em 2026-09-04
- **Como**: FK para `tenants` com `ON DELETE CASCADE`, igual as cinco irmas do dominio (20260904180000). Verificado antes: 3 linhas, nenhum orfao, nenhum nulo.
- **Registro original**:
- TD-0016 — RESOLVIDO em 04/09 (migration 20260904180000). `strategy_guardrails.tenant_id`
  era a unica coluna de isolamento de tenant do dominio de estrategia sem foreign key para
  `tenants`; as cinco irmas tinham, com `ON DELETE CASCADE`. Verificado antes de aplicar:
  3 linhas, nenhum orfao, nenhum nulo, e a coluna ja era `NOT NULL` — faltava so a
  integridade referencial, agora com o mesmo `CASCADE` das irmas. Provado no harness:
  antes, `INSERT` com tenant inexistente era aceito; depois, recusado.

### TD-0017 — filhas de orcamento liam por predicado mais fraco que o pai (serie PUL-198)
- **Status**: resolvido em 2026-09-04
- **Como**: as cinco filhas passaram a ler por `orcamento:ler`, o mesmo predicado do pai (20260904190000). Nenhuma mudanca de acesso; o que saiu foi a fragilidade — o harness mostrou que uma policy permissiva acrescentada em `budgets` abria as filhas com o predicado antigo, e nao abre com o novo.
- **Registro original**:
- TD-0017 — RESOLVIDO em 04/09 (migration 20260904190000). As cinco filhas de orcamento
  (`budget_materials`, `budget_roles`, `budget_role_months`, `budget_subscriptions`,
  `budget_suppliers`) liam por `user_belongs_to_tenant` enquanto o pai exige
  `orcamento:ler`; agora leem pelo mesmo predicado do pai. **Nenhuma mudanca de acesso
  hoje** — quem lia continua lendo, quem nao lia continua sem ler — porque a protecao
  efetiva ja vinha da policy do pai via subquery. O que muda e a fragilidade, e o harness
  demonstrou o cenario concreto: com uma policy permissiva acrescentada em `budgets` (RLS
  soma por OR), o predicado ANTIGO abria as filhas para colaborador — 1 cargo, 1 material,
  com `hourly_rate`, `hours` e `value`, suficientes para reconstruir o valor do orcamento
  sem ler a tabela pai. Com o predicado NOVO, as filhas seguem fechadas.

### TD-0017 — Lente "Projetos" do Meu Time mostrava lançamento numa tela de planejamento
- **Status**: resolvido em 2026-08-17 (mesma sessão em que foi aberto)
- **Como**: a lente Projetos foi removida de `/analises/meu-time`. A tela passou a ter uma única visão (Pessoas), inteiramente sobre planejamento (capacidade × planejado). A visão por projeto com célula de lançamento continua sendo a responsabilidade de `/analises/alocacoes`.

### TD-0018 — Acompanhamento de lançamento/aderência ficou sem entrada no menu
- **Status**: resolvido em 2026-08-17 (mesma sessão em que foi aberto)
- **Como**: "Alocações" foi devolvida ao menu Análises. Com a lente Projetos fora do Meu Time, não há mais redundância entre as duas telas: Meu Time é planejamento de capacidade, Alocações é operação/lançamento (filtros `missingLogs`/`outOfPace`, célula de ritmo).
