---
sources:
  - src/integrations/supabase/types.ts
  - supabase/migrations/20260121002930_945e9a92-8375-4b35-b9eb-291f57ae6716.sql
  - supabase/migrations/20260810190000_project_gpo_reports.sql
  - supabase/migrations/20260909120000_tenant_plan_and_signup_attempts.sql
  - supabase/migrations/20260909130000_tenant_plan_enforced_in_rls.sql
  - supabase/migrations/20260910100000_cost_centers.sql
  - supabase/migrations/20260910120000_cost_center_on_catalog_items.sql
  - supabase/migrations/20260915110000_prospect_companies.sql
  - supabase/migrations/20260915120000_prospects.sql
  - supabase/migrations/20260915130000_prospect_activities.sql
  - supabase/migrations/20260917115000_prospect_reuniao_feita.sql
  - supabase/migrations/20260917180000_prospect_activity_attachments.sql
  - supabase/migrations/20260917190000_prospect_lever_closed_list.sql
  - supabase/migrations/20261118120000_base_da_receita_na_prospeccao.sql
  - supabase/migrations/20261118160000_tipo_de_conta.sql
  - supabase/migrations/20261118200000_funcionarios_do_time.sql
  - supabase/migrations/20261119120000_qualificacao_e_bant.sql
  - supabase/migrations/20261123120000_historico_do_faturamento.sql
  - supabase/migrations/20261123160000_anel_e_tier_saem.sql
  - supabase/migrations/20261123200000_decisoes_da_base.sql
  - supabase/migrations/20261124160000_retrato_da_base.sql
  - supabase/migrations/20260923120000_prospect_instagram.sql
  - supabase/migrations/20260924120000_prospect_tasks.sql
  - supabase/migrations/20260928120000_prospect_stage_changes.sql
  - supabase/migrations/20260928160000_prospect_meeting_dates.sql
  - supabase/migrations/20260928200000_prospect_ganho_perda.sql
  - supabase/migrations/20260929120000_prospeccao_absorve_oportunidades.sql
  - supabase/migrations/20260929140000_prospect_company_receita.sql
  - supabase/migrations/20260929150000_prospect_company_site_scan.sql
  - supabase/migrations/20260929160000_fomento_publico.sql
  - supabase/migrations/20261001120000_conta_azul_conexao.sql
  - supabase/migrations/20261001130000_conta_azul_sincronizacao.sql
  - supabase/migrations/20261021135000_meu_kanban_lembretes_e_configuracao.sql
  - supabase/migrations/20261021137000_meu_kanban_vinculo_com_projeto.sql
  - supabase/migrations/20261001140000_conta_azul_conciliacao_receber.sql
  - supabase/migrations/20261001190000_prospect_contacts.sql
  - supabase/migrations/20261001200000_prospect_company_faturamento.sql
  - supabase/migrations/20261002120000_prospect_une_cards_duplicados.sql
  - supabase/migrations/20261021120000_project_emails.sql
  - supabase/migrations/20261021130000_product_news_reads.sql
  - supabase/migrations/20261021140000_internal_products.sql
  - supabase/migrations/20261021170000_notes.sql
  - supabase/migrations/20261021200000_meeting_transcriptions.sql
  - supabase/migrations/20261022120000_project_online_meetings_horario.sql
  - supabase/migrations/20261022140000_reunioes_resumo_e_previa.sql
  - supabase/migrations/20261009120000_oportunidade_por_empresa.sql
  - supabase/migrations/20261009130000_prospect_files.sql
  - supabase/migrations/20261009140000_prospect_title.sql
  - supabase/migrations/20261013120000_lei_do_bem_automatica.sql
  - supabase/migrations/20261013130000_receita_preserva_regime.sql
  - supabase/migrations/20261124120000_metas_do_portfolio.sql
  - supabase/migrations/20261124180000_aprovacao_do_planejamento.sql
  - supabase/migrations/20261124190000_linha_de_base_do_resultado_chave.sql
  - supabase/migrations/20261202190000_employee_versions_colunas_que_faltavam.sql
  - supabase/migrations/20261202191000_employee_versions_backfill_das_versoes_que_faltaram.sql
  - supabase/migrations/20261202192000_baseline_marcos_agendados_do_funcionario.sql
  - supabase/migrations/20261202192500_baseline_timesheet_apagar_o_proprio_lancamento.sql
  - supabase/migrations/20261202193000_baseline_comentarios_do_ponto.sql
  - supabase/migrations/20261202194000_baseline_cron_ativa_marcos_agendados.sql
  - supabase/migrations/20261202194500_baseline_linha_do_tempo_sem_sobreposicao.sql
  - supabase/migrations/20261202194800_baseline_remove_contrato_do_projeto.sql
  - src/types/receita.ts
  - src/types/prospect.ts
  - src/types/prospectMetrics.ts
  - src/types/portfolio.ts
