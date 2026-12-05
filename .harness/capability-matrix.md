# Matriz de Perfis x Capacidades

- Status: **proposta — aguarda revisao do negocio**
- Data: 2026-09-02
- Epico: PUL-198
- Decisao de arquitetura: `.harness/adr/0027-capacidade-derivada-de-papel.md`

## Como ler

Esta e a resposta canonica para "quem ve custo?", "quem ve salario?", "quem edita
catalogo?". Nao consulte codigo nem migration para responder isso: consulte esta
tabela. Se a tabela e o codigo divergirem, um dos dois esta errado e a divergencia
esta na secao "Divergencias matriz x policies vigentes".

### Duas leituras, que nao podem se misturar

Esta matriz descreve **o estado atual** — o que as policies fazem hoje, divergencias
inclusive. Nessa leitura ela e o **seed** do modelo de capacidades (ADR-0027): vai para o
banco exatamente como esta, mesmo onde esta errado, para que a migracao possa ser provada
equivalente ao comportamento vigente (PUL-209).

O **estado desejado** — o que o negocio decidir nas pendencias P1 a P6 — nao entra no
seed. Vira **toggle aplicado depois** da virada, um a um, com autor e data.

Misturar as duas leituras torna impossivel diagnosticar uma falha de acesso: nao se sabe
se o mecanismo quebrou ou se a regra mudou. Excecao unica: **D6**, violacao de boundary,
corrigida em trilha propria (PUL-207).

### Perfis (colunas)

Perfis de sistema vem do enum `app_role` (`user_roles.role`):

| Coluna | `app_role` | Quem e |
|---|---|---|
| **Admin** | `admin` | Responsavel pela operacao e pelos numeros da empresa |
| **Gerente** | `manager` | Conduz projetos e time; ve o portfolio inteiro |
| **DP** | `rh` | Recrutamento, ponto e pessoas (o perfil se chamava RH) |
| **Colab.** | `user` | Colaborador sem perfil de gestao |

**PM nao e coluna.** PM e relacao com o registro (`projects.manager_id`), nao perfil
de sistema. Onde o PM muda a resposta, o escopo aparece na celula como `PM`. Ver
decisao pendente **P2**.

### Escopos (celulas)

| Simbolo | Significado |
|---|---|
| `sim` | Sim, no tenant inteiro |
| `—` | Nao |
| `proprio` | Apenas o proprio registro / os proprios dados |
| `PM` | Apenas projetos onde e `projects.manager_id` |
| `alocado` | Apenas projetos onde esta alocado |
| `!` | Divergencia entre esta matriz e a policy vigente — ver secao de divergencias |

---

## 1. Financeiro de projeto

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `financeiro:ler` — custo, comissao, parcela, fornecedor; Financeiro › Impostos (`/financeiro/impostos`, `das_do_mes` e bucket privado `das-guias`, US-0072). Na tela do projeto (US-0087): as abas Custos e Financeiro, o olho de ocultar valores e os cartões de valor (indicadores e "Informações Financeiras" da Visão Geral; contrato, parcelas, aba Custos e resultado planejado no planejamento) aparecem se, e só se, a pessoa tem a capacidade; sem ela, o formulário do projeto esconde a aba Financeiro e a edição não grava valor, condições nem parcelas. Quem só tem `financeiro:ler` abre a tela completa, só leitura. No Portfólio (US-0089): indicadores, olho, valores, sino e as **metas do portfólio** da empresa (`portfolio_goals`), mesmo sem `portfolio:ler` (decisão de 03/12/2026); desde a US-0093 também o contrato e as tarifas herdados do orçamento no Ganho (`project_contrato`, `project_tarifas_da_hora`: só leitura pela API, sem policy de escrita; gravados só por `criar_projeto_do_ganho`) | sim | sim | — | — | `is_admin_or_manager` (ADR-0022); tela: `podeVerValoresDoProjeto` (`src/lib/acessoAoProjeto.ts`) e `acessoAoPortfolio` (`src/lib/acessoAoPortfolio.ts`); `portfolio_goals` SELECT por `has_capability(financeiro:ler)` no tenant (20261203150000). Ensaio US-0089 g1 e f1 (leem as metas; f1 sem `portfolio:ler`), c1 e p1 (sem `financeiro:ler`: 0) |
| `financeiro:editar` — custo (`project_costs`, `project_cost_months`), parcela, comissão, fornecedor (`project_suppliers`, meses e realizados), material, assinatura, valor do contrato (`project_financials` INSERT/UPDATE; o DELETE é `lancamento:desfazer`) e horas/custo planejados da equipe (`project_member_months`) | sim | PM | — | — | `has_capability('financeiro:editar') AND can_manage_project` dentro do EXISTS de `projects p` (US-0085, 20261203100000). Até ali a policy conferia só a capacidade: qualquer Gerente gravava no projeto de outro GP pela API |
| `impostos:editar` — lança o DAS do mês, envia a guia e muda a alíquota dos orçamentos pela RPC definer `definir_aliquota_dos_orcamentos` (nova versão do Financeiro só com o imposto). Nasceu em 20261202217000 porque o DAS com `financeiro:editar` deixava o Gerente mudar o imposto da conta inteira; vai também para o perfil Administrativo (US-0082) | sim | — | — | — | RLS de escrita de `das_do_mes` e do bucket `das-guias` + `has_capability` na RPC |
| `margem:ler` | sim | sim | — | — | derivado de `financeiro:ler` |
| `margem:ler-detalhe-mao-de-obra` | sim | PM `!` | — | — | UI: `canSeeLaborBreakdown`; RLS permite a qualquer gerente — **D8** |
| `horas-projeto:ler` — as horas por pessoa do projeto (planejado × lançado) | sim | sim | — | **próprio** | Equipe inteira: `can_read_project_hours` = `financeiro:ler` ou `can_manage_project` (GP / `projeto:gerir-qualquer`); o membro alocado lê só as próprias, pelo ramo `my_employee_ids()` de `get_member_planned_hours`, `get_member_actual_hours`, `get_project_actual_hours` e `project_hours_by_person`, e por `minhas_horas_nos_projetos` (US-0086, 20261203120000; antes o Colab. lia as horas de cada colega do projeto) |
| `custo-hora:ler` — `role_rates`, `financial_settings` | sim | sim `!` | — | — | `is_admin_or_manager` — desvio do PUL-165, ver **P6** |
| `custo-hora:ler` — tela `/analises/custo-hora` | sim | — | — | — | rota `requireAdmin` |
| *(condições comerciais do projeto)* `financeiro:ler` — taxa de sucesso (`success_fee_percent`), número de parcelas (`installments_count`) e forma de pagamento (`payment_method`) do projeto, na tela (Visão Geral, formulário, gerar parcelas) e pela API (US-0087, decisão de 02/12/2026) | sim | sim | — | **—** | Lidas pela view `projects_condicoes_comerciais` (20261203130000; dono da migration, `has_capability(auth.uid(), p.tenant_id, 'financeiro:ler')` por tenant, o predicado de `project_financials`). A contração é a `20261204110500` (escrita como 20261203131000 e renumerada; ensaio `supabase/tests/contracao-us-0086-0087.sql`, 112 de 112 em produção, 04/12/2026): até ela ser aplicada, `projects` ainda entrega as três a todo `authenticated`. A escrita não muda (`projeto:editar` + `can_manage_project`) |

## 2. Folha e remuneracao

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `folha:ler` — tela `/analises/folha-pagamento` | sim | — | — | — | rota `requireAdmin` |
| `remuneracao-pessoa:ler` — `salario_mensal`, `pro_labore`, `dividendos` | sim | **sim** `!` | — | proprio | policy de linha em `employees` — **D1**, ver **P3** |
| `remuneracao-pessoa:editar` | sim | sim `!` | — | — | `has_role('admin') OR is_manager_in_tenant` — **D1** |
| `parametro-folha:ler` — `payroll_profiles` | sim | sim `!` | — | — | `is_admin_or_manager` — ver **P6** |

## Plataforma (operacao do produto, nao do cliente)

Dominio novo, e o unico que nao pertence ao produto que o cliente usa: e a Origami operando
o Pulse. Uma capacidade, uma tela, e a UNICA leitura entre tenants que existe (ADR-0033).

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `plataforma:ler-uso` — tela `/uso` | sim, **so no tenant dono** | — | — | — | `platform_tenant_usage()` exige `tenants.is_platform_owner` + a capacidade nesse tenant |

Tres coisas que a tornam diferente de todas as outras:

- **Nao entra em `default_role_capabilities`.** Cliente novo nunca nasce com ela, e conceder
  a mao no tenant de um cliente NAO da acesso: a funcao confere tambem que o tenant de quem
  chama e o dono da plataforma.
- **`is_sensitive = true`** no vocabulario. Atravessa tenant, o que nenhuma outra faz.
- **O dado e pobre de proposito**: contagem, data e o contato comercial de quem se cadastrou.
  Nunca nome de projeto, nome de cliente final, valor, margem, custo ou salario, e nunca a
  lista de funcionarios do cliente.

**Super-admin (US-0066) nao alcanca as capacidades que nunca vao a cliente.** O super-admin da
conta tem todas as capacidades em `has_capability`, menos `plataforma:ler-uso` e
`prospeccao:gerar-insights`: nessas ele segue a resolucao comum (excecao, depois perfil), como
qualquer pessoa. Sem isso, quem cria conta de cliente enxergava "Uso dos clientes" e "Gerar com IA",
e o banco recusava as duas. A lista e explicita em `has_capability` (20261202215000); capacidade
nova que nunca va a cliente entra nela na mesma migration que a cria.

