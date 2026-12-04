# US-0087 — As telas do projeto seguem as capacidades do banco

- **Status:** Em desenvolvimento
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Portfólio de projetos
- **Prioridade:** 4
- **Aprovada por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0085, US-0086, US-0043, TD-0032; protótipo "Quem pode o quê" (decisão de
  23/11/2026)

## Descrição

**Como** dono da conta,
**quero** que cada tela do projeto mostre o que a capacidade da pessoa permite, igual ao banco,
**para** ninguém ver um dado que não deveria nem um botão que o banco recusa.

### Contexto (comparativo de 02/12/2026)

- As abas Custos e Financeiro aparecem por `pessoa:editar-papel` ou `projeto:editar`
  (`ProjectDetail.tsx:105-109, 396-406`), mas a RLS do financeiro usa `financeiro:ler`.
- `projects` é legível pela empresa inteira e traz `success_fee_percent`, `installments_count` e
  `payment_method` (o valor do contrato já fica em `project_financials`, protegido). **Decisão de
  02/12/2026:** esses dados comerciais só para quem lê o financeiro.
- Já está certo: membro sem portfólio; aprovar abaixo do orçado só o admin; metas do portfólio por
  `configuracao:editar`; editar os dados do projeto só o GP ou o admin.
- Decidir renovação, concluir com os três entregáveis e reabrir vêm com a US-0043. A guarda no
  banco de "concluir o planejamento só dentro do orçado" fica com a TD-0032 (antes de lançar).

## Critérios de aceite

**Cenário 1: abas financeiras por `financeiro:ler`**

- **Dado** uma pessoa com acesso ao projeto;
- **Então** as abas Custos e Financeiro, o botão de ocultar valores e os cartões de valor aparecem
  se, e só se, ela tem `financeiro:ler`.

**Cenário 2: dados comerciais do projeto só para quem lê o financeiro**

- **Dado** uma pessoa sem `financeiro:ler`;
- **Então** ela não lê, na tela nem pela API, a taxa de sucesso, o número de parcelas e a forma de
  pagamento do projeto;
- **E** quem tem `financeiro:ler` continua lendo.

**Cenário 3: a tabela "Quem pode o quê" vira a referência**

- **Então** `capability-matrix.md` ganha a tabela do protótipo, com a capacidade e o predicado de
  cada linha, e cada linha aponta a prova (teste ou ensaio).

## Contexto técnico

- Dados comerciais em `projects`: a RLS é por linha; para esconder colunas, mover para
  `project_financials` (já protegido por `financeiro:ler`) ou expor por view. Conferir quem lê essas
  colunas hoje (portfólio, Meus Projetos, MCP, relatórios) antes de mover. Migration com ensaio.
- **Provas:** testes de tela por capacidade; ensaio em produção impersonando pessoa sem
  `financeiro:ler`.

## Implementação

Branch `feat/us-0087-telas-seguem-as-capacidades` (da US-0086 com a US-0085 mesclada). ADR-0059,
revisão de 02/12/2026 (condições comerciais por coluna).