# 02/12/2026: employee_versions recebe as 18 colunas de 20260721190000 (dados pessoais) e
#  20260721200000 (valor_contrato_pj, dividendos, total_annual_cost_estimated, breakdown_json) por
#  20261202190000 (US-0074): as duas constavam em schema_migrations pelo baseline do ADR-0026 sem
#  nunca terem rodado. Sem relação nova; employee_versions não é desenhada aqui. Ensaiada em
#  transação desfeita e aplicada em produção. 20261202191000 recompõe as versões que faltaram
#  (Origami Lab e 8020; Pulse Demo fora, decisão do Victor) e recalcula o custo/hora dos
#  projetos; só dado, nenhuma coluna ou relação nova.
# 02/12/2026: US-0077, drift do baseline do ADR-0026 (baseline-drift-2026-12.md). employee_versions
#  ganha o índice único employee_versions_one_open_per_employee (uma versão aberta por pessoa) e
#  cancel_scheduled_employee_version(uuid, date); activate_scheduled_employee_versions volta ao corpo
#  de 20260721220000; project_timesheets ganha a policy de DELETE da própria pessoa (20260729120000);
#  11 comentários de catálogo do ponto. Aprovadas pelo Victor: 20261202194000 (cron de marcos
#  agendados), 20261202194500 (apaga 1 versão sobreposta e cria o EXCLUDE
#  employee_versions_no_overlap) e 20261202194800 (projects perde contract_url, de 20260811190000).
#  Sem relação nova; projects não desenha contract_url aqui.
# 25/11/2026: services ganha regra_de_fit (20261125116000, US-0047): a regra de fit que o servico usa
# na Prospeccao; catalogo fora do diagrama.
# 25/11/2026: prospect_companies ganha filiais e cnpj_busca (20261125124000, US-0050), mantidos pelo
# gatilho trg_prospect_companies_filiais; juntar_empresas e cnpjs_do_cliente são funções (sem relação
# nova). Conferido contra ProspectCompanyDB (src/types/prospect.ts) e ensaiado num Postgres local.
# 25/11/2026: US-0045 e US-0049 (ADR-0056) não mudam colunas nem relações: o cliente passa a nascer da
# empresa no Ganho (gatilho trg_prospects_ganho_torna_cliente, 20261125121000), copia dela a identificação
# (trg_prospect_companies_sincroniza_cliente) e a carteira é lida por carteira_de_clientes (20261125122000);
# o diagrama só ganha o texto da relação clients -> prospect_companies. Ensaiado num Postgres local.
# 25/11/2026: projects ganha service_revenue_model_id (20261125113000, US-0046): o modelo de receita do
# projeto, do serviço em service_line (gatilho trg_projects_modelo_do_servico); ensaiado local.
# 25/11/2026: services ganha desativado e is_active passa a ser derivado (20261125110000, US-0046):
# servico so fica ativo com modelo de receita. Catalogo fora do diagrama; conferido e ensaiado local.
# 25/11/2026: service_revenue_models ganha formas (text[]) e services ganha chance_padrao_percent
# (20261125100000, US-0046) — composicao de formas de receita por servico. O catalogo (service_lines,
# services, service_revenue_models) nao e desenhado neste diagrama; nada a redesenhar. Conferido
# contra src/integrations/supabase/types.ts e ensaiado (gatilho, indice, rollback) num Postgres local.
# 24/11/2026: project_key_results ganha baseline_value, measurement e target_date (20261124190000,
# US-0039) — o resultado-chave nasce com linha de base, como medir e prazo; colunas nulas.
# 24/11/2026: project_planning_approvals (20261124180000, US-0039) — pedido de aprovação do
# planejamento abaixo do orçado; um aberto por projeto (indice parcial em status='requested');
# conferido contra PlanningApproval (src/types/projectPlanning.ts) e ensaiado com RLS e gatilho
# num Postgres local.
# 23/11/2026: portfolio_goals (20261124120000, US-0036) — metas do portfolio por tenant e ano,
# PK (tenant_id, year); conferido contra PortfolioGoals (src/types/portfolio.ts) e ensaiado com RLS
# num Postgres local. Os tipos novos de src/types/portfolio.ts (colunas do quadro, KPIs, alcance)
# sao de tela e nao entram no diagrama; portfolio_stage segue nas linhas 1-15.
# Conferido contra a fonte em 17/09/2026: ProspectStage = 9 valores (6 do funil +
# 3 desfechos), batendo com o CHECK de 20260917115000; prospect_activities.attachments
# confere com 20260917180000. Constantes de transicao de UI em src/types/prospect.ts
# (PROSPECT_NEXT_STAGE, PROSPECT_STAGES_BY_RESPONSE) nao afetam este diagrama.
# 23/09/2026: instagram_url em prospect_companies e prospects (20260923120000),
# fora da deduplicacao; conferido contra ProspectCompanyDB/ProspectDB.
# 24/09/2026: prospect_tasks (20260924120000), conferido contra ProspectTaskDB.
# 28/09/2026: prospect_stage_changes (20260928120000), conferido contra
# ProspectStageChangeDB e executado com backfill + trigger num Postgres local.
# 28/09/2026: 20260928160000 — reuniões anteriores ao histórico reconstruídas a partir
# da atividade da reunião; set_prospect_stage data a etapa pelo dia do fato.
# 28/09/2026: 20260928200000 — etapa ganho (won_on, won_value), Perda com a lista nova de
# motivos, regras em prospects_outcome_rules; nenhum desfecho automático (cadência esgotada
# fica em em_cadencia, sem próxima data).
# 29/09/2026 (tarde): 20260929120000 dropa leads/lead_*; Cluster 1 removido, Cluster 1b
# ganha budgets.prospect_id, projects.prospect_id, estimated_value/notes/competitor_name;
# conferido contra ProspectDB e ensaiado sobre o dump de produção (ida/volta/ida).
# 29/09/2026: 20260929140000 — retrato da Receita em prospect_companies e o quadro de sócios
# 29/09/2026: 20260929150000 (site_scan) e 20260929160000 (fomento_publico + fomento),
#  conferidos contra ProspectCompanyDB e ensaiados (ida/volta) sobre o dump atual.
# 30/09/2026: 20260930120000 remove prospects.competitor_name (e esvazia a cópia em
#  legado_oportunidades.leads, que fica com a coluna para o rollback de 20260929120000);
#  conferido contra ProspectDB.
# (reconferido após renumerar 130000→140000 e trocar só o comentário do cabeçalho;
#  tabelas, colunas e relações iguais ao diagrama)
# (prospect_company_partners), gravados pela RPC save_prospect_company_receita; conferido
# contra ProspectCompanyDB/ProspectCompanyPartnerDB e ensaiado com retrato real.
# Correção do deploy (mesmo dia): a migration desliga trg_*_keeps_admin só no trecho de
# capacidades — trigger, não coluna nem relação; o diagrama não muda.
# 29/09/2026: src/types/prospectMetrics.ts ganhou só contratos de tela (CutSafraRow no
# lugar de CutFlowRow, SafraCounts, StageRate, Reading, MetricsDrill); ProspectStageChangeDB
# inalterado, sem migration — diagrama conferido, nada muda.
# 01/10/2026: 20261001120000 — conta_azul_connections / _tokens / _oauth_states (ADR-0044),
#  conferidas contra o bloco novo do types.ts e ensaiadas (ida/volta/ida) num Postgres local.
# 01/10/2026: 20261001130000 — espelho, cache de pessoas e centros do Conta Azul, ensaiados
#  com RLS por perfil num Postgres local.
# 01/10/2026: 20261001190000 — prospect_contacts (a pessoa, ADR-0045) e prospects.contact_id
#  NOT NULL; prospects.contact_* vira cópia mantida por trigger. Conferido contra
#  ProspectContactDB/ProspectDB e ensaiado (ida/volta/ida, RLS, união por e-mail/LinkedIn)
#  num Postgres local (PGlite).
# 01/10/2026: 20261001200000 — prospect_companies.faturamento_anual e faturamento_anual_base
#  (estimado|apurado, obrigatória junto), conferidos contra ProspectCompanyDB e ensaiados.
# 18/11/2026: 20261118120000 — base "calculado" no faturamento e alavanca base_receita em
#  prospects.lever (US-0008), conferidos contra ProspectCompanyDB e PROSPECT_LEVERS.
# 18/11/2026: 20261118160000 — prospect_companies.tipo_conta (ancora|ponte|satelite, nula =
#  sem tipo) e a alavanca base_receita sai de prospects.lever (US-0008 revista), conferidos
#  contra ProspectCompanyDB, TIPOS_DE_CONTA e PROSPECT_LEVERS.
# 18/11/2026: 20261118200000 — prospect_companies.funcionarios_informados (inteiro >= 0, nulo =
#  vale a RAIS; US-0020), conferido contra ProspectCompanyDB.
# 19/11/2026: 20261119120000 — etapa `qualificacao` em prospects_stage_valid; nova tabela
#  prospect_bant_evidencias (FK prospects e tenants; RLS como prospect_activities), conferida
#  contra EvidenciaBantDB (src/types/bant.ts).
# 30/11/2026: 20261130100000 e 20261202230000 (de-para, roda no merge) — US-0058: budgets ganha service_id (FK services),
#  revenue_model_id (FK service_revenue_models), versao, enviado_em, respondido_em e respondido_por
#  (FK employees) (chance_percent entra na 100000 e sai na 110000: a chance não fica no orçamento); índice de um aceito por Oportunidade; nova tabela comercial_settings
#  (PK tenant_id, FK tenants: validade padrão do orçamento). Conferida contra src/types/estadoDoOrcamento.ts.
# 30/11/2026: 20261130120000 — US-0059: budgets ganha parcelas (1 a 120, escopo fixo).
# 30/11/2026: 20261130130000 — US-0061: budget_roles ganha tarifa (por hora, negociada; nula = a da
#  Tabela de preços), piso_horas_mes e teto_horas_mes (piso ≤ teto); budgets ganha ao_bater_o_teto
#  (bloquear, lancar_sem_faturar, lancar_cobrando). Sem FK nova. Conferida contra src/types/budget.ts.
# 30/11/2026: 20261130140000 — US-0062: budgets ganha empresa_atendida_id (FK prospect_companies, ON
#  DELETE SET NULL; gatilho exige o mesmo tenant), valor_do_pleito, percentual_do_parceiro e
#  percentual_da_origami (0 a 100). Conferida contra src/types/budget.ts.
# 30/11/2026: 20261130150000 — US-0063: budget_materials ganha categoria (material, viagem, outros);
#  nova tabela budget_comissoes (FK budgets ON DELETE CASCADE, FK prospect_companies e employees;
#  um beneficiário por linha, parceiro ou pessoa; percentual ou valor; RLS orcamento:ler/editar pelo
#  orçamento; gatilho exige o mesmo tenant). Conferida contra src/types/custosDoOrcamento.ts.
# 30/11/2026: 20261130160000 — US-0064: nova tabela project_aditivos (FK tenants, projects ON DELETE
#  CASCADE, budgets ON DELETE SET NULL, employees para comercial, GP, quem registrou e quem decidiu);
#  RLS de leitura por financeiro:ler, escrita só pelas funções registrar_aditivo/decidir_aditivo.
#  Conferida contra src/types/aditivo.ts.
# 27/11/2026: 20261127170000 e 20261127180000 — US-0057: prospect_insights_pedidos ganha tema e
#  orientacao (o que buscar ao gerar de novo); prospect_company_insights ganha tema (um bloco por
#  tema; 'todos' para as versões de antes). Um pedido aberto por empresa e tema.
# 27/11/2026: 20261127160000 — US-0057: novas tabelas prospect_insights_runners (PK user_id, FK
#  auth.users e tenants: sinal de vida do runner), prospect_insights_pedidos (FK tenants,
#  prospect_companies e auth.users: a fila), prospect_company_insights (FK tenants, prospect_companies,
#  pedidos e auth.users: uma versão por geração, temas em jsonb só com itens com fonte) e
#  prospect_porte_propostas (FK tenants, prospect_companies, insights e employees: faixa proposta,
#  aceita ou recusada pela pessoa). Conferidas contra src/types/insights.ts.
# 02/12/2026: 20261202212000 — US-0079: activity_types.atividade_padrao (chave da padrão do Pulse:
#  administrativo, comercial, marketing, atestado_medico, ferias; nula = da empresa), índice único
#  (tenant_id, atividade_padrao); gatilho trg_activity_types_guarda_padrao (padrão não se renomeia,
#  não se exclui e só o Pulse cria ou marca; da empresa não usa nome de padrão; PU001);
#  garantir_atividades_padrao no seed da conta nova e no backfill (marca por nome normalizado, cria
#  as que faltam; nenhuma hora tocada).
# 02/12/2026: 20261202180000 — US-0068: nova tabela alteracoes_de_configuracao (FK tenants e
#  employees; RLS só SELECT com configuracao:editar; escrita só pelos gatilhos AFTER
#  trg_alteracao_de_configuracao nas tabelas de configuração); RPCs definer painel_da_conta e
#  painel_da_conta_do_super_admin (leem auth.users.last_sign_in_at e notifications por type).
# 02/12/2026: 20261202130000 — US-0067: tenants.configuracao_inicial_vista_em (contas existentes
#  marcadas); RPC marcar_configuracao_inicial_vista; seed_tenant_activity_types volta a gravar o centro
#  de custo (obrigatório desde 20260921120000; sem ele a conta nova não era criada).
# 02/12/2026: 20261202120000 — US-0070: payroll_profiles ganha effective_from (linhas atuais em
#  1900-01-01) e created_by (FK employees); UNIQUE(tenant_id) vira UNIQUE(tenant_id, effective_from);
#  payroll_profile_at(tenant, data); escolher_regime_tributario grava versão de hoje; RPC
#  aplicar_encargos_nas_versoes parte a versão do funcionário na vigência e refaz o custo por hora
#  só do mês da vigência em diante (recalcular_custo_por_hora_desde).
# 02/12/2026: 20261202110000 — US-0071: timesheet_reminder_settings ganha fora_do_esperado_enabled,
#  tolerancia_abaixo_horas e tolerancia_acima_horas (padrão 0); semana_pendente passa a ser "nada
#  enviado"; alertar_gestores_da_conta inclui quem enviou fora do esperado; RPC
#  horas_esperadas_na_minha_semana.
# 02/12/2026: 20261202100000 — US-0073: novas tabelas alertas_da_conta (PK tenant_id+aviso, FK
#  tenants; ligado, horário no fuso da empresa, responsável e perfis uuid[] de tenant_roles; RLS
#  configuracao:editar) e alertas_rodados (PK tenant_id+aviso+dia, FK tenants; RLS sem policy, só
#  funções definer). NF, pagamento e ponto saem das Edge Functions para funções SQL; cron
#  enviar-alertas-da-conta (15 min) no lugar de notify-installment-alerts-daily,
#  notify-time-tracking-reminders-daily e prospeccao-avisar-retomadas-daily; gatilho BEFORE INSERT
#  em notifications só para type prospeccao_gatilho.
# 01/12/2026: 20261201170000 — US-0066 parte 3b: company_holidays.feriado_nacional (chave do nacional,
#  um registro por ano, índice único por conta, chave e ano; trigger trava apagar e renomear); os fixos
#  nacionais viram registros por ano (2024 em diante); timesheet_reminder_settings.manager_alert_day e
#  horários no fuso da empresa; nova tabela lembretes_de_timesheet_enviados (FK tenants e employees;
#  RLS sem policy, só funções definer); crons enviar-lembretes-de-timesheet e
#  garantir-feriados-nacionais-mensal.
# 01/12/2026: 20261201160000 — US-0072: nova tabela das_do_mes (FK tenants e auth.users; uma por
#  apuração; RLS financeiro:ler/financeiro:editar), bucket privado das-guias, RPC
#  definir_aliquota_dos_orcamentos e tenants.regime_tributario com padrão 'simples'.
# 01/12/2026: 20261201150000 — US-0066 parte 3: tenants.regime_tributario (simples|presumido|
#  real, nulo = Encargos pendente) e a RPC escolher_regime_tributario.
# 27/11/2026: 20261127120000 — US-0051: nova tabela prospect_marcas_da_empresa (FK tenants e
#  employees; chave pela raiz do CNPJ, sem FK para a base, que mora na VPS, como as decisões da Base):
#  marca Parceiro e o ano de "Cliente antes do Pulse". carteira_de_clientes passa a trazer as empresas
#  marcadas (colunas parceiro e antes_do_pulse). Conferida contra DadosDaRelacao
#  (supabase/functions/_shared/relacaoTipos.ts) e MarcaDaEmpresa (src/types/marcasDaEmpresa.ts).
# 27/11/2026: 20261127100000 — US-0056: prospect_companies ganha faturamento_min/max/confianca/fonte e
#  funcionarios_min/max/base/confianca/fonte (faixa, origem, confiança e fonte do que o time informa;
#  o ponto médio fica em faturamento_anual e funcionarios_informados). A faixa do LinkedIn
#  (funcionarios_faixa) foi migrada para as colunas novas. Sem FK nem relação nova; conferido contra
#  ProspectCompanyDB (src/types/prospect.ts).
# 26/11/2026: 20261126110000 — US-0054: prospect_companies.funcionarios_faixa (faixa do LinkedIn, com
#  check das nove faixas; não convive com funcionarios_informados, check exato_ou_faixa). Sem FK nem
#  relação nova. Conferida contra ProspectCompanyDB (src/types/prospect.ts) e FAIXAS_DO_LINKEDIN.
# 26/11/2026: 20261126100000 — US-0053: nova tabela prospect_company_estudo (FK tenants,
#  prospect_companies e employees; links, notas e arquivos do estudo da conta, o arquivo mora no
#  OneDrive), nova tabela onedrive_do_comercial (FK tenants e employees; uma por tenant) e
#  prospect_companies.onedrive_drive_id/onedrive_item_id. Conferidas contra ItemDoEstudoDaConta e
#  PastaDoComercial (src/types/paginaDaEmpresa.ts) e ProspectCompanyDB.
# 24/11/2026: 20261124160000 — prospect_companies ganha o retrato da Base (base_*, US-0014,
#  ADR-0055) e a função atualizar_retrato_da_base (só service_role); conferido contra ProspectCompanyDB.
# 23/11/2026: 20261123200000 — nova tabela prospect_decisoes_da_base (FK tenants, prospects e
#  employees; chave pela raiz do CNPJ, sem FK para a base, que mora na VPS; US-0010), conferida
#  contra DecisaoDaRelacao (supabase/functions/_shared/relacaoTipos.ts).
# 23/11/2026: 20261123160000 — prospect_companies perde ring e tier (US-0017); os valores ficam em
#  legado_prospeccao.empresas_anel_tier, fora da API. Conferido contra ProspectCompanyDB.
# 23/11/2026: 20261123120000 — nova tabela prospect_company_faturamentos (FK prospect_companies,
#  tenants e employees; só SELECT por prospeccao:ler, escrita só pelo gatilho em
#  prospect_companies; US-0018), conferida contra RegistroDoFaturamento (src/types/filtrosReceita.ts).
# 18/11/2026: src/types/prospect.ts só trocou um comentário ("mover para abordar", US-0019);
#  a relação com a Origami é calculada, sem tabela nem coluna nova — diagrama conferido, nada muda.
# 01/10/2026: src/types/prospect.ts ganhou só regra de tela (previousStagesOf/isBackwardMove,
#  voltar o card de etapa); sem migration — diagrama conferido, nada muda.
# 02/10/2026: 20261002120000 — une cards duplicados por erro e cria trigger + índice único
#  parcial (um card em andamento por contact_id); sem tabela nova em public, só o arquivo
#  legado_contatos.uniao_*. Ensaiado (ida/volta) num Postgres local.
# 09/10/2026: 20261009120000 — o card vira a oportunidade da EMPRESA: prospect_opportunity_contacts
#  (N contatos por oportunidade, com papel), prospects.contact_id/contact_name opcionais (contato
#  principal mantido por trigger), prospect_activities.contact_id e prospect_company_partners.
#  contact_id; sai o "um card em andamento por pessoa". Cards em andamento e perdidos unidos por
#  empresa (Ganho separado). Conferido contra ProspectDB/ProspectOpportunityContact/
#  ProspectActivityDB/ProspectCompanyPartnerDB e ensaiado em PGlite (ida/volta/ida, 105 checagens).
# 09/10/2026: 20261009130000 — prospect_files (arquivo anexado direto na oportunidade, sem
#  atividade), conferido contra ProspectFileDB e ensaiado em PGlite (guarda de pasta/tenant,
#  CHECKs, cascade, ida/volta/ida).
# 09/10/2026: 20261009140000 — prospects.title (nome da oportunidade, opcional; NULL = nome da
#  empresa), conferido contra ProspectDB e ensaiado em PGlite (CHECK, ida/volta/ida).
# 13/10/2026: 20261013120000 — fomento_publico_arquivos (lotes da Lei do Bem e situação da
#  carga) e fomento_publico_varreduras (última leitura do índice), sem tenant, escritas só pelo
#  service role (lei-do-bem-sync). Conferido contra a migration; não ensaiado em banco.
# 13/10/2026: 20261013130000 — só a RPC save_prospect_company_receita: retrato sem regime
#  mantém regime_tributario e receita->'regimes'. Sem coluna nem relação nova.
# 13/10/2026: src/types/receita.ts ganhou só a reexportação de RespostaCnpja (resposta da
#  consulta reserva); sem tabela — diagrama não muda por ele.
verified: 2026-10-13
---