## 3. Pessoas

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `pessoa:ler-identidade` — nome, cargo, foto | sim | sim | sim | sim | `get_employee_directory()` (ADR-0020) |
| `pessoa:ler-ficha-completa` — CPF, nascimento, banco/PIX | sim | sim `!` | — `!` | proprio | policy de linha — **D1**, **D4** |
| `pessoa:editar` | sim | sim | — `!` | proprio (campos seguros) | **D4** |
| `pessoa:editar-papel` — `system_role`, `user_roles` | sim | — | — | — | trigger `prevent_employee_self_escalation` |
| `pessoa:editar-papel` — trocar o perfil de outra pessoa (`user_tenant_roles`) na aba **Pessoas** de `/configuracoes/perfis` (US-0075, 02/12/2026). **Ver** a aba segue a rota (`configuracao:editar`); sem `pessoa:editar-papel` a tabela aparece com os seletores desativados, e a RLS ainda devolve só o próprio vínculo. Ninguém troca o próprio perfil, o do super-admin não muda e a conta não fica sem quem gere perfis — provado em `supabase/tests/us-0075-perfis.sql` | sim | — | — | — | policy "Admins can assign roles to others" (`has_capability(..., 'pessoa:editar-papel') AND user_id <> auth.uid()`), trigger `trg_guarda_perfil_do_super_admin`, constraint trigger `trg_user_tenant_roles_keeps_admin` |
| `pessoa:editar-elegibilidade-alocacao` | sim | — | — | — | trigger `enforce_aloca_em_projetos_admin_only` (ADR-0010) |
| `pessoa:administrar` — admitir, excluir, beneficio/ferramenta da pessoa, versao, desligar | sim | — | — | — | `has_role('admin')` em `employees` I/D, `employee_benefits`, `employee_tools`, `employee_versions`, `employee_terminations`, `payroll_adjustments`, `termination_documents` — capacidade criada no grupo 5b (TD-0019) |
| `desligamento:executar` — `/rh/desligamentos` | sim | sim | — `!` | — | rota `requireManager` — **D4** |

## 4. Comercial (Empresas e oportunidades)

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `orcamento:ler` — inclui as comissões pagas do orçamento (`budget_comissoes`, US-0063, 20261130150000), dado financeiro lido só por essa capacidade; gravadas com `orcamento:editar` | sim | sim | — | — | `is_admin_or_manager` (ADR-0023); `has_capability` na RLS de `budget_comissoes` |
| `orcamento:editar` — criar e editar o orçamento (só o Rascunho, US-0058), enviar ao cliente, prorrogar a validade e criar a versão nova (funções definer `enviar_orcamento`, `prorrogar_orcamento` e `nova_versao_do_orcamento`, 20261130100000) | sim | sim | — | — | `is_admin_or_manager` (ADR-0023); `has_capability` nas funções |
| `orcamento:registrar-resposta` — registrar a resposta do cliente ao orçamento enviado, Aceito ou Recusado (US-0058, função definer `registrar_resposta_do_orcamento`, 20261130100000); o Ganho registra o aceite pela mesma função. Nasce com quem tem `prospeccao:editar` (comercial) ou `configuracao:editar` (Admin); ajusta-se em Perfis. A validade padrão do orçamento (`comercial_settings`) é lida com `orcamento:ler`, `prospeccao:ler` ou `configuracao:editar` e gravada com `configuracao:editar` | sim | — | — | — | `has_capability` (função e RLS) |
| `catalogo:ler` — servicos, linhas de servico | sim | sim | sim | sim | SELECT tenant-wide **de proposito** (ADR-0023) |
| `catalogo:editar` — linhas, servicos, chance padrao e modelos de receita (`service_revenue_models`, desde 20261125100000; antes os modelos eram `configuracao:editar`) | sim | sim → **—** na Origami (US-0046) | — | — | `has_capability(..., 'catalogo:editar')` nas tres tabelas. US-0046 (25/11/2026): so o Admin edita o catalogo; na Origami o Gerente perde a capacidade pela tela Perfis de acesso (dado do perfil, sem migration). US-0079 (20261202212000): nas 5 atividades internas padrão do Pulse ninguém renomeia nem exclui, nem com a capacidade — o gatilho `trg_activity_types_guarda_padrao` recusa (PU001); quem tem `catalogo:editar` liga e desliga, muda o centro de custo e quem lança |
| `cliente:ler` — a carteira: aba Clientes de `/comercial/empresas` (US-0049; a página `/clients` saiu e redireciona para ela) e a ficha `/clients/:id`, também abertas com `prospeccao:ler`; a lista vem da função definer `carteira_de_clientes(p_tenant)` (20261125122000), que exige `cliente:ler` ou `prospeccao:ler` e devolve só nome, CNPJ, cidade, relação e o projeto ou Ganho que a explica. Desde a US-0051 (20261127120000) traz também os Parceiros e os clientes de antes do Pulse, com as marcas. Quem só tem `cliente:ler` vê em Empresas só a aba Clientes. Desde a US-0045 (ADR-0056) o cliente nasce da empresa no Ganho, pelo gatilho `trg_prospects_ganho_torna_cliente` (definer), e copia dela identificação e endereço. `cliente:editar` deixou de existir (20261202214000): editar o cliente, os contatos dele e os stakeholders do cliente é de `prospeccao:editar` | sim | sim | — | — | `has_capability` |
| `cliente:marcar-antes-do-pulse` — marcar a empresa como cliente de antes do Pulse, com o ano, e tirar a marca (`prospect_marcas_da_empresa.cliente_antes_do_pulse`, US-0051, 20261127120000): a relação passa a "Já foi cliente" enquanto o cálculo não disser mais, e a empresa entra na carteira. Nasce com quem tem `configuracao:editar`; o gatilho `prospect_marcas_da_empresa_guarda` confere a capacidade a cada mudança do ano. Ler as marcas (`prospect_marcas_da_empresa`) é de `prospeccao:ler` ou `cliente:ler` | sim | — | — | — | `has_capability` (gatilho e RLS) |
| `prospeccao:gerar-insights` — pedir os insights de IA da empresa na aba Estudo da conta da página da empresa (US-0057, ADR-0057, 20261127160000): grava o pedido em `prospect_insights_pedidos`, que o gatilho só aceita com o runner local de quem pede ativo (`insights_runner_disponivel()`); o runner dessa pessoa, com o login dela, grava `prospect_insights_runners`, `prospect_company_insights` e `prospect_porte_propostas`. Em nenhum papel: ligada só no perfil do Victor, por exceção individual, porque o runner roda com a assinatura do Claude dele e só atende o dono. Ler os insights, os pedidos e as propostas é de `prospeccao:ler`; aceitar ou recusar a proposta de porte é de `prospeccao:editar` (o aceite grava a faixa na empresa pelo caminho da US-0056) | — | — | — | — | `has_capability` (RLS e gatilho) |
| `prospeccao:ler` ("Ler empresas e oportunidades" na tela desde a US-0100, 20261205110000; até então "Ler a prospecção") — quadro comercial (`/comercial/oportunidades`; o antigo `/comercial/prospeccao` redireciona) (inclui Ganho com valor vendido e Perda), valor estimado e orçamento vinculado do contato, empresas (tela `/comercial/empresas` e, desde a US-0053, a página da empresa `/comercial/empresas/:cnpj`, que reúne a ficha da Base — ou, quando a Base não tem a empresa, o que o Pulse guarda dela, pela mesma Edge Function — com o cadastro, os contatos e as Oportunidades do Pulse; desde a US-0053 também o Estudo da conta — links, notas e arquivos da empresa, `prospect_company_estudo`, e a pasta do Comercial no OneDrive, `onedrive_do_comercial`, só leitura, 20261126100000; desde 16/11/2026 também a base da Receita, que mora na VPS e é lida pela Edge Function `empresas-receita`, que recusa com 403 sem a capacidade, ADR-0053), contatos (tela `/comercial/contatos`, `prospect_contacts`, ADR-0045), atividades, tarefas, histórico de etapa e métricas (tela `/comercial/metricas`, item do menu desde 29/09/2026, que absorveu `/analises/comercial`); faturamento anual da empresa, estimado ou apurado (20261001200000), e o histórico de quem informou e quando (`prospect_company_faturamentos`, só leitura, gravado pelo gatilho, 20261123120000, US-0018); o retrato da Base na empresa (`prospect_companies.base_*`, US-0014, 20261124160000: lido com a empresa; gravado ao mover para qualificação, pela RLS de edição da empresa, e pela função `atualizar_retrato_da_base`, só com a chave de serviço da Edge Function `retrato-da-base`); as decisões da Base de empresas — Descartada e "Não agora" (`prospect_decisoes_da_base`, 20261123200000, US-0010: ler com `prospeccao:ler`, marcar e desfazer com `prospeccao:editar`, sem exclusão); dados da Receita da empresa e a rede de sócios (`prospect_company_partners`, ADR-0041); site da empresa, fomento público e nota de fit (ADR-0042); também a aba Oportunidades da ficha do cliente e a origem comercial do projeto | sim | sim | — | — | `has_capability` (migration 20260915100000) |
| `prospeccao:editar` ("Editar empresas e oportunidades" na tela desde a US-0100, 20261205110000; até então "Editar a prospecção") — cadastro (inclui criar, editar e excluir contato sem card, e "Levar para a Prospecção"; desde a US-0050 as filiais da empresa, `prospect_companies.filiais`, e juntar a empresa de uma filial na matriz pela função definer `juntar_empresas`, que confere esta capacidade), atividade, tarefa, incluir e tirar links, notas e arquivos do Estudo da conta (`prospect_company_estudo`, US-0053; o arquivo vai para a pasta da empresa no OneDrive do Comercial, criada no primeiro envio, e tirar o apaga de lá), registrar ganho (com valor) e perda, consultar/atualizar a Receita, editar redes e telefone de sócio e "Virar contato", importar CNPJs em lote, ler site e consultar fomento; desde a US-0051 marcar e desmarcar a empresa como Parceiro (`prospect_marcas_da_empresa.parceiro`, 20261127120000; o gatilho confere esta capacidade a cada mudança da marca); desde a US-0093 (ADR-0060, 20261203190000) registrar o Ganho novo cria o projeto em Planejamento no mesmo passo — `registrar_ganho_com_projeto` (invoker: o Ganho passa pelos gatilhos da US-0092 como a pessoa) chama `criar_projeto_do_ganho` (definer, com `assert_tenant_access` e esta capacidade conferida dentro), que grava o projeto, o valor do contrato, as parcelas, os papéis, os custos, as comissões, os stakeholders, o contrato e as tarifas herdados só desse Ganho, sem `projeto:editar` nem `financeiro:editar`; o GP vem de `gestores_de_projeto` (quem tem `projeto:editar`, lida com esta capacidade ou `projeto:editar`); também informar o CNPJ de faturamento do projeto (`informar_cnpj_de_faturamento`); desde a US-0101 (20261205120000) abrir, pela página da empresa cliente (Cliente ativo ou Já foi cliente), a Oportunidade já qualificada — definer `abrir_oportunidade_do_cliente`, com `assert_tenant_access` e esta capacidade conferida dentro, que exige serviço ativo e Budget e Timing confirmados com fonte e grava Authority e Need pelo relacionamento; saber se a empresa é cliente é de `prospeccao:ler` (definer `cliente_da_empresa`) | sim | sim | — | — | `has_capability` (migration 20260915100000) |