| Cenário | O que entrou | Prova |
|---|---|---|
| 1 — abas financeiras por `financeiro:ler` | Custos, Financeiro, o olho de ocultar valores e os cartões de valor (indicadores e "Informações Financeiras" da Visão Geral; no planejamento, contrato e parcelas do cabeçalho, a aba Custos e o resultado planejado em R$) aparecem se, e só se, a pessoa tem `financeiro:ler`. Sem ela, a Visão Geral mostra o encerramento da US-0043 (o GP decide a renovação e entrega os resultados com ou sem valores), a descrição, as pendências que não mostram valor (fase e encerramento; parcela vencida e margem ficam de fora) e a equipe do mês, sem nenhuma leitura do financeiro; `?tab=costs`/`financial` cai na Visão Geral; o formulário esconde a aba Financeiro e a edição não grava valor, condições nem parcelas; todo valor que escapar sai mascarado. Quem só tem `financeiro:ler` abre a tela completa, só leitura (antes caía na tela do membro). Regra em `src/lib/acessoAoProjeto.ts` | `us-0087.acesso-ao-projeto.logica`, `us-0087.telas-seguem-as-capacidades.tela`, `us-0087.cartoes-de-valor.tela`, `project-detail.pm-permissions` (ajustado); e2e `e2e/telas-seguem-as-capacidades.spec.ts` |
| 2 — dados comerciais só para quem lê o financeiro | View `projects_condicoes_comerciais` com `financeiro:ler` no tenant (`20261203130000`, expandir) e SELECT de `authenticated` em `projects` por coluna, sem `success_fee_percent`, `installments_count` e `payment_method` (contração `20261204110500`, escrita como `20261203131000`; PR próprio, depois do front). Front: toda leitura de `projects` com `COLUNAS_DO_PROJETO`; `getById` junta as condições da view (nulas para quem não lê); refazer parcelas lê o número gravado pela view. A escrita não muda | `us-0087.condicoes-comerciais` (varredura: `*`, `.select()`, `projects(*)`, as três colunas e coluna nova sem GRANT), `us-0087.condicoes-comerciais.servico`; ensaio `supabase/tests/us-0087-condicoes-comerciais.sql` n1–n8, g1–g6, o1, a1 e catálogo c1–c4 |
| Decisão 1 — quem lê o financeiro sem gerir (Victor Couto, 02/12/2026) | Tela completa, só leitura (como já entrou no cenário 1). E o financeiro, que controla a conta corrente, registra no projeto quando o cliente pagou: com `financeiro:editar` e `conciliacao:receber`, sem gerir o projeto, na aba Financeiro vê "Marcar NF emitida", "Registrar recebimento" e editar NF e datas (o UPDATE da parcela, policy da US-0085); não cria, não gera, não apaga parcela, não muda valor nem vencimento e não edita os outros dados do projeto. Gerir parcelas passou a pedir também `financeiro:editar`, a pergunta da policy. Regra `acessoAsParcelas` em `src/lib/acessoAoProjeto.ts` | `us-0087.parcelas-do-financeiro.tela`, `us-0087.telas-seguem-as-capacidades.tela`, `us-0087.acesso-ao-projeto.logica`; e2e `telas-seguem-as-capacidades.spec.ts` (a Carla registra o recebimento do Compete Minas); ensaio US-0085 (registro pelo financeiro) |
| Decisão 2 — planejar exige `financeiro:ler` (Victor Couto, 02/12/2026) | Sem a capacidade, o GP não conclui o planejamento nem pede a aprovação: a tela desabilita o concluir (`ctaDoPlanejamento`, sem texto novo) e o banco recusa os dois caminhos — gatilho `trg_projects_planejamento_exige_financeiro` em `projects` (sair do Planejamento, PU001; cancelar e escrita sem usuário passam) e a policy de pedir aprovação com `financeiro:ler` (`20261203130500`, entre a expansão e a contração). A aprovação abaixo do orçado no banco segue a TD-0032 | `us-0087.planejar-exige-financeiro.tela`, `us-0087.acesso-ao-projeto.logica`; ensaio US-0087 p1–p4 |
| Decisão 3 — projeto concluído editado pela API (Victor Couto, 02/12/2026) | Registrado como **TD-0037** em `.harness/tech-debt/log.md` e apontado na tabela "Quem pode o quê": só a tela impede o GP de editar os dados do concluído; a policy de UPDATE de `projects` não olha a fase | — (dívida aberta) |
| Decisão 5 — dia de vencimento e data da 1ª nota (Victor Couto, 02/12/2026) | Aceito: somem do formulário para quem não tem `financeiro:ler`, porque estão na aba Financeiro dele, e a edição não os grava (`semCamposFinanceiros`) | `us-0087.acesso-ao-projeto.logica`, `us-0087.telas-seguem-as-capacidades.tela` |
| 3 — "Quem pode o quê" vira a referência | Tabela de 14 linhas em `capability-matrix.md` (seção 5; a 14ª é o registro da parcela pelo financeiro), com capacidade, predicado e prova de cada linha; as duas divergências ficam como TD-0037 (editar dados de projeto concluído) e TD-0032 (concluir abaixo do orçado) | `us-0087.quem-pode-o-que.logica` (concluir o planejamento); ensaio US-0087 n9–n11, g7–g8, o2–o4, a2–a5; ensaios US-0085, US-0086 e US-0043 citados linha a linha |