# ERD — Entidades e Relações

> Derivado de `src/integrations/supabase/types.ts` (115 tabelas) + migrations
> mais recentes (total real ~118 tabelas). Aqui estão só as **entidades núcleo**
> (~32), agrupadas em clusters para legibilidade. FKs extraídas dos blocos
> `Relationships` do types.ts; linhas citadas são do types.ts salvo indicação.

## Multi-tenant

Isolamento por **coluna `tenant_id` + RLS** (não schema-per-tenant).
`public.tenants` e a função `user_belongs_to_tenant(_user_id, _tenant_id)`
nascem em `supabase/migrations/20260121002930_*.sql:5-10, 82-92` — o vínculo é
resolvido via `employees.auth_id = auth.uid()`. 69 tabelas têm `tenant_id`
direto; as demais são filhas que herdam o tenant pelo pai (ex.: `budget_roles`
via `budget_id`, `project_installments` via `project_id`). Nos diagramas,
`tenants` aparece só nas raízes para não virar estrela ilegível.

**Plano do tenant** (migration `20260909120000`, PUL-224): `tenants.plan` (`trial` | `active`),
`trial_ends_at`, `plan_changed_at`, `plan_changed_by`. Tenant novo nasce `trial` com 14 dias
(trigger `tenants_default_trial`); tenants anteriores à migration foram marcados `active`. As
colunas de plano só mudam por service role ou sessão direta no banco (trigger
`tenants_guard_plan_columns`); a policy de UPDATE por `configuracao:editar` vale para o resto.
O app lê `plan`/`trial_ends_at` em `AuthContext` e resolve dias restantes em `src/lib/tenantPlan.ts`.
Desde `20260909130000` (PUL-228, ADR-0028) `user_belongs_to_tenant` e `has_capability` exigem
`tenant_is_active()`: teste vencido nega toda leitura e escrita sob RLS; a leitura do próprio
`tenants` usa `user_is_member_of_tenant` (pertencimento puro) para o app mostrar o fim do teste.