**29/09/2026 — Prospecção absorveu Oportunidades** (migration 20260929120000). A tabela
`leads` e as `lead_*` saíram, e com elas `/pipeline`, `/analises/comercial` e as capacidades
`pipeline:ler`/`pipeline:editar` (removidas do vocabulário e das atribuições). A oportunidade
vive como contato da Prospecção, e `prospeccao:ler` passou a ver o valor estimado e o
orçamento vinculado do contato (`budgets.prospect_id`). Ver o orçamento em si continua
exigindo `orcamento:ler` — a capacidade da Prospecção mostra que ele existe e o valor que
entra no contato (ADR-0017), não abre a composição. Histórico: até 28/09 a Prospecção tinha
capacidade própria que não herdava `pipeline:*`, e o seed de 15/09/2026 espelhava quem já
tinha `pipeline:ler`/`pipeline:editar`.

**05/12/2026 — Oportunidades no lugar de Prospecção (US-0100).** Muda só o que a pessoa lê: o
grupo das capacidades `prospeccao` em Perfis de acesso passa a "Empresas e oportunidades"
(`DOMAIN_LABELS`), e as duas capacidades a "Ler empresas e oportunidades" e "Editar empresas e
oportunidades", com descrição atual (migration 20261205110000, só `UPDATE` de rótulo e
descrição). Chaves, domínio, perfis, padrões e exceções não mudam: ensaiado no banco ligado, as
12 atribuições de perfil e as exceções ficaram idênticas.

## 5. Projeto, portfolio e alocacao

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `projeto:ler` | sim | sim | — | alocado `!` | `/projects/:id` sem guard de perfil — **D7**. Sem `projeto:editar`, `pessoa:editar-papel` nem `financeiro:ler` (US-0087), a rota abre a **tela do membro** (US-0086): Visão Geral, Objetivos, Roadmap, Equipe, Stakeholders, Atividades, Arquivos, E-mails (`email-projeto:ler`) e Reuniões (`transcricao:ler`), só leitura menos o que é dele; projeto na projeção do membro (`getById` sem custo nem valor) e equipe por `equipe_do_projeto` (definer: `portfolio:ler`, `can_manage_project` ou `is_project_team_member`; nome, cargo, foto e papel, sem horas). `/my-projects/:id` redireciona para ela. **Tela Projetos › Portfólio** (`/projetos/portfolio`, US-0089): rota e menu por `projeto:ler`; sem `portfolio:ler`, a lista é só dos projetos de que a pessoa faz parte (`project_role_allocations`/`project_members`, a regra do `is_project_team_member`, ou GP por `manager_id`) — recorte da tela, não proteção de dado (a linha de `projects` é do tenant); sem `financeiro:ler`, sem indicadores, metas, olho, valor, sino e coluna de valor, e a consulta não pede `project_financials` nem parcelas. "Meus Projetos" saiu do menu; `/my-projects` redireciona ao Portfólio |
| `projeto:editar` — desde a US-0043 (03/12/2026) também o encerramento do projeto da linha Projetos: decidir a renovação (abrir a Oportunidade de renovação ou confirmar que encerra, RPC definer `decidir_renovacao`), confirmar os resultados e registrar value book e case (`confirmar_resultados_do_projeto`, `registrar_entregavel_de_arquivo`) e concluir no projeto (`concluir_projeto`). A Oportunidade de renovação nasce pela função, sem `prospeccao:editar`, só no projeto que a pessoa gere; ler a decisão e os entregáveis (`project_renovacoes`, `project_entregaveis_encerramento`) é de quem é do tenant, como ler o projeto. Desde a US-0095 (20261204100000) também marcar como cancelado o projeto em andamento que a pessoa gere (RPC definer `cancelar_projeto`: data entre o início e hoje, motivo da lista; grava a marca `cancelled_at`, a PESSOA em `cancelled_by` e mantém a fase) | sim | PM | — | — | `can_manage_project` (ADR-0002); nas RPCs da US-0043, `has_capability('projeto:editar')` + `can_manage_project` + `assert_tenant_access` (ADR-0021) |
| *(excluir projeto)* `projeto:editar` + `projeto:gerir-qualquer` — item "Excluir" do menu do projeto. Com lançamento (hora > 0, custo pago ou mês com realizado, parcela faturada ou recebida) não exclui: o diálogo oferece Marcar como cancelado (desde a US-0095 pela `cancelar_projeto`: marca `cancelled_at`, a fase fica; motivo e data do cancelamento obrigatórios — a data entre o início do projeto e hoje, gatilho `validar_data_do_cancelamento`, PU001, US-0088; sai do portfólio e das listas de lançamento; o realizado até a data continua nas Análises) | sim | — | — | — | policy `projects` DELETE com as duas capacidades (US-0085, 20261203100000; antes `projeto:editar` + `can_manage_project`, o GP excluía o próprio projeto) + gatilho `trg_projects_guarda_exclusao` (PU001, só com usuário) + RPC definer `projeto_tem_lancamento(uuid)` (conta + `projeto:editar`, ADR-0021), que a tela usa para escolher o diálogo |
| `projeto:registrar-aditivo` — registrar e aprovar o aditivo do orçamento no projeto que gere: valor, prazo ou horas, com o motivo (US-0064, função definer `registrar_aditivo`, 20261130160000). Nasce com quem tem `projeto:editar`; vale junto com `can_manage_project`. A lista de aditivos (`project_aditivos`) é lida com `financeiro:ler`. Desde a US-0093 o aditivo é o único caminho para mudar o valor do contrato, o valor e a quantidade das parcelas, a forma de receita e o planejado dos custos e comissões herdados no projeto que nasceu do Ganho (`projects.nasceu_do_ganho`): os gatilhos `trg_*_trava_do_ganho` recusam com PU001 a escrita da pessoa pela API; as datas da parcela (GP ou financeiro, com quem e quando), a baixa, o realizado e os papéis continuam livres | sim | PM | — | — | `has_capability` + `can_manage_project` na função; RLS de leitura por `financeiro:ler` |
| `aditivo:aprovar-fora-da-regra` — aprovar ou recusar (com motivo) o aditivo com a margem abaixo do mínimo da configuração financeira vigente (US-0064, função definer `decidir_aditivo`, 20261130160000). Nasce espelhando `pessoa:editar-papel` (o admin) | sim | — | — | — | `has_capability` na função |
| `projeto:gerir-qualquer` — alcanca projeto que a pessoa nao gerencia; desde 23/11/2026 tambem libera lancar, editar e apagar horas e custos em projeto concluido (US-0030) | sim | — | — | — | criada em 04/09; substituiu `has_role(admin)` dentro de `can_manage_project`; triggers `guard_project_timesheet_entry` e `guard_project_cost_entry` (20261123220000) |
| `projeto:reabrir` — reabrir o projeto concluído, que volta ao Encerramento sem a data de conclusão e com os entregáveis e a decisão de renovação como estavam (RPC definer `reabrir_projeto`), e desfazer a decisão de renovação do projeto ainda não concluído (`desfazer_decisao_de_renovacao`; a Oportunidade aberta continua no Pipeline). US-0043, 20261203110000. Desde a US-0095 (20261204100000) também desfazer o cancelamento (RPC definer `desfazer_cancelamento_do_projeto`: tira a marca, volta à fase guardada, grava quem e quando em `cancelamento_desfeito_*` e no log de edição; o gatilho `status_segue_a_situacao` recusa tirar a marca por UPDATE direto sem esta capacidade); nasce espelhando `projeto:gerir-qualquer` | sim | — | — | — | `has_capability` nas duas RPCs, com `assert_tenant_access` (ADR-0021) |
| `planejamento:aprovar-abaixo-do-orcado` — concluir o planejamento com o resultado planejado abaixo do orçamento vendido, ou devolver ao GP com motivo (US-0039, 24/11/2026). Pedir e cancelar o pedido seguem `projeto:editar` + `can_manage_project`; ler o pedido segue `financeiro:ler` (carrega resultado e margem) | sim | — | — | — | `project_planning_approvals` (20261124180000): UPDATE para aprovado/devolvido só com a capacidade (trigger `guard_project_planning_approval`, PU001); nasce espelhando `pessoa:editar-papel` |
| *(linha de base do projeto sem orçamento)* `financeiro:ler` — ler a linha de base (`project_linha_de_base`, `project_linha_de_base_horas`, US-0094, 20261203200000): receita, custo da equipe, custos e horas por papel e mês fixados ao concluir o planejamento do projeto da linha Projetos sem orçamento (faturável, fora de produto interno); a pendência "Planejar e fixar a linha de base" no sino do Portfólio e do projeto e o quadro Linha de base × Planejado × Desvio da Visão Geral também seguem a capacidade. A marca "Sem orçamento" no card e no cabeçalho é para todos que veem o projeto. A linha de base não muda: sem escrita pela API (sem GRANT de INSERT/UPDATE/DELETE para `authenticated`) e gatilho `linha_de_base_nao_muda` (PU001) até para o banco. Gravada só pelo banco: o gatilho `trg_projects_linha_de_base_ao_concluir_planejamento` (Planejamento → outra fase), a entrada no ar (projetos já em Entrega de Valor com o planejamento completo) e `fixar_linha_de_base` (linha abaixo) | sim | sim | — | — | RLS SELECT por `has_capability(auth.uid(), tenant_id, 'financeiro:ler')`; tela: `useSituacaoDaLinhaDeBase` e `useProjetosComLinhaDeBase` (`src/hooks/useLinhaDeBase.ts`), regra única em `src/lib/linhaDeBase.ts`. Ensaio US-0094 (`supabase/tests/us-0094-ativos-e-linha-de-base.sql`) t09–t12 (escrita recusada), t21 (sem a capacidade: 0), t23 (outro tenant: 0), t25 (anon: 42501), t26 (auxiliar `_gravar_linha_de_base`: 42501) |
| *(fixar a linha de base)* `projeto:editar` + `financeiro:ler` — "Concluir planejamento" no projeto já em andamento sem linha de base (US-0094): fixa a linha de base com o planejado de hoje e a fase **não** volta. Só no projeto sem orçamento, em andamento, com o planejamento completo e ainda sem linha de base | sim | PM | — | — | RPC definer `fixar_linha_de_base(uuid)` (20261203200000): `assert_tenant_access` (ADR-0021), `has_capability('projeto:editar')` + `can_manage_project` + `has_capability('financeiro:ler')`; regra violada → PU001. Ensaio US-0094 t16–t20 (incompleto, Injepol, fixar de novo, com orçamento: PU001; completo: grava e a fase fica), t22 (sem `financeiro:ler`: PU001), t24 (outro tenant: 42501) |
| `portfolio:ler` — o **alcance a todos os projetos** da empresa (ADR-0002): no Portfólio, a lista inteira e o filtro "Meus projetos \| Todos"; no banco, e-mails e reuniões de qualquer projeto (`email_readable_project_ids`, `transcription_readable_project_ids`), ritos e ocorrências, GPO (relatórios, ações e revisões), log de edição. As metas do portfólio (`portfolio_goals`, US-0036) **não** são mais dela: seguem `financeiro:ler` (US-0089). **Não** é mais a capacidade da tela: o Portfólio abre com `projeto:ler` (US-0089) | sim | sim | — | — | o recorte da lista é da tela (`acessoAoPortfolio`); `portfolio_goals` SELECT só por `has_capability(financeiro:ler)` no tenant (20261203150000; antes `portfolio:ler`, 20261124120000). Ensaio US-0089 p1 (`portfolio:ler` sem `financeiro:ler`: 0 metas); o alcance a todos, sem `portfolio:ler`: c2–c11 (0 de projeto alheio) e f2 (0 ritos de projeto alheio com `financeiro:ler`), com: g2–g4, p2–p3 |
| `alocacao:ler` | sim | sim | — | proprio | rota `requireManager` |
| `alocacao:editar` | sim | PM | — | — | `can_manage_project` (ADR-0003) |
| `alocacao:editar-mes-fechado` — corrigir planejamento de mes anterior | sim | — | — | — | trigger `enforce_past_month_allocation_edit`; criada em 08/09, substituiu `has_role(admin)` que ficou orfa na aposentadoria |
| `gpo:reabrir-relatorio` — devolver ao rascunho relatorio entregue | sim | — | — | — | RPC `reopen_project_gpo_report`; criada em 08/09, mesma origem |
| `arquivo-projeto:ler` | sim | sim | — | alocado | `can_view_project_document` |
| `produto:ler` — tela Produtos (`/projetos/produtos`): produtos internos com responsável, equipe, horas investidas, próximo marco e última release (21/10/2026, ADR-0049). O custo das horas segue `financeiro:ler` | sim | sim | — | — | rota `requireCapability` + RPC `internal_products_overview()` (definer, tenant de `auth.uid()`); nasce espelhando `portfolio:ler` |
| `email-projeto:ler` — e-mails salvos no projeto como registro de decisão (aba E-mails, `project_emails`, 21/10/2026, ADR-0047) | sim | sim | — | alocado | `email_readable_project_ids()` — capacidade + (`portfolio:ler`, `projeto:gerir-qualquer`, GP do projeto ou alocado); nasce espelhando `arquivo-projeto:ler` |
| `email-projeto:salvar` — salvar e-mail da própria caixa no projeto, editar o resumo e remover (quem salvou ou o GP) | sim | PM/alocado | — | alocado | `can_save_project_email` — capacidade + (`can_manage_project` ou alocado); ver o portfólio não basta para salvar |
| `nota:usar` — notas do cabeçalho: escrever, fixar, compartilhar com pessoas ou com a empresa, anexar e ler as recebidas (`notes`, `note_shares`, `note_attachments`, bucket `note-attachments`; 21/10/2026, ADR-0051) | sim | sim | sim | sim | `readable_note_ids()` para ler (próprias, abertas para a empresa ou compartilhadas com a pessoa) e `is_note_author()` para escrever; nasce espelhando `timesheet-proprio:apontar` |
| *(sem capacidade)* Novidades do produto — anúncio de entrega na entrada do app (ADR-0048) | sim | sim | sim | sim | Todo autenticado, como a Ajuda. Cada tópico é recortado pela capacidade da tela que anuncia; a leitura (`product_news_reads`) é só da própria conta |
| `transcricao:ler` — aba Reuniões do projeto: texto das reuniões transcritas, com quem falou e quando (`meeting_transcriptions`, 21/10/2026, ADR-0039). **Sensível** | sim | sim | — | alocado | `transcription_readable_project_ids()` — capacidade + (`portfolio:ler`, `projeto:gerir-qualquer`, GP do projeto ou alocado); nasce espelhando `arquivo-projeto:ler` |
| `transcricao:solicitar` — vincular reunião do Teams ao projeto para a transcrição chegar sozinha (`project_online_meetings`, ADR-0052, só o organizador), buscar transcrições agora, escrever o resumo da reunião e as notas da reunião vinculada, enviar gravação do OneDrive para transcrição, pedir de novo a que falhou, dar nome às vozes e corrigir o título | sim | PM/alocado | — | alocado | `can_request_meeting_transcription` — capacidade + (`can_manage_project` ou alocado); ver o portfólio não basta para pedir. Remover a transcrição é `can_manage_project` |