**Ensaio em produção** (`supabase/tests/us-0087-condicoes-comerciais.sql`, as duas migrations dentro de
BEGIN…ROLLBACK, rodado em 02/12/2026): 32 de 32 casos passaram, inclusive o catálogo de produção (nenhuma
função invoker, view ou policy lê as três colunas).

**Decisão sobre as colunas comerciais.** Mesmo padrão da US-0086 (privilégio por coluna + view), e não
mover para `project_financials`: mover mudaria a escrita (de `projeto:editar` para `financeiro:editar`,
no formulário, no fechamento da Oportunidade, em `aplicar_aditivo` e no `seed-demo-tenant`) e a
contração seria `DROP COLUMN`. O custo assumido — `projects` sem `select('*')` e coluna nova com GRANT
— está na revisão da ADR-0059, com a varredura que o segura.

**Migrations e o front em produção**

| Migration | Compatível com o front de hoje? |
|---|---|
| `20261203130000_condicoes_comerciais_por_view` | Sim: só acrescenta a view |
| `20261203130500_planejar_exige_financeiro_ler` | Sim: quem tem `financeiro:ler` (todo Gerente e admin) conclui e pede aprovação como hoje; para quem não tem, o banco recusa com a frase do PU001 |
| `20261204110500_condicoes_comerciais_fora_do_alcance` (escrita como `20261203131000`) | **Não**: o front antigo pede `select('*')` em `projects` (abrir o projeto, lista, busca, projetos do cliente) e `.select()` ao criar, editar e mudar a fase — daria 42501. Vai num deploy **posterior** ao front desta história |

**Ensaio**: `supabase/tests/us-0087-condicoes-comerciais.sql` (as três migrations coladas, BEGIN … ROLLBACK,
elenco por consulta, exceções só na transação). Com a `20261203130500` e os casos p1–p4 (decisão 2), 36
casos; no Postgres local (PGlite) com esquema mínimo, 36 de 36, e p1–p2 falham sem a migration nova.
Rodada em produção em 03/12/2026, com as três migrations (130000, 130500 e 131000) no BEGIN…ROLLBACK:
36 de 36 casos passaram, inclusive p1 (concluir sem `financeiro:ler`, PU001) e p2 (pedir aprovação
sem a capacidade, 42501).

**Entrega em dois PRs** (03/12/2026). O primeiro leva o front e a expansão (130000 e 130500) e mescla
depois da US-0043 e da expansão da US-0086, nessa ordem de versão. A contração (131000) vai num PR
posterior, junto da contração da US-0086 (122000), depois que o front desta história estiver no ar.
Ensaio da expansão em produção, 03/12/2026, sem a 131000: 29 de 29 casos da expansão passam; os 7
que dependem da contração (c1, n1–n4, g3 e g6) dão o resultado de hoje, como esperado.

**Contração** (04/12/2026, branch `feat/contracao-us-0086-0087`, junto da contração da US-0086). O front
desta história está no ar desde o PR #169.

- **Número novo.** A `20261203131000` nunca foi aplicada e entra como
  `20261204110500_condicoes_comerciais_fora_do_alcance` (rollback com o mesmo número), depois da última de
  produção (`20261204100000`) e da contração da US-0086 (`20261204110000`). Mesmo conteúdo.