## Cluster 1 — Comercial (removido em 29/09/2026)

O Pipeline de Oportunidades (`leads`, `lead_services`, `lead_interactions`,
`lead_follow_ups`, `lead_activity_log`) foi absorvido pela Prospecção e dropado pela
`20260929120000` (ADR-0040). A cópia fiel do dia fica no schema
`legado_oportunidades`, fora da API, com o de-para `lead_id → prospect_id`.

## Cluster 1b — Prospecção (quadro comercial de ponta a ponta)

Nasceu separada do Pipeline (15/09/2026) e virou o único quadro comercial: Ganho e
Perda em 28/09/2026 e, em 29/09/2026, a absorção das Oportunidades (ADR-0040). Desde
01/10/2026 a pessoa é cadastro próprio (`prospect_contacts`, ADR-0045). Desde 09/10/2026
(menu "Oportunidades") o card é a oportunidade da EMPRESA: carrega valor estimado e vendido,
o orçamento e o projeto apontam para ele, e as pessoas entram por
`prospect_opportunity_contacts`, cada uma com papel.

```mermaid
erDiagram
    tenants ||--o{ prospect_companies : ""
    tenants ||--o{ prospects : ""
    clients |o--o{ prospect_companies : "client_id (o cliente nasce da empresa no Ganho, ADR-0056)"
    prospect_companies ||--o{ prospects : "company_id (conta do negócio)"
    tenants ||--o{ prospect_contacts : ""
    prospect_companies ||--o{ prospect_contacts : "company_id (empresa atual — não propaga)"
    prospects ||--o{ prospect_opportunity_contacts : "contatos da oportunidade (cascade)"
    prospect_contacts ||--o{ prospect_opportunity_contacts : "contact_id (sem cascade: quem está em oportunidade não sai)"
    prospect_contacts |o--o{ prospects : "contact_id = contato PRINCIPAL, mantido por trigger (NULL = sem contato)"
    prospect_contacts |o--o{ prospect_activities : "contact_id = com quem foi (opcional)"
    prospect_companies ||--o{ prospect_company_partners : "QSA da Receita (ADR-0041)"
    prospect_company_partners |o--o| prospect_contacts : "contact_id (Virar contato, desde 09/10/2026)"
    prospect_company_partners |o--o| prospects : "prospect_id (Virar contato até 09/10/2026 — histórico)"
    fomento_publico }o..o{ prospect_companies : "por CNPJ (sem FK: referência pública)"
    fomento_publico_arquivos ||..o{ fomento_publico : "lote da Lei do Bem → linhas (sem FK: por fonte e ano)"
    prospects ||--o{ prospect_activities : ""
    prospects ||--o{ prospect_tasks : ""
    prospects ||--o{ prospect_files : "anexados direto na ficha (cascade)"
    prospects ||--o{ prospect_stage_changes : "trigger em INSERT e UPDATE OF stage"
    employees ||--o{ prospect_tasks : "owner_id (herdado do contato)"
    employees ||--o{ prospects : "owner_id"
    prospects |o--o| budgets : "budgets.prospect_id (um por oportunidade)"
    prospects ||--o{ prospect_bant_evidencias : "BANT: evidências por letra (US-0022)"
    prospect_companies ||--o{ prospect_company_faturamentos : "histórico do faturamento, pelo gatilho (US-0018)"
    employees |o--o{ prospect_company_faturamentos : "informado_por"
    prospects |o--o{ prospect_decisoes_da_base : "Não agora vindo da Perda (US-0010)"
    prospect_companies ||--o{ prospect_company_estudo : "estudo da conta: links, notas e arquivos (US-0053)"
    employees |o--o{ prospect_company_estudo : "created_by"
    tenants ||--o| onedrive_do_comercial : "pasta do Comercial no OneDrive (US-0053)"
    employees |o--o{ prospect_decisoes_da_base : "decidida_por, desfeita_por"
    tenants ||--o{ prospect_marcas_da_empresa : "Parceiro e Cliente antes do Pulse, pela raiz do CNPJ (US-0051)"
    employees |o--o{ prospect_marcas_da_empresa : "atualizada_por"
    tenants ||--o{ prospect_insights_runners : "sinal de vida do runner de insights (US-0057)"
    prospect_companies ||--o{ prospect_insights_pedidos : "fila de insights de IA (US-0057)"
    prospect_companies ||--o{ prospect_company_insights : "versões dos insights de IA (US-0057)"
    prospect_insights_pedidos |o--o{ prospect_company_insights : "pedido_id"
    prospect_company_insights ||--o{ prospect_porte_propostas : "proposta de porte, aceita ou recusada (US-0057)"
    employees |o--o{ prospect_porte_propostas : "decidida_por"
    services |o--o{ budgets : "service_id: serviço do orçamento (US-0058)"
    service_revenue_models |o--o{ budgets : "revenue_model_id (US-0058)"
    prospect_companies |o--o{ budgets : "empresa_atendida_id: atendida na indicação (US-0062)"
    tenants ||--o| comercial_settings : "validade padrão do orçamento (US-0058)"
    prospects |o--o{ projects : "projects.prospect_id (projeto do Ganho)"

    prospect_companies {
        text name ""
        text cnpj "único por tenant (índice parcial)"
        text_array filiais "CNPJs das filiais, mesma raiz; nenhum CNPJ de outra empresa (US-0050)"
        text cnpj_busca "matriz + filiais, para a busca (gatilho)"
        text linkedin_url "único por tenant (índice parcial)"
        text instagram_url "livre — fora da deduplicação"
        text tipo_conta "ancora | ponte | satelite — NULL = sem tipo (US-0008)"
        int base_funcionarios "retrato da Base: RAIS (US-0014, ADR-0055)"
        numeric base_divida_ajuizada "retrato da Base"
        int base_distancia_km "retrato da Base"
        numeric base_faturamento_estimado "retrato da Base, com base_faturamento_base"
        timestamptz base_retrato_em "quando o retrato foi tirado; NULL = nunca"
        int funcionarios_informados "confirmados pelo time — NULL = vale a RAIS (US-0020)"
        text funcionarios_faixa "faixa do LinkedIn (US-0054); vazia desde a US-0056, que usa funcionarios_min/max"
        int funcionarios_min "faixa informada pelo time, com funcionarios_max, base, confianca e fonte (US-0056)"
        numeric faturamento_min "faixa informada pelo time, com faturamento_max, confianca e fonte (US-0056)"
        numeric faturamento_anual "informado pelo time — NULL = não informado"
        text faturamento_anual_base "estimado | apurado | calculado — obrigatória junto com o valor"
        text regime_tributario "ano mais recente — filtro da Lei do Bem; retrato sem regime não apaga"
        text porte "MICRO EMPRESA | EMPRESA DE PEQUENO PORTE | DEMAIS"
        text situacao_cadastral "alerta quando não ATIVA"
        jsonb receita "CNAEs, endereço, histórico de regime, Simples/MEI"
        jsonb site_scan "redes, contatos e pistas de sistema do site (ADR-0042)"
        jsonb fomento "Lei do Bem, FINEP/BNDES, governo (ADR-0042)"
    }
    fomento_publico {
        text fonte "finep | lei_do_bem — referência de dados abertos, sem tenant"
        text cnpj "14 dígitos; cruzado com prospect_companies.cnpj"
        int ano ""
        numeric valor ""
    }
    fomento_publico_arquivos {
        text url PK "PDF do lote no índice do MCTI"
        text fonte "lei_do_bem"
        int ano "ano-base (2024 em diante)"
        text situacao "pendente | importado | sem_cnpj | falhou"
        int tentativas "falhou com 5 deixa de segurar a lista"
        int empresas "CNPJs carregados do lote"
    }
    fomento_publico_varreduras {
        text fonte PK "lei_do_bem"
        timestamptz verificada_em "trava: índice lido no máximo a cada 6 h"
    }
    prospect_company_partners {
        text nome "chave da atualização: único por empresa (sem caixa)"
        text qualificacao "Diretor, Sócio-Administrador..."
        text tipo "pessoa | empresa | estrangeiro"
        text cnpj "só de sócio-empresa (CHECK) — de pessoa, nenhum documento"
        text linkedin_url "colado pela pessoa, nunca raspado"
        bool ativo "false = saiu do quadro na última consulta"
    }
    prospect_contacts {
        text name "nome não é único — homônimo é legítimo"
        text email "único por tenant, sem caixa nem espaço (índice parcial)"
        text linkedin_url "único por tenant, sem caixa nem espaço (índice parcial)"
        text instagram_url "livre — fora da deduplicação"
        text role ""
        text phone ""
    }
    prospect_opportunity_contacts {
        uuid prospect_id "PK com contact_id"
        uuid contact_id ""
        uuid tenant_id "herdado da oportunidade (trigger guard)"
        text role "decisor|influenciador|usuario|bloqueador|campeao — NULL = sem papel"
    }
    prospects {
        text title "nome da oportunidade — NULL = nome da empresa (até 200)"
        uuid contact_id "contato principal (opcional); contact_* e redes são cópia dele, por trigger"
        text stage "6 de trabalho + ganho + descartado (Perda); sem_resposta só em linhas antigas"
        text lever "Alavanca / origem da lista"
        text instagram_url "perfil pessoal do contato"
        date first_touch_at "imutável (trigger)"
        int activity_count "mantido pelo trigger"
        date next_activity_on "prazo: sinal de atraso no card + Próximo passo"
        text discard_reason "motivo da perda — lista fechada de 10 no CHECK"
        date won_on "dia do fechamento — obrigatório em ganho"
        numeric won_value "valor vendido — NULL = Sem valor"
        numeric estimated_value "estimativa antes do orçamento (ADR-0017)"
        text notes "observações; recebeu título/serviços da oportunidade"
    }
    prospect_activities {
        int sequence_no "preenchido pelo trigger; único por prospect"
        uuid contact_id "com quem foi — opcional, mesmo tenant (trigger)"
        text channel "phone|whatsapp|email|in_person|video_call|linkedin|other"
        bool got_response "base de toda métrica"
        jsonb attachments "[{path,name,size,type,bucket?}] — bucket lead-attachments nos migrados"
    }
    prospect_stage_changes {
        text from_stage "NULL = cadastro ou origem desconhecida"
        text to_stage ""
        text discard_reason "só em descartado: o motivo da época"
        date occurred_on "dia em America/Sao_Paulo"
        text source "registrado | reconstruido | anterior"
    }
    prospect_files {
        text path "{tenant_id}/{prospect_id}/... no bucket prospect-attachments (trigger confere)"
        text type "pdf | png | jpeg | webp (CHECK)"
        bigint size "até 10 MB (CHECK)"
    }
    prospect_tasks {
        text description "o que precisa ser feito"
        date due_date "prazo: vencida = pendente com due_date < hoje"
        uuid owner_id "herdado de prospects.owner_id na criação (trigger)"
        timestamptz done_at "NULL = pendente"
    }
```