Transcricao de reuniao (ADR-0039) espelha `arquivo-projeto:ler` no seed: a transcricao e mais
um documento daquele projeto, e quem participou da reuniao e quem pede o texto dela. O alcance de
leitura e o mesmo dos e-mails do projeto (ADR-0047). `transcricao:ler` e SENSIVEL — a conversa
carrega valor, margem e decisao sobre pessoas. Ler e pedir sao capacidades separadas de proposito:
quem envia a gravacao nao precisa ler o que saiu dela. Status, texto e falas so mudam pela service
role (worker e Edge Function); pela tela, so titulo e nome das vozes (trigger
`meeting_transcriptions_guard`). A URL de download da gravacao fica em
`meeting_transcription_sources`, sem policy e sem GRANT para o cliente. `project_online_meetings` (reuniao do
Teams vinculada, ADR-0052) le com o mesmo predicado da transcricao; so a service role escreve (o organizador
vem de id token validado na Edge Function), e parar de acompanhar e de quem vinculou ou do GP.

**Recorte em aberto:** reuniao de diretoria gravada dentro de um projeto fica visivel a todo alocado
naquele projeto. O modelo nao distingue reuniao sensivel de reuniao de time — o controle hoje e nao
transcrever aquela reuniao ali. Se virar problema, vira capacidade propria, nao remendo de policy.

### Projeto: quem pode o quê (US-0087)

A tabela do protótipo `prd/prototipos/portfolio-de-projetos.html` (tela "Quem pode o quê", decisão
de 23/11/2026), com a capacidade e o predicado de cada linha e onde está a prova. É a referência para
"quem faz o quê num projeto": se a tela, o banco e esta tabela divergirem, um dos três está errado.

Colunas: **GP** = gerente do projeto (`projects.manager_id`, com `projeto:editar`); **Gerente de
outro** = perfil Gerente que não gere este projeto; **Admin** = admin de projetos
(`projeto:gerir-qualquer`); **Membro** = alocado no projeto, sem capacidade de gestão.

Provas: ensaio US-0087 = `supabase/tests/us-0087-condicoes-comerciais.sql`; US-0085 =
`supabase/tests/us-0085-escrita-do-projeto.sql`; US-0086 = `supabase/tests/us-0086-membro.sql`;
US-0043 = `supabase/tests/us-0043-encerramento.sql` (branch `feat/us-0043-encerramento-com-renovacao`); US-0089 =
`supabase/tests/us-0089-portfolio-para-todos.sql`; US-0094 = `supabase/tests/us-0094-ativos-e-linha-de-base.sql`;
contração das US-0086 e US-0087 (as duas migrations, os casos dos dois ensaios e os caminhos das US-0093 a 0095) =
`supabase/tests/contracao-us-0086-0087.sql`.