- **O que revoga.** De `anon` e `authenticated`, o SELECT da tabela `projects` inteira; `authenticated`
  recebe de volta o SELECT por coluna de todas menos `success_fee_percent`, `installments_count` e
  `payment_method`, com a lista do catálogo — inclusive as sete que as US-0093 e US-0095 criaram já com
  `GRANT SELECT (coluna)` (`nasceu_do_ganho`, `forma_de_receita`, `cnpj_de_faturamento*`,
  `cancelamento_desfeito_*`). A escrita não muda.
- **Inventário refeito contra o código e o banco de 04/12** (depois das US-0088 a 0095). Front, MCPs e
  Edge Functions da sessão: toda leitura de `projects` lista colunas — `COLUNAS_DO_PROJETO` (já com as
  colunas das US-0093 e US-0095, conferida contra o catálogo de produção: todas menos as três),
  `COLUNAS_DO_PROJETO_PARA_O_MEMBRO`, `colunasDoPortfolio` (US-0089/0094/0095) e as listas literais; nenhum
  `projects(*)`, nenhuma das três pedida na tabela; os `count` com `select('*', { head: true })` são de
  outras tabelas. Banco: das funções invoker que a API ou um gatilho executam, nenhuma lê as três, nem
  `projects%ROWTYPE` ou `select *` de `projects`; `registrar_ganho_com_projeto` (invoker) chama
  `criar_projeto_do_ganho` (definer), e as auxiliares `_ganho_insere_projeto` (grava as três) e
  `_ganho_confere_oportunidade` (lê `prospect_id`) só rodam dentro dela; `cancelar_projeto`,
  `desfazer_cancelamento_do_projeto`, `fixar_linha_de_base` e o gatilho da linha de base são definer;
  `planejamento_completo` e `projeto_sem_orcamento` leem só colunas legíveis; os gatilhos invoker de
  outras tabelas (`set_stakeholder_client`, `project_emails_guard`, `nf_exige_cnpj_de_faturamento` etc.)
  leem `tenant_id`, `client_id`, `nasceu_do_ganho` e `cnpj_de_faturamento_confirmado_em`. Nenhuma view
  `security_invoker`, nenhuma policy cita as três. **Nada a corrigir.**
- **Varredura** (`us-0087.condicoes-comerciais`): a guarda de coluna nova sem GRANT passa a contar a partir
  da `20261204110500`, e a leitura e o embed também nas Edge Functions da sessão.
- **Ensaio em produção** (`supabase/tests/contracao-us-0086-0087.sql`, as duas contrações e os dois
  rollbacks no BEGIN…ROLLBACK), 04/12/2026: **112 de 112**. Desta história: catálogo k1, k2, k4–k8;
  n1–n11, g1–g8, o1–o4, a1–a5 e p1–p4 do ensaio de 03/12, com a lista de colunas do front de hoje; e os
  caminhos novos como `authenticated` depois da revogação — abrir o projeto (`COLUNAS_DO_PROJETO` com o
  valor do contrato), a lista do Portfólio com e sem valores, editar com `.select(colunas)` (o `RETURNING *`
  antigo dá 42501); o comercial sem `projeto:editar` registra o Ganho que cria o projeto
  (`registrar_ganho_com_projeto`) e o GP o abre e lê as condições pela view; concluir o planejamento com e
  sem orçamento (a linha de base fica fixada, o GP a lê, fixar de novo dá PU001); o GP cancela
  (`cancelar_projeto`), o Colaborador lê a marca e a aba Cancelados, o admin desfaz; o rollback devolve as
  três à tabela e tira os comentários. Sem as migrations, só os 19 casos que dependem delas mudam.

**Fora do escopo.** O Portfólio e as Análises mostram R$ 0 para quem tem `portfolio:ler` sem
`financeiro:ler` (o banco não entrega o valor). Vai para uma história própria (decisão 4, Victor Couto,
02/12/2026).