Fontes: migrations `20260915110000`, `20260915120000`, `20260915130000`, `20260917115000`,
`20260917180000`, `20260917190000`, `20260923120000`, `20260924120000`, `20260928120000`,
`20261001190000`, `20261001200000`, `20261009120000`, `20261009130000` e `20261009140000`.

`prospect_files` (09/10/2026) guarda o arquivo anexado direto na oportunidade, sem registrar
atividade — não conta toque nem mexe na cadência. A aba Arquivos da ficha lê esta tabela junto
com `prospect_activities.attachments`. Mesmo bucket e mesmas capacidades dos anexos de
atividade; sem UPDATE pela API (arquivo se exclui e se anexa de novo).

`prospect_opportunity_contacts` (09/10/2026) liga a oportunidade às pessoas. Três triggers
mantêm o contato principal (`prospects.contact_id`): o primeiro vínculo vira principal
(`prospect_opportunity_contacts_set_principal`); o principal que sai é substituído pelo
decisor, depois pelo mais antigo, ou fica NULL (`..._replace_principal`); e card gravado com
`contact_id` pelo caminho antigo (MCP, seed) ganha o vínculo sozinho
(`prospects_link_opportunity_contact`). Trocar a pessoa de um vínculo é recusado: só o papel
muda. A migração uniu, por empresa, os cards em andamento e perdidos (Ganho separado; empresa
com 2+ orçamentos não unida) e marcou cada atividade com a pessoa do card de origem; o estado
anterior fica em `legado_contatos.oportunidade_*`, fora da API.