| Ação | GP | Gerente de outro | Admin | Membro | Capacidade e predicado | Prova |
|---|---|---|---|---|---|---|
| Ver o portfólio | todos | todos | todos | só os dele | Tela: `projeto:ler` — rota `/projetos/portfolio` (`RoleProtectedRoute requireCapability`) e menu (US-0089; antes `portfolio:ler`). Lista: com `portfolio:ler`, todos; sem, os projetos de que faz parte ou que gere (`acessoAoPortfolio` + `projetosDaEquipe`). Valores, indicadores, olho e sino: `financeiro:ler` (RLS de `project_financials` e parcelas); metas da empresa: `financeiro:ler`, mesmo sem `portfolio:ler`, na policy de `portfolio_goals` (20261203150000) | `us-0089.portfolio-para-todos.tela`, `us-0089.consulta-do-portfolio`, `us-0089.acesso-ao-portfolio.logica`, `us-0089.um-caminho-so`, `nav-config.test.ts`, `portfolio.permissions.test.tsx`; ensaio US-0089 (`supabase/tests/us-0089-portfolio-para-todos.sql`) k1, c1, c12–c15, g1, p1, f1–f2; e2e `portfolio-para-todos.spec.ts`, `visao-do-membro.spec.ts` (o membro abre o projeto pelo Portfólio) |
| Ver dados financeiros do projeto | sim | sim | sim | não | `financeiro:ler` — RLS de `project_financials`, parcelas, custos e comissões (`has_capability(auth.uid(), p.tenant_id, 'financeiro:ler')`); condições comerciais pela view `projects_condicoes_comerciais` (as 3 colunas sem SELECT para `authenticated`, 20261204110500); custo/hora pelas views `*_com_custo` (ADR-0059). Tela: abas Custos e Financeiro, olho e cartões de valor por `podeVerValoresDoProjeto`; quem lê o financeiro sem gerir o projeto abre a tela completa, só leitura (Victor Couto, 02/12/2026) | ensaio US-0087 n1–n5, n8, g1–g3, o1, a1; ensaio US-0086 m1–m9; `us-0087.telas-seguem-as-capacidades.tela`, `us-0087.cartoes-de-valor.tela`, `us-0087.condicoes-comerciais` e `.servico` |
| Editar o planejamento (objetivos, roadmap, equipe, custos, stakeholders) | sim | não | sim | não | objetivos, resultados-chave, roadmap e stakeholders: `projeto:editar` + `can_manage_project` (20260904220000); equipe: `alocacao:editar` + `can_manage_project`; custos: `financeiro:editar` + `can_manage_project` (US-0085) | ensaio US-0087 n11, g7, o3, a4 (objetivo); ensaio US-0085 (custo: Gerente de outro 42501, GP e admin aceitos); `project-detail.pm-permissions.test.tsx` (Gerente não-GP só leitura) |
| Concluir o planejamento (ou pedir a aprovação abaixo do orçado) | se dentro do orçado, com `financeiro:ler` | não | sim | não | concluir: `projeto:editar` + `can_manage_project` (UPDATE de `projects`) **e `financeiro:ler`** — gatilho `trg_projects_planejamento_exige_financeiro` (PU001, 20261203130500); pedir aprovação: policy de INSERT de `project_planning_approvals` com `projeto:editar` + `financeiro:ler` + `can_manage_project` (20261203130500). Planejar exige `financeiro:ler` (Victor Couto, 02/12/2026): sem ela, a tela desabilita o concluir (`ctaDoPlanejamento`). "Dentro do orçado" é regra **só da tela** (`planningCta`): a guarda no banco é a **TD-0032**, a corrigir antes de lançar | `us-0087.quem-pode-o-que.logica`, `us-0087.planejar-exige-financeiro.tela`, `us-0087.acesso-ao-projeto.logica`; ensaio US-0087 p1–p2 (GP sem `financeiro:ler`: PU001 e 42501), p3–p4 (com: aceito), n9, o2, a2 |
| Fixar a linha de base do projeto sem orçamento já em andamento (sem voltar a fase) | com `financeiro:ler` e o planejamento completo | não | com `financeiro:ler` e o planejamento completo | não | `fixar_linha_de_base` (definer): `projeto:editar` + `can_manage_project` + `financeiro:ler` (US-0094). Ao concluir o planejamento do projeto sem orçamento a linha de base é fixada pelo gatilho, com as capacidades de concluir (linha acima); depois disso ninguém a muda | ensaio US-0094 t07, t09–t12, t16–t24; `us-0094.linha-de-base.logica` |
| Aprovar planejamento abaixo do orçado | não | não | sim | não | `planejamento:aprovar-abaixo-do-orcado` — gatilho `guard_project_planning_approval` (PU001) | ensaio US-0087 g8 (GP: PU001), a3 (admin: aceito) |
| Editar dados do projeto em execução | sim | não | sim | não | `projeto:editar` + `can_manage_project` — policy de UPDATE de `projects` (ADR-0002). A escrita das condições comerciais continua nesta policy (só a leitura saiu, US-0087) | ensaio US-0087 n9, o2 (0 linhas), a2, g5 (aceito); `project-detail.pm-permissions.test.tsx` |
| Abrir a Oportunidade de extensão, já qualificada, no projeto de cliente em andamento | sim | não | sim | não | `projeto:editar` + `can_manage_project` + `assert_tenant_access` na definer `abrir_extensao_do_projeto` (US-0101, 20261205120000), que recusa projeto concluído, cancelado, interno ou produto e exige serviço ativo e Budget e Timing confirmados com fonte; a Oportunidade nasce sem `prospeccao:editar`, só no projeto que a pessoa gere. Sem capacidade nova | ensaio US-0101 t16–t21; `us-0101.oportunidade-do-cliente.test.tsx`; e2e `oportunidade-do-cliente.spec.ts` |
| Decidir renovação (abrir Oportunidade ou confirmar encerramento) | sim | não | sim | não | `projeto:editar` + `can_manage_project` na função definer `decidir_renovacao` (US-0043); desfazer a decisão: `projeto:reabrir` | ensaio US-0043 r01, r03, r06, r11 |
| Concluir o projeto | com os 3 entregáveis | não | com os 3 entregáveis | não | `projeto:editar` + `can_manage_project` em `concluir_projeto` (definer) e o gatilho `validate_project_completion`, que exige os três entregáveis também no UPDATE direto (US-0043) | ensaio US-0043 r13, r14, r20 |
| Editar ou reabrir projeto concluído | não | não | sim | não | reabrir: `projeto:reabrir` em `reabrir_projeto` (US-0043); horas e custos em concluído: `projeto:gerir-qualquer` nos gatilhos `guard_project_timesheet_entry`/`guard_project_cost_entry` (US-0030). Editar os **dados** do concluído: **só a tela** (`isReadOnly` com `pessoa:editar-papel`); a policy de UPDATE de `projects` não olha a fase — **TD-0037** | ensaio US-0043 r21, r22 |
| Excluir projeto | não | não | só sem lançamentos; senão marca como cancelado | não | `projeto:editar` + `projeto:gerir-qualquer` (policy DELETE de `projects`) + gatilho `trg_projects_guarda_exclusao` (PU001 com lançamento) | ensaio US-0085 (GP: 0 linhas; admin: PU001 com lançamento, aceito sem); `project-detail.pm-permissions.test.tsx`, `project-remove-dialog.test.tsx` |
| Marcar como cancelado / desfazer o cancelamento | cancela o em andamento que gere; não desfaz | não | cancela e desfaz | não | cancelar: `projeto:editar` + `can_manage_project` + `assert_tenant_access` na definer `cancelar_projeto` (US-0095; a fase fica, Cancelado é marca); desfazer: `projeto:reabrir` em `desfazer_cancelamento_do_projeto` e no gatilho `status_segue_a_situacao` (PU001). Sem capacidade nova | ensaio US-0095 c1–c15, u1–u6; `project-detail.pm-permissions.test.tsx`; e2e `cancelar-e-desfazer.spec.ts` |
| Ver a aba Cancelados do Portfólio | todos | todos | todos | só os dele | `projeto:ler` (a linha de `projects` é do tenant, com `cancelled_at`, `cancelled_by` e `cancellation_reason` por GRANT de coluna); o valor que deixou de ser recebido e o total só com `financeiro:ler` (a consulta nem pede as parcelas sem ela, US-0089) | ensaio US-0095 a1–a2; `us-0095.portfolio-cancelados.test.tsx`; `us-0089.portfolio-para-todos.tela.test.tsx` |
| Registrar NF emitida ou recebimento da parcela (sem criar nem apagar parcela) | sim | não | sim | não | UPDATE de `project_installments`: `financeiro:editar` e (`can_manage_project` **ou** `conciliacao:receber`) (US-0085, 20261203100000). Além dos quatro papéis, **o financeiro** (`financeiro:editar` + `conciliacao:receber`, sem gerir) registra em qualquer projeto: abre a tela completa só leitura e, na aba Financeiro, vê só "Marcar NF emitida", "Registrar recebimento" e editar NF e datas — sem nova parcela, gerar, excluir nem mudar valor e vencimento (`acessoAsParcelas`, Victor Couto, 02/12/2026). Criar e apagar: `financeiro:editar` + `can_manage_project` | `us-0087.parcelas-do-financeiro.tela`, `us-0087.telas-seguem-as-capacidades.tela`, `us-0087.acesso-ao-projeto.logica`; e2e `telas-seguem-as-capacidades.spec.ts`; ensaio US-0085 (registro da parcela pelo financeiro) |
| Ver objetivos, roadmap, equipe, atividades, arquivos, reuniões | sim | sim | sim | sim | `projeto:ler` (a linha de `projects` é do tenant; o membro abre a tela do membro, US-0086); equipe sem horas por `equipe_do_projeto`; arquivos `arquivo-projeto:ler` (`can_view_project_document`); reuniões `transcricao:ler` (`transcription_readable_project_ids`) | ensaio US-0087 n6–n7; ensaio US-0086 m19; `us-0086.visao-do-membro.tela.test.tsx`; e2e `visao-do-membro.spec.ts` |
| Lançar as próprias horas | sim | não | sim | sim | `timesheet-proprio:apontar` + alocação no projeto ("Employees can insert own timesheets"); GP e admin também pela policy de quem gere (`financeiro:editar` + `can_manage_project`, US-0085) | ensaio US-0085 (Gerente de outro, não alocado: 42501; GP e admin aceitos); ensaio US-0086 m15–m18 |
| Definir metas do portfólio (receita do ano, margem bruta) | não | não | sim | não | `configuracao:editar` — policies de INSERT/UPDATE de `portfolio_goals` (20261124120000) | ensaio US-0087 o4 (42501), a5 (aceito); `configuracoes.financeiro.test.tsx` |

**Divergências achadas ao montar a tabela (02/12/2026), decididas pelo Victor Couto:**
- *Editar os dados de projeto concluído*: a tela esconde a edição do GP, mas a policy de UPDATE de
  `projects` deixa o GP gravar pela API (não olha a fase). Registrada como **TD-0037**.
- *Concluir o planejamento abaixo do orçado*: só a tela segura (**TD-0032**, antes de lançar).