`prospect_contacts` (01/10/2026, ADR-0045) é a pessoa; o card (`prospects`) guarda o negócio.
Os campos de contato do card são cópia da pessoa, mantida por três triggers SECURITY INVOKER:
`prospects_link_contact` (card novo sem `contact_id` acha a pessoa pelo e-mail ou LinkedIn, ou
a cria; com `contact_id`, copia os dados dela), `prospect_contacts_propagate` (pessoa editada
desce para todos os cards) e `prospects_push_contact` (edição direta no card sobe para a
pessoa). A migração uniu cards com o mesmo e-mail ou LinkedIn numa pessoa só; o valor anterior
de cada card fica em `legado_contatos.prospects_antes_dos_contatos`, fora da API.

`prospect_stage_changes` (28/09/2026) é o histórico de etapa, gravado só pelo trigger
`prospect_stage_changes_record` (SECURITY DEFINER, tenant da própria linha) — sem policy de
escrita, imutável pela API. É a única fonte da DATA de Reunião agendada, Reunião feita e
Qualificada. O backfill reconstruiu só o que tinha data real (`reconstruido`); cada contato
existente ganhou um marco `anterior` com a etapa em que estava, e as métricas tratam as
etapas até ela como alcançadas em data desconhecida (`src/lib/prospecting/milestones.ts`).

A `20260928160000` reconstruiu as reuniões desses contatos a partir da atividade que a tela
grava ao marcar Reunião feita (última com resposta em Presencial/Videoconferência; o
agendamento é a atividade anterior) e tirou o marco `anterior` deles. Desde então, mover com
`set_prospect_stage(p_prospect_id, p_stage, p_occurred_on)` (SECURITY INVOKER) data a etapa
pelo dia informado — é o que o diálogo de Reunião feita usa; o arraste comum data no dia.

Desde a `20260928200000` a Prospecção é o quadro comercial de ponta a ponta e termina em
**Ganho** (`ganho`, com `won_on` e `won_value`) ou **Perda** (`descartado`, motivo obrigatório).
As regras ficam no trigger `prospects_outcome_rules` (BEFORE UPDATE OF stage): Ganho só de
`reuniao_feita`/`qualificado`; entrar num desfecho carimba a data e fecha o card; sair limpa o
desfecho e reabre com atividade para hoje. `mark_prospect_won(p_prospect_id, p_won_on, p_value)`
(SECURITY INVOKER) registra o ganho e data o histórico pelo fechamento. **Nenhum desfecho é
automático**: a cadência esgotada (`prospect_activities_advance`) mantém o contato em
`em_cadencia`, sem próxima data, até a pessoa decidir. A etapa `sem_resposta` não recebe mais ninguém,
e `convertido` saiu do CHECK em 29/09/2026 (existe só no histórico de etapa). O único aviso de prazo da tela é o de
tarefa vencida (`prospect_tasks`); `next_activity_on` segue existindo como sugestão da
cadência, sem alerta.

`prospect_tasks` (24/09/2026) é a lista **para frente** do contato; `prospect_activities`
é o registro para trás. As duas são separadas de propósito: tarefa não conta toque, não
mexe em `activity_count`/`next_activity_on` nem move etapa — nenhum trigger de cadência
a lê. RLS decide pelo contato pai (`prospeccao:ler` / `:editar`), como nas atividades.

`prospects.stage` **tem CHECK** no banco, e a
cadência (`ARRAY[3,4,5]`) vive só na função `prospect_activities_advance` — sem
cópia em TypeScript, para não repetir TD-0022.

Etapa nova custa duas escritas no mesmo lugar: o CHECK **e** o índice parcial
`prospects_today_idx`, que lista as etapas do funil uma a uma. Esquecer o índice não
quebra nada — só tira a cobertura da consulta, em silêncio (foi o que a `20260917115000`
teve de recriar ao acrescentar `reuniao_feita`).

**`prospects_today_idx` não serve mais consulta nenhuma**: a aba "Atividades de hoje", que
filtrava `next_activity_on <= hoje AND owner_id = eu`, foi removida em 17/09/2026. O índice
segue no banco, custando escrita sem pagar leitura — derrubá-lo é uma migration pendente.
Hoje `next_activity_on` é lido só em memória: sinal de atraso no card do Kanban
(`isOverdue`) e caixa "Próximo passo" do card do contato.

Anexos vivem no bucket privado `prospect-attachments` (path `{tenant_id}/{prospect_id}/…`,
10 MB, PDF/PNG/JPG/WebP), com `prospect_activities.attachments` guardando só os metadados.
As policies de `storage.objects` decidem por **capacidade** (`prospeccao:ler` / `:editar`),
e não por `user_belongs_to_tenant` como o bucket `lead-attachments` — lá o arquivo fica mais
aberto que a linha que o referencia, divergência conhecida e ainda não corrigida.

## Cluster 2 — Orçamento → Projeto → Financeiro

```mermaid
erDiagram
    tenants ||--o{ budgets : ""
    tenants ||--o{ projects : ""
    tenants ||--o{ suppliers : ""
    clients ||--o{ budgets : ""
    clients ||--o{ projects : ""
    prospects |o--o{ projects : "prospect_id"
    prospects |o--o| budgets : "prospect_id"
    budgets ||--o{ budget_roles : ""
    budget_roles ||--o{ budget_role_months : ""
    budgets ||--o{ budget_comissoes : "comissões pagas (US-0063)"
    projects ||--o{ project_aditivos : "aditivos do orçamento (US-0064)"
    budgets ||--o{ budget_versions : "snapshot jsonb"
    budgets ||--o{ budget_suppliers : ""
    projects ||--o{ project_installments : ""
    projects ||--o{ project_costs : ""
    suppliers |o--o{ project_costs : "supplier_id"
    employees ||--o{ projects : "manager_id"
    tenants ||--o{ portfolio_goals : "metas por ano"
    projects ||--o{ project_planning_approvals : "aprovacao do planejamento"

    budgets {
        enum status "budget_status: draft..active"
        numeric final_total "cobrança por hora: receita do piso"
        numeric net_margin_percent ""
        bool is_template ""
        int parcelas "US-0059"
        text ao_bater_o_teto "US-0061"
        uuid empresa_atendida_id "US-0062, FK prospect_companies"
        numeric valor_do_pleito "US-0062"
    }
    budget_roles {
        numeric hourly_rate "custo, da Tabela de preços"
        numeric tarifa "US-0061, cobrada do cliente"
        numeric piso_horas_mes "US-0061"
        numeric teto_horas_mes "US-0061"
    }
    projects {
        enum status "project_status: planning..cancelled"
        text portfolio_stage "front src/types/portfolio.ts:1-15"
        numeric total_value ""
        bool is_continuous ""
        uuid service_revenue_model_id "FK service_revenue_models, opcional (US-0046)"
    }
    project_installments {
        enum status "installment_status: pending..overdue"
        numeric value ""
        date due_date ""
    }
    project_costs {
        numeric planned_amount ""
        numeric actual_amount ""
        text original_currency ""
    }
    portfolio_goals {
        int year "PK com tenant_id"
        numeric revenue_target ""
        numeric gross_margin_target_percent "0 a 100"
    }
    project_planning_approvals {
        text status "requested approved returned cancelled"
        numeric planned_result "no momento do pedido"
        numeric budgeted_result ""
        text return_reason "obrigatorio ao devolver"
    }
```

Fontes: `budgets` L578, `budget_roles` L402, `budget_versions` L530,
`projects` L4582, `project_installments` L3559, `project_costs` L3357
(tabela unificada de custos — ADR-0003/0004), `portfolio_goals` (metas do portfólio,
US-0036; leitura `portfolio:ler`, escrita `configuracao:editar`), `project_planning_approvals`
(aprovação do planejamento abaixo do orçado, US-0039; leitura `financeiro:ler`, pedir e cancelar
`projeto:editar` + `can_manage_project`, aprovar e devolver
`planejamento:aprovar-abaixo-do-orcado`).

Obs.: `projects.budget_id` existe como coluna, mas **não há FK declarada** nos
Relationships do types.ts (L4582).

## Cluster 3 — Alocação e Timesheet de Projeto

```mermaid
erDiagram
    tenants ||--o{ employees : ""
    projects ||--o{ project_members : ""
    employees ||--o{ project_members : ""
    project_members ||--o{ project_member_months : ""
    projects ||--o{ project_role_allocations : "ADR-0006"
    employees ||--o{ project_role_allocations : ""
    budget_roles |o--o{ project_role_allocations : ""
    projects ||--o{ project_team_rows : ""
    project_team_rows ||--o{ project_team_row_months : ""
    projects ||--o{ project_timesheets : ""
    project_members ||--o{ project_timesheets : ""
    projects ||--o{ project_timesheet_submissions : ""

    employees {
        text status "ativo..desligado (CHECK)"
        text system_role "admin|manager|user (CHECK)"
        bool aloca_em_projetos "ADR-0010"
        numeric salario_mensal ""
        date data_admissao ""
    }
    project_role_allocations {
        int year_month ""
        numeric planned_hours ""
        numeric cost_per_hour ""
    }
    project_timesheets {
        date work_date ""
        numeric hours ""
        bool is_locked ""
    }
```

Fontes: `employees` L1156 (+ `auth_id→auth.users` em
`supabase/migrations/20260121002930_*.sql:16`), `project_members` L3739,
`project_role_allocations` L4042, `project_team_rows` L4398,
`project_timesheets` L4515, `project_timesheet_submissions` L4471.

## Cluster 4 — Execução (Sprints, Kanban, GPO)

```mermaid
erDiagram
    projects ||--o{ project_milestones : ""
    projects ||--o{ project_activity_sprints : ""
    projects ||--o{ project_activity_cards : ""
    project_activity_sprints |o--o{ project_activity_cards : "target_sprint_id"
    project_activity_releases |o--o{ project_activity_cards : "release_id"
    projects ||--o{ project_ritos : ""
    project_ritos ||--o{ project_rito_occurrences : ""
    projects ||--o{ project_emails : ""
    employees ||--o{ project_emails : "saved_by"
    projects ||--o{ meeting_transcriptions : ""
    employees ||--o{ meeting_transcriptions : "requested_by"
    meeting_transcriptions ||--o| meeting_transcription_sources : "URL de download (só service role)"
    projects ||--o{ project_online_meetings : "reunião do Teams vinculada"
    projects ||--o{ project_gpo_reports : ""
    project_gpo_reports ||--o{ project_gpo_actions : "source_report_id"
    project_gpo_reports ||--o{ project_gpo_action_reviews : ""
    project_gpo_actions ||--o{ project_gpo_action_reviews : ""

    project_activity_sprints {
        int number ""
        text status "planned|active|completed"
    }
    project_gpo_reports {
        date gpo_date "UNIQUE(project_id, gpo_date)"
        date window_start "generated: gpo_date - 14"
        enum status "draft|delivered"
        jsonb metrics_snapshot ""
    }
    project_gpo_action_reviews {
        enum outcome "completed|not_completed"
    }
    project_emails {
        text internet_message_id "UNIQUE(project_id, internet_message_id)"
        text body "cópia imutável (trigger project_emails_guard)"
        text summary "único campo editável"
        jsonb attachments "índice dos anexos no OneDrive"
    }
    meeting_transcriptions {
        enum source "teams|gravacao"
        text source_transcript_id "UNIQUE(project_id, source_transcript_id)"
        text recording_item_id "UNIQUE(tenant_id, recording_item_id)"
        text summary "resumo trazido pela equipe"
        text_array participants "derivado das falas (trigger)"
        enum status "pendente|processando|concluida|falhou"
        text transcript_text "escrito só pelo worker"
        jsonb segments "falas com tempo e voz"
        jsonb speakers "nome de cada voz, dado na tela"
    }
    meeting_transcription_sources {
        text download_url "segredo de validade curta"
        timestamptz expires_at ""
    }
    project_online_meetings {
        text online_meeting_id "UNIQUE(project_id, online_meeting_id)"
        text organizer_entra_id "oid de id token validado"
        timestamptz starts_at "horário, para a situação na tela"
        boolean is_series ""
        text last_error "diagnóstico da sincronização"
    }
```

Fontes: `project_milestones` L3797, `project_activity_sprints` L2971,
`project_activity_cards` L2667, `project_ritos` L3940; GPO em
`supabase/migrations/20260810190000_project_gpo_reports.sql:15-70`
(ciclo de vida no ADR-0017 e em `flows/` quando gerado); `project_emails` em
`supabase/migrations/20261021120000_project_emails.sql` (e-mail salvo no projeto como
cópia, ADR-0047); `meeting_transcriptions` e `meeting_transcription_sources` em
`supabase/migrations/20261021200000_meeting_transcriptions.sql` (transcrição de reunião,
ADR-0039).

## Cluster 5 — Estratégia, RH e Admin

```mermaid
erDiagram
    tenants ||--o{ strategy_cycles : ""
    strategy_cycles ||--o{ strategy_objectives : ""
    strategy_objectives ||--o{ strategy_key_results : ""
    strategy_objectives ||--o{ strategy_initiatives : ""
    strategy_key_results ||--o{ strategy_checkins : ""
    strategy_cycles ||--o{ strategy_guardrails : ""
    tenants ||--o{ user_roles : ""
    tenants ||--o{ notifications : ""
    employees ||--o{ vacation_requests : ""
    vacation_requests ||--o{ vacation_request_approvals : "ADR-0003 férias"
    projects |o--o{ vacation_request_approvals : "project_id"
    employees ||--o{ employee_terminations : ""
    job_openings ||--o{ job_applications : "vaga_id"
    job_applications |o--o{ employees : "candidate_id"

    user_roles {
        enum role "app_role: admin|user|manager|rh"
        uuid user_id "UNIQUE(user_id, tenant_id, role)"
    }
    strategy_key_results {
        numeric current_value ""
        numeric target_value ""
        text confidence ""
    }
    vacation_requests {
        text status "pendente|aprovado|rejeitado"
        int days_requested ""
        bool auto_approved ""
    }
```