## 6. Timesheet, ponto e ferias

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `timesheet-proprio:apontar` — inclui o esperado da própria semana no envio (RPC definer `horas_esperadas_na_minha_semana`, só `auth_id = auth.uid()`; US-0071, 20261202110000) | sim | sim | sim | sim | `/my-timesheet` sem guard |
| `timesheet-terceiro:ler` — `/analises/meu-time`, `/analises/horas-por-projeto` (planejado × lançado por projeto e pessoa, só horas; cada projeto ainda passa por `can_read_project_hours`, ADR-0025) | sim | sim | — | — | rota `requireManager` |
| `timesheet-terceiro:ler` — `/analises/custo-hora/auditoria/:employeeId` (auditoria do mês de uma pessoa, aberta pelo rateio da Custo x Hora: dia a dia com alertas, hora sem alocação, correções e lançamento atrasado; só horas, sem custo). Corrigir semana pede `timesheet-terceiro:editar` e usa a correção existente, que registra o log e avisa a pessoa na caixa de entrada | sim | sim | — | — | rota `requireCapability` |
| `ponto:ler-proprio` — marcacao, resumo diario, banco de horas | sim | sim | sim | proprio | `e.auth_id = auth.uid()` |
| `ponto:ler-terceiro` | sim | **—** | sim | — | `has_role('admin') OR has_role('rh')` — **gerente nao entra** |
| `ponto:aprovar` | sim | — | — | — | rota `requireAdmin` |
| `ponto:relatorio:ler` | sim | — | sim | — | rota `requireRH` + RLS concede a `rh` |
| `ponto:auditar` | sim | — | sim | — | `time_tracking_audit_log_select_admin_rh` |
| `ponto:configurar` | sim | — | — | — | `time_tracking_settings_write_admin` |
| `ponto:travar-periodo` — fechar e reabrir competencia | sim | — | sim | — | `time_tracking_period_locks_write_admin_rh` — capacidade criada no grupo 5c (TD-0019) |
| *(lançar e corrigir hora de outra pessoa no projeto)* `financeiro:editar` no projeto que gere — Equipe › timesheet da pessoa, correção da auditoria | sim | PM | — | — | policies "Admins and managers can insert/update/delete project timesheets": `financeiro:editar AND can_manage_project` (US-0085, 20261203100000); no UPDATE também a própria linha de quem está alocado (travar a própria semana no envio). A própria hora segue "Employees can ... own timesheets" (exige alocação). Quem não gere nem está alocado não lança, nem com `financeiro:editar` |
| `ferias:solicitar` | sim | sim | sim | sim | proprio registro |
| `ferias:aprovar` | sim | gestor designado | — | — | `is_vacation_approver` (ADR-0003 vacation) |
| `ferias:gerir` — `/rh/ferias` | sim | sim | — `!` | — | rota `requireManager` — **D4** |

## 7. Recrutamento

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `vaga:editar` | sim | sim | sim `!` | — | RLS concede a `rh`; rota `/rh/vagas` e `requireManager` — **D5** |
| `candidatura:ler` | sim | sim | sim `!` | — | RLS concede a `rh`; rota `/rh/candidatos` e `requireManager` — **D5** |
| `curriculo:ler` | sim | sim | sim | — | policy **sem filtro de tenant** — **D6** |

## 8. Estrategia

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `okr:editar` | sim | — | — | — | `canManageOkrs = isAdmin` |
| `iniciativa:editar` | sim | sim | — | — | `canManageInitiatives` (ADR-0001) |
| `guardrail-estrategia:editar` | sim | — | — | — | `strategy_guardrails_*_admin` (ADR-0023) |

## 9. Configuracao da empresa

Dominio criado no grupo 5 da virada (PUL-201 / TD-0019). A matriz nasceu forte em LEITURA
e quase muda em ESCRITA: 37 policies `has_role('admin')` nao tinham capacidade que as
representasse sem alargar acesso, porque `pessoa:editar` e `catalogo:editar` sao
Admin + Gerente. Faltava vocabulario, nao mecanismo.

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `configuracao:editar` — configuração inicial da conta nova (diálogo na primeira entrada, só para o super-admin; a marca `tenants.configuracao_inicial_vista_em` grava pela RPC definer `marcar_configuracao_inicial_vista`, que confere tenant e super-admin; cada passo grava com a capacidade da tela correspondente — US-0067, 20261202130000), encargos e perfil de folha (com vigência: versões em `payroll_profiles` por `effective_from` e o recálculo do custo das pessoas a partir dela pela RPC definer `aplicar_encargos_nas_versoes`, que confere tenant e `configuracao:editar` — US-0070, 20261202120000), tabela de precos por cargo, config. financeira, metas do portfolio (`portfolio_goals`, US-0036), feriados, beneficios e ferramentas do catalogo, modelos de receita, dados da empresa (tela `/configuracoes/empresa` e logo no bucket `tenant-logos`, escrita só na pasta da própria conta — US-0066, 20261201140000), regime tributário pela RPC definer `escolher_regime_tributario` (confere `configuracao:editar` e preenche os encargos do regime — US-0066, 20261201150000), alertas (tela `/configuracoes/alertas`: lembretes de timesheet em `timesheet_reminder_settings`, a tolerância do alerta de semana fora do esperado (US-0071) e os avisos automáticos em `alertas_da_conta` — ligado, horário e quem recebe, RLS `has_capability` direto, leitura pela RPC definer `alertas_efetivos_da_conta` com guarda de tenant e capacidade — US-0073, 20261202100000; quem recebe, em `destinatarios_do_alerta`: no padrão (sem linha), o responsável do contexto e quem tem a capacidade do aviso por `has_capability` — `configuracao:editar` em NF a emitir, `ponto:ler-terceiro` em fechamento do ponto, `ponto:aprovar` em ajuste parado —, com exceção (inclusive com prazo) e super-admin valendo, 20261202221000; com linha, as pessoas ativas dos perfis escolhidos na tela; o aviso `renovacao_do_projeto` (US-0098) vai, no padrão, ao GP do projeto; a regra de renovação por linha de serviço e por serviço em `regras_de_renovacao` (US-0098, 20261205100000): grava só `configuracao:editar` (RLS `has_capability` direto, e só com linha e serviço da própria conta), lê quem é da conta (`user_belongs_to_tenant`), porque o card do Portfólio e a Visão Geral precisam do prazo; o registro de quem já foi avisado (`renovacoes_avisadas`) não tem policy nem grant — provado em `supabase/tests/us-0098-alertas-de-renovacao.sql`; `/configuracoes/lembretes` redireciona), **centros de custo** (PUL-217) | sim | — | — | — | `has_role('admin')` em `payroll_profiles`, `role_rates`, `financial_settings`, `company_holidays`, `benefits`, `tools`, `service_revenue_models`, `tenants` UPDATE; `has_capability` direto em `cost_centers` INSERT/UPDATE (leitura tenant-wide por `user_belongs_to_tenant`; sem DELETE) |

Nao entra aqui, de proposito: **governanca do proprio mecanismo** (`tenant_roles`,
`role_capabilities`, `user_tenant_roles`, `user_capability_overrides`, `user_roles`)
continua em `has_role('admin')`. Quem administra o mecanismo de capacidade nao deve ser
decidido pelo proprio mecanismo — configuracao ruim trancaria o tenant fora da propria
administracao, e a invariante do ultimo administrador cobre so `pessoa:editar-papel`. E o
mesmo raciocinio do ponto 7 do ADR-0027 (escopo e tenant nunca sao configuraveis).

**Plano do tenant (`tenants.plan`, `trial_ends_at`) tambem nao e capacidade.** Teste de 14 dias e
reativacao sao decisao da Origami: as colunas so mudam por service role ou sessao direta no banco
(trigger `tenants_guard_plan_columns`, migration `20260909120000`). A policy de UPDATE por
`configuracao:editar` continua valendo para os demais campos do tenant. Ver PUL-224.

**Centro de custo (PUL-216, ADR-0031).** O *cadastro* do centro (`cost_centers`) e escrito por `configuracao:editar` (cadastro-base do tenant, so Admin no seed) e lido por todo membro do tenant — quem lanca hora precisa ver a lista. O *campo de centro no item* (servico e atividade interna) **herda a capacidade do cadastro onde vive**, `catalogo:editar`: nao se cria capacidade para um campo. Divergencia aberta (P2 de PUL-216): em producao `catalogo:editar` esta habilitada para Admin **e** Gerente, mas `Services.tsx` restringe a acao a admin (`canManage = isAdmin`). Recomendacao do ADR-0031: alinhar a tela ao banco.

**Pagina de Configuracoes (US-0065, ADR-0058, 30/11/2026).** As telas de `/admin/...` passaram
para `/configuracoes/...` com a MESMA capacidade de antes (sem capacidade nova; `/admin/*`
redireciona). A **Visao geral** (`/configuracoes`) e o contador de pendencias do avatar exigem
`configuracao:editar`; as contagens usam `head: true` (so o total, nenhum valor financeiro sai do
banco) e passam pela RLS de cada tabela. **Minha conta** (`/configuracoes/minha-conta`) e de todo
membro autenticado: mostra so os dados da propria pessoa e as preferencias dela.

**Painel da conta (US-0068, 02/12/2026, migration `20261202180000_painel_da_conta`).** Com todos os
obrigatorios prontos, a Visao geral vira o painel da conta, sem capacidade nova:

| Leitura | Quem le | Predicado |
|---|---|---|
| RPC `painel_da_conta(tenant)` — pendencias do mes, entraram nos ultimos 7 dias (`auth.users.last_sign_in_at`), pessoas por perfil e dominios sensiveis, acesso (desligado com login, sem entrar ha 30+ dias, convite parado ha 3+ dias), integracoes e avisos automaticos (de `notifications`, por `type`) | `configuracao:editar` | definer: `assert_tenant_access` + `has_capability(auth.uid(), tenant, 'configuracao:editar')`; devolve contagem, nome e data, nunca e-mail, salario, custo ou valor |
| RPC `painel_da_conta_do_super_admin(tenant)` — plano, fim do teste, pessoas ativas e quem administra (super-admin e quem tem `configuracao:editar`) | so o super-admin | definer: `assert_tenant_access` + `eh_super_admin(auth.uid(), tenant)`; admin comum recebe 42501 |
| Tabela `alteracoes_de_configuracao` — quem mudou o que na configuracao, com selo de permissao | `configuracao:editar` | RLS SELECT `has_capability(..., 'configuracao:editar')`; sem INSERT/UPDATE/DELETE pela API: so os gatilhos AFTER `trg_alteracao_de_configuracao` (definer) em `financial_settings`, `payroll_profiles`, `role_rates`, `company_holidays`, `activity_types`, `cost_centers`, `tenants` (UPDATE), `role_capabilities`, `user_tenant_roles`, `user_capability_overrides`, `alertas_da_conta` e `timesheet_reminder_settings` |

As acoes do painel usam o que ja existia: "Desativar" e o bloqueio de Pessoas (`employees.status =
'bloqueado'`, aparece so com `pessoa:editar`), "Reenviar convite" e a Edge Function
`resend-employee-invite` (`pessoa:editar`), "Bloquear acesso" de desligado leva a ficha
(`pessoa:ler-ficha-completa`). Os botoes das pendencias aparecem so com a capacidade da tela que
resolve (`financeiro:editar` no DAS, `ponto:ler-relatorio` no ponto, `configuracao:editar` no resto).

**Perfil RH vira DP (30/11/2026, migration 20261201100000).** O perfil padrao "RH" passa a se
chamar "DP" (departamento pessoal), no padrao das contas novas e nas contas existentes, com as
mesmas capacidades; as tabelas ja usam "DP" (o papel de app continua `rh`); no texto corrido, onde diz "RH", leia "DP". O perfil "TESTE" da conta da Origami saiu
(estava vazio). Conta bloqueada pelo plano (teste vencido) fica com "RH" ate ser reativada.

---

## 10. Integracoes e conciliacao

Criado em 01/10/2026 com a integracao Conta Azul (ADR-0044, migration
`20261001120000_conta_azul_conexao`). Cada capacidade nasceu espelhando uma vizinha, entao o
seed reproduz quem ja via aquele tipo de dado.

| Capacidade | Admin | Gerente | DP | Colab. | Predicado vigente |
|---|---|---|---|---|---|
| `integracoes:gerir` — conectar, desconectar e sincronizar o Conta Azul; mapear centros de custo; escolher a pasta do Comercial no OneDrive (`onedrive_do_comercial`, US-0053, 20261126100000: gravar só com esta capacidade; ler com ela ou com `prospeccao:ler`) | sim | — | — | — | `has_capability` nas Edge Functions `conta-azul-*`; espelha `configuracao:editar` |
| `conciliacao:receber` — parcelas de projeto x contas a receber do Conta Azul; tela Financeiro › Conciliação. Desde a US-0085 (03/12/2026), com `financeiro:editar`, também registrar a parcela faturada ou recebida (UPDATE de `project_installments`) em qualquer projeto, sem gerir o projeto: é o financeiro que confere o contas a receber. Criar e apagar parcela seguem de quem gere; desde a US-0093 também informar o CNPJ de faturamento do projeto que nasceu do Ganho (`informar_cnpj_de_faturamento`, definer, junto com quem gere o projeto e `prospeccao:editar`); a conciliação casa pelo CNPJ de faturamento confirmado do projeto (`cnpjs_de_faturamento_do_projeto`) e, sem ele, pelos CNPJs do cliente | sim | — | — | — | nasceu espelhando `financeiro:ler` (parte 1) e saiu do Gerente em `20261001140000`: Gerente vê recebimento pelo projeto (Italo, 01/10). RLS da receita no espelho e de `conta_azul_matches`; RPCs de ação conferem com `assert_tenant_access` + `has_capability` |
| `conciliacao:pagar` — contas a pagar do Conta Azul, **inclusive pagamento de folha** | sim | — | — | — | espelha `folha:ler`; RLS da linha de despesa no espelho (parte 2) |

A linha de `conta_azul_connections` (empresa ligada, status) se le com qualquer uma das tres.
Token (`conta_azul_tokens`) e estado do OAuth (`conta_azul_oauth_states`) **nao tem policy**:
nenhum perfil le, so service role. Receber e pagar sao separados por decisao do Italo
(01/10/2026); contas a pagar traz salario. O menu **Financeiro** (`/financeiro/conciliacao`) aparece
para quem tem qualquer uma das duas — hoje so Admin.

## Cenario 1 — respostas diretas, sem abrir codigo

- **"Gerente ve margem de projeto que nao e dele?"** → **Sim.** Decidido em ADR-0022:
  restringir a leitura ao PM faria os analytics financeiros sub-reportarem
  silenciosamente. Gerente **le** o portfolio inteiro e **edita** apenas onde e PM.
- **"Gerente ve salario de colega?"** → **Hoje sim, pela API.** Nao e decisao — e a
  divergencia **D1**. Precisa da resposta do negocio (**P3**).
- **"Colaborador comum abre um projeto e ve custo?"** → **Nao.** Le o projeto, e o
  financeiro volta vazio (ADR-0022).
- **"RH edita ficha de funcionario?"** → **Nao, pela RLS de hoje.** RH so existe em
  recrutamento. Divergencia **D4**.

---

## Divergencias matriz x policies vigentes (Cenario 2)

Cada item vira ajuste de policy ou correcao desta matriz. Nenhum se resolve sozinho.

### D1 — Gerente le remuneracao e dado pessoal de qualquer pessoa (severidade: alta)

`"Admins and managers can view all employees in tenant"` (`20260301031026`) aprova a
**linha inteira** de `employees`. RLS e row-level: aprovado o `USING`, toda coluna fica
legivel — `salario_mensal`, `salario_liquido`, `pro_labore`, `dividendos`,
`total_monthly_cost_estimated`, `cpf`, `data_nascimento`, dados bancarios/PIX.

Enquanto isso a UI trata folha como exclusiva de admin: `/analises/folha-pagamento` e
`/analises/custo-hora` sao `requireAdmin`, e o item "Folha de Pagamento" do menu e
`requiresAdmin: true`. ADR-0020 fechou o vazamento para **co-membro de projeto** e
registrou de forma explicita que admin e gerente continuam lendo a linha inteira.

→ Se a resposta de **P3** for "gerente nao ve salario", o mecanismo ja existe no
projeto: projecao fixa via funcao `SECURITY DEFINER`, como `get_employee_directory()`.
Policy de linha nao sabe limitar coluna.

### D2 — `is_manager_in_tenant` nao e o que o nome diz (severidade: media)

Desde `20260331013008` seu corpo e **identico** a `is_admin_or_manager`:
`user_roles.role IN ('admin','manager')`. Quando a policy de `employees` foi escrita
(`20260301031026`), o corpo era `employees.is_gerente = true`. O predicado mudou por
baixo da policy, sem a policy mudar de nome.

→ Consolidar em um nome unico. Duas funcoes com o mesmo corpo e nomes que sugerem
recortes diferentes e armadilha de leitura para a onda inteira.

### D3 — Tres fontes de papel concorrentes, sem sincronia provada (severidade: alta)

| Fonte | Valores | Quem le |
|---|---|---|
| `user_roles.role` (`app_role`) | `admin`, `manager`, `rh`, `user` | `has_role`, `is_admin_or_manager`, `AuthContext` |
| `employees.system_role` (text) | `admin`, `manager`, `user` — **sem `rh`** | leitura de tela, versionamento |
| `employees.is_gerente` (boolean) | `true` / `false` | policies de reembolso, trigger de candidatura |

`is_gerente` continua sendo lido inline por `20260319150000` (reembolso) e pelo trigger
`notify_managers_new_job_application` (`20260325130000`). Um usuario `manager` em
`user_roles` com `is_gerente = false` **nao e notificado** de nova candidatura.

→ Esta e exatamente a flag booleana por usuario que o ADR-0027 recusa. Ela ja existe:
o ADR precisa registrar o plano de remocao, nao apenas a proibicao.


**Atualizacao 2026-09-04 (PUL-203):** duas das tres fontes deixaram de ser graváveis de
forma independente. `employees.system_role` e `employees.is_gerente` passaram a ser
DERIVADAS de `user_roles` por trigger, com precedencia admin > manager > user, e escrita
direta nessas colunas e ignorada por desenho — inclusive por script ou SQL na mao. A
reconciliacao corrigiu a divergencia que existia em producao (uma pessoa exibida como
`manager` com `admin` em `user_roles`) e normalizou cadastro sem conta que aparecia como
`admin`. Resta UMA fonte gravavel (`user_roles`), que a fase de contracao (PUL-206)
substitui por `user_tenant_roles`. O bug de notificacao de candidatura descrito abaixo
deixa de ser possivel: `is_gerente` nao pode mais ficar `false` para quem e `manager`.

### D4 — RH nao existe na RLS de pessoas nem de folha (severidade: media)

`rh` aparece em **duas** areas, ambas coerentes com a UI:

- **Recrutamento**: `job_openings` (escrita), `job_applications` (leitura/edicao),
  bucket `curriculos` (leitura).
- **Ponto eletronico**: `time_entries`, `time_daily_summary`, `time_bank_ledger` e
  `time_tracking_audit_log` concedem a `rh` por `has_role(auth.uid(), tenant_id, 'rh')`
  (`20260716120100`). As telas `requireRH` (`/jornada/relatorios`, `/jornada/auditoria`)
  **funcionam** para RH sem perfil de gerente — nao ha divergencia aqui.

O que **falta** a `rh` e acesso a `employees` (ficha de pessoa) e a folha. A UI
acompanha: `/rh/desligamentos`, `/rh/ferias` e `/employees/*` sao `requireManager`, nao
`requireRH`. Ou seja, hoje **RH nao gere pessoas** — gere recrutamento e ponto.

Achado colateral, mais relevante que a divergencia: **gerente nao le ponto de ninguem**
alem do proprio. `manager` nao aparece em nenhuma policy de ponto. Ponto e o unico
dominio onde `rh` e primeiro-classe e `manager` nao entra.