Fontes: `strategy_*` L5172-L5470, `user_roles` L6452, `notifications` L2191,
`vacation_requests` L6539, `vacation_request_approvals` L6484,
`employee_terminations` L955, `job_openings` L1516, `job_applications` L1437.

**Produtos internos** (20261021140000, ADR-0049): `projects.client_id` aceita nulo só em
projeto não faturável (CHECK `projects_billable_needs_client`); `projects.is_internal_product`
marca o produto, sempre não faturável (CHECK `projects_internal_product_not_billable`).
`timesheet_cost_center_corrections` guarda o centro anterior de cada hora reclassificada.

**Notas** (20261021170000, ADR-0051): `notes` (autor e tenant fixos, texto simples,
`shared_with_company`, `is_pinned`), `note_shares` (PK `note_id, employee_id`, tenant herdado
da nota) e `note_attachments` (arquivo no bucket `note-attachments`, em `{tenant}/{nota}/`).
Leitura por `readable_note_ids()`, escrita por `is_note_author()`.

**Alterações de configuração** (`alteracoes_de_configuracao`, 20261202180000, US-0068): uma
linha por mudança feita por usuário nas tabelas de configuração (autor por `auth.uid()` e
`employees`, área, resumo em pt-BR sem valor, `permissao` em perfis, exceções e super-admin).
Escrita só pelos gatilhos AFTER `trg_alteracao_de_configuracao`; erro no registro vira WARNING e
não quebra a escrita original. Leitura com `configuracao:editar`.

**Novidades do produto** (`product_news_reads`, 20261021130000, ADR-0048): uma linha por
conta (`auth.users`) e versão de edição. Sem `tenant_id` de propósito: a leitura é da
pessoa, e a tabela não guarda dado da empresa.

## Enums nativos (types.ts L6915-6993)

| Enum | Valores |
|---|---|
| `app_role` | admin, user, manager, rh |
| `budget_status` | draft, sent, approved, rejected, expired, proposal, negotiation, active |
| `project_status` | planning, active, paused, completed, cancelled |
| `installment_status` | pending, invoiced, sent, received, overdue |
| `time_entry_type` | entrada, inicio_intervalo, fim_intervalo, saida |
| `project_rito_type` | daily, planning, review, retro, outro |
| `termination_status` | pending, in_progress, completed, cancelled, awaiting_documents |
| `project_gpo_report_status`* | draft, delivered |
| `project_gpo_action_outcome`* | completed, not_completed |

\* só em migration (`20260810190000_project_gpo_reports.sql:6,11`) — ainda fora
do types.ts.

## Módulos fora do recorte (existem, não desenhados)

Timesheet por atividade (`activity_timesheets`, `activity_types`…), ponto
eletrônico (`time_entries`, `time_daily_summary`, `time_bank_ledger`,
`time_punch_face_profiles`…), reembolsos (`reimbursement_*` — ver ADR-0007),
kanban pessoal (`personal_kanban_*`: coluna com etapa `todo`/`doing`/`done` e cor por token, card
com hora, lembrete, arquivamento e vínculo opcional com `project_activity_cards`
(`project_activity_card_id`, sincronizado por trigger), `personal_kanban_settings` uma linha por funcionário — ADR-0050),
inscrições Web Push (`push_subscriptions`, por funcionário e navegador), benefícios/ferramentas, folha
(`payroll_*`), análise de mercado (`market_analyses`), tentativas de autocadastro (`signup_attempts`: só
hashes de IP e e-mail, sem policy, lida e escrita apenas pela service role em
`register-tenant`), centros de custo (`cost_centers`, PUL-217: cadastro-base do tenant,
`tenant_id` → `tenants`, nome único por tenant, leitura por membro e escrita por
`configuracao:editar`, sem DELETE). Desde PUL-221 (ADR-0031) o **item aponta para o centro**:
`services.cost_center_id` e `activity_types.cost_center_id` (FK `RESTRICT`, anuláveis por
expand-contract — a obrigatoriedade está no cadastro), e a hora guarda o centro **do momento
do lançamento** em `activity_timesheets.cost_center_id`, preenchido pelo trigger
`activity_timesheets_set_cost_center` a partir do item quando quem insere não informa. Trocar
o centro de um item não reescreve as horas já lançadas. Desde a US-0079, `activity_types.atividade_padrao`
marca as 5 atividades padrão do Pulse (nome fixo, sem exclusão, guardadas por `trg_activity_types_guarda_padrao`). Pessoa × centro chega em PUL-218. Gerar diagrama dedicado sob demanda.

Integração Conta Azul (ADR-0044, `20261001120000`): `conta_azul_connections` (uma por tenant —
`tenant_id` UNIQUE → `tenants`; `ca_company_id` UNIQUE no Pulse inteiro; lida sob RLS por
`integracoes:gerir` ou `conciliacao:*`, escrita só por service role), `conta_azul_tokens`
(1:1 com a conexão, `ON DELETE CASCADE`, token cifrado, **sem policy**) e
`conta_azul_oauth_states` (`tenant_id` → `tenants`, uso único, **sem policy**). A RPC
`conta_azul_claim_refresh` (só `service_role`) serializa a renovação do token. Parte 2
(`20261001130000`): `conta_azul_installments` (espelho de parcelas, UNIQUE
`(connection_id, ca_installment_id)`, RLS por `kind`: receita com `conciliacao:receber`, despesa
com `conciliacao:pagar`), `conta_azul_people` (cache de CNPJ, sem policy) e
`conta_azul_cost_centers` (`cost_center_id` → `cost_centers`, `ON DELETE SET NULL`, UPDATE só
dessa coluna por `integracoes:gerir`). Parte 3 (`20261001140000`): `conta_azul_matches`
(`installment_id` UNIQUE → `project_installments`, `conta_azul_installment_id` UNIQUE →
`conta_azul_installments`, ambos `ON DELETE CASCADE`; guarda `previous_status`/
`previous_payment_date` para desfazer a baixa) e `conta_azul_match_rejections` (PK do par).

## Divergências código × doc

1. **`src/integrations/supabase/types.ts` está desatualizado** em relação às
   migrations: não contém `project_gpo_reports`/`project_gpo_actions`/
   `project_gpo_action_reviews` (`20260810190000_*.sql`) nem
   `service_avg_tickets` (`20260806140000_*.sql`), e ainda lista a legada
   `service_line_avg_tickets` (L4928). Em 09/09 as colunas de plano de `tenants` foram
   acrescentadas ao types.ts à mão (PUL-224); `signup_attempts` ficou fora de propósito, o
   app não a lê. **Ação sugerida:** regenerar os types (`supabase gen types`).
2. **Glossário × código:** o glossário ainda define "Lead" e "CRM" como termos
   correntes, enquanto boundaries.md exige Oportunidade/Pipeline na UI. No
   banco, `leads`/`crm_stage` deixaram de existir em 29/09/2026 (ADR-0040); o
   glossário foi atualizado junto.
3. **Reembolsos:** ADR-0007 remove o módulo, mas as tabelas `reimbursement_*`
   seguem no schema (types.ts L4786). Confirmar se é legado a limpar ou
   mantido por histórico.
4. `projects.budget_id` sem FK declarada (types.ts L4582) — integridade só por
   convenção.