→ Isso e decisao implicita, nao defeito. **P5** precisa confirma-la: RH continua fora de
pessoas e folha? Gerente continua fora de ponto?

### D5 — Rotas de recrutamento bloqueiam RH (severidade: media)

`/rh/candidatos` e `/rh/vagas` sao `requireManager`. A RLS de `job_applications` e
`job_openings` concede a `rh`. RH puro tem permissao no banco e e barrado na tela — o
inverso do problema usual.

### D6 — Policy de curriculos nao filtra tenant (severidade: alta, boundary)

`"Recruiters can read curriculos"` (`20260817230000`) checa
`user_roles.role IN ('admin','manager','rh')` **sem `tenant_id`** e sem restricao de
path. Admin, gerente ou RH de um tenant le curriculo de candidato de **qualquer outro
tenant**. Todas as policies vizinhas da mesma migration carregam o predicado com tenant.

→ Viola `boundaries.md` ("Nao expor dados entre tenants"). Correcao independe da matriz
e nao deveria esperar a onda.

### D7 — `/projects/:id` nao tem guard de perfil (severidade: baixa — decidido)

Rota usa `ProtectedRoute` puro. A protecao do financeiro e a RLS (ADR-0022) mais
condicional de componente. Consistente com a decisao, mas a matriz precisa registrar
que `projeto:ler` para colaborador e "sim, com financeiro vazio" — nao "nao".
Desde a US-0086 (02/12/2026) o colaborador alocado cai numa tela propria, que nem pede o
financeiro: a mesma por "Meus Projetos" e por `/projects/:id`.

### P4 — DECIDIDA em 04/09: gerente edita apenas o projeto que gerencia

O negocio decidiu o escopo restrito. Aplicado em 20260904220000: `projeto:editar` passou a
exigir tambem relacao com o projeto (ser o gerente responsavel, ou ter
`projeto:gerir-qualquer`, que e so-admin). A descricao que a tela ja exibia passou a ser
verdade — antes era a descricao certa com o banco errado.

Impacto medido em producao antes de aplicar: de 174 pares pessoa x projeto que podiam
editar, 147 seguem podendo e 27 deixam de poder, afetando 2 pessoas — uma que gerencia 12
projetos e perde 3, e uma que nao gerencia nenhum e perde os 24. Quem precisar de alcance
amplo recebe `projeto:gerir-qualquer` por excecao, com motivo registrado.

### D8 — UI de custo e mais restritiva que a RLS (severidade: baixa — intencional)

`ProjectCostsTab` esconde o detalhe de mao de obra com
`canSeeLaborBreakdown = isAdmin || project.manager_id === employee?.id`, enquanto a RLS
libera a qualquer gerente do tenant.

→ Aceitavel como UX, mas precisa estar na matriz: sem isso, a proxima historia "corrige"
a tela achando que e bug.

### D9 — PM e papel de projeto, nao perfil (severidade: estrutural)

`can_manage_project` usa `projects.manager_id`; `is_project_team_member` usa
`project_role_allocations` com fallback legado em `project_members` (ADR-0006).
Nenhum dos dois passa por `user_roles`.

→ Se **P2** virar "PM e perfil global", o recorte da onda inteira muda.

### D10 — Reembolso: policies vivas para modulo removido (severidade: baixa)

ADR-0007 removeu reembolsos do produto; nao existe `DROP TABLE`. As policies de
`20260319150000` seguem no ar lendo `employees.is_gerente`, e `20260817230000` registrou
a decisao de nao mexer ("tabela vestigial").

→ Sem linha de reembolso nesta matriz. O debito e remover a tabela.

---

## Decisoes pendentes do negocio

Sem estas respostas, as historias seguintes implementam vocabulario chutado.

| # | Pergunta | Impacto se ficar sem resposta |
|---|---|---|
| **P1** | Os 4 perfis bastam, ou e preciso separar **diretor / comercial / financeiro**? | Define as colunas. Muda o enum `app_role` e toda policy que usa `is_admin_or_manager`. |
| **P2** | **PM** continua papel de projeto (`projects.manager_id`) ou passa a perfil global? | Muda o recorte da onda inteira — **D9**. |
| **P3** | **Gerente ve salario individual** de colega? | **D1**. Se nao, exige projecao por coluna, nao ajuste de policy. |
| **P4** | Confirmar: **gerente le financeiro do portfolio inteiro**, edita so onde e PM? | Confirma ou derruba ADR-0002 + ADR-0022. |
| **P5** | Confirmar o escopo de **RH** = recrutamento + ponto, **fora** de pessoas e folha? E **gerente fora de ponto**? | **D4**, **D5**. Hoje e decisao implicita, nao escrita. |
| **P6** | Confirmar o desvio do PUL-165: `payroll_profiles`, `role_rates` e `financial_settings` legiveis por **gerente** (nao so admin)? | O desvio foi deliberado para nao quebrar telas de gerente. A matriz confirma ou corrige. |

---

## Metodo e limite de confianca

A coluna "predicado vigente" foi reconstruida por **leitura das migrations** — para cada
tabela, a ultima migration que cria ou substitui a policy entre as 349 existentes. Nao
houve consulta ao catalogo do banco.

Isso deixa uma classe de erro em aberto: **policies sobrepostas que se somam por OR**.
Duas migrations distintas podem deixar duas policies ativas na mesma tabela, e a mais
permissiva anula a restritiva sem que a leitura sequencial perceba. Nao e hipotetico —
`20260817230000` documenta exatamente isso em `lead_activity_log` e
`strategy_guardrails`, onde policies `tenant_isolation_*` antigas anulavam as restritivas
e precisaram ser removidas.

Portanto: as celulas desta matriz sao **PROVADAS quanto a intencao da migration** e
**INFERIDAS quanto ao estado efetivo do banco**. Fechar essa lacuna exige rodar contra o
banco alvo, antes de aprovar a matriz:

```sql
-- Policies efetivamente ativas, por tabela sensivel
SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname IN ('public','storage')
ORDER BY tablename, cmd, policyname;

-- Tabelas com mais de uma policy SELECT ativa: candidatas a anulacao por OR
SELECT tablename, count(*) AS policies_select, array_agg(policyname) AS quais
FROM pg_policies
WHERE schemaname = 'public' AND cmd IN ('SELECT','ALL')
GROUP BY tablename
HAVING count(*) > 1
ORDER BY 2 DESC;
```

O resultado da segunda query e o que confirma ou derruba as celulas de leitura desta
matriz. Enquanto ela nao rodar, trate a matriz como a **intencao documentada**, nao como
o comportamento medido.

## Evidencias

| Afirmacao | Classificacao | Fonte |
|---|---|---|
| Enum `app_role` = `admin`, `user`, `manager`, `rh` | PROVADO | `20260121002930`, `20260121005324`, `20260716120000`, `20260717203747` |
| `is_admin_or_manager` = `is_manager_in_tenant` (corpo identico) | PROVADO | `20260331013008` |
| Gerente le linha inteira de `employees` | PROVADO | `20260301031026` + `20260817200000` (linhas 96-99) |
| Financeiro de projeto: leitura = escrita = `is_admin_or_manager` | DECIDIDO | ADR-0022, `20260817220000` |
| Gerente edita apenas projeto onde e PM | DECIDIDO | ADR-0002, `can_manage_project` |
| `curriculos` sem filtro de tenant | PROVADO | `20260817230000`, policy `Recruiters can read curriculos` |
| `employees.system_role` nao aceita `rh` | PROVADO | `20260202231437`, `employees_system_role_check` |
| `is_gerente` vivo em policy de reembolso e trigger de candidatura | PROVADO | `20260319150000`, `20260325130000` |
| 373 checagens de papel em 97 arquivos de `src/` | PROVADO | `grep -rcE 'isAdmin\|isRH\|isManager\|is_gerente\|hasRole'` |
| RLS de ponto concede a `rh`; `manager` fora | PROVADO | `20260716120100`, policies `time_*` |
| RH sem acesso a `employees` e a folha | PROVADO | `20260301031026` (so `admin` + `is_manager_in_tenant`) |
| Necessidade de perfis diretor/comercial/financeiro | PENDENTE | decisao de negocio (**P1**) |


> **Fomento público (29/09/2026, ADR-0042).** `fomento_publico` é referência de dados abertos
> (FINEP e Lei do Bem), igual para todos os tenants: SELECT para qualquer `authenticated`, sem
> policy de escrita, e carga só pela `import_fomento_publico` (executável apenas pelo
> `service_role`). Não é dado de tenant, então não precisa de capacidade. O cruzamento por empresa
> (`prospect_companies.fomento`) segue a RLS da empresa (`prospeccao:ler`/`:editar`). A
> Edge Function `company-watch` roda com service role, só chamada pelo cron, e grava/avisa
> sempre no tenant da própria linha.

> **Meu Kanban (21/10/2026, ADR-0050).** Colunas, cards, tags, preferências
> (`personal_kanban_settings`) e inscrições de push (`push_subscriptions`) são dado do próprio
> funcionário: RLS pelo funcionário do login — nas tabelas novas, pelo par
> `(employee_id, tenant_id)`, o que impede gravar linha em outro tenant. Não é dado de
> gestão, então não precisa de capacidade. As funções do lembrete e do arquivamento são
> revogadas de `anon`/`authenticated`; a Edge Function `notify-personal-kanban-reminders`
> roda com service role, só chamada pelo cron, e grava cada notificação no tenant da própria
> linha.
> **Vínculo com projeto (21/10/2026, adendo do ADR-0050):** o card pessoal pode virar atividade
> de qualquer projeto visível pela RLS de `projects` — mais largo que o `canCreateCard` do board
> (equipe/gerente), por decisão registrada no adendo; o banco aceita porque a policy de
> `project_activity_cards` é do tenant inteiro. O trigger `sync_personal_cards_from_activity`
> é SECURITY DEFINER: escreve só nos cards pessoais vinculados à atividade alterada e no tenant
> dela, sem devolver dado.
