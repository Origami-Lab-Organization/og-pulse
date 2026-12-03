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
| 1 — abas financeiras por `financeiro:ler` | Custos, Financeiro, o olho de ocultar valores e os cartões de valor (indicadores e "Informações Financeiras" da Visão Geral; no planejamento, contrato e parcelas do cabeçalho, a aba Custos e o resultado planejado em R$) aparecem se, e só se, a pessoa tem `financeiro:ler`. Sem ela, a Visão Geral mostra a descrição e a equipe do mês, sem nenhuma leitura do financeiro; `?tab=costs`/`financial` cai na Visão Geral; o formulário esconde a aba Financeiro e a edição não grava valor, condições nem parcelas; todo valor que escapar sai mascarado. Quem só tem `financeiro:ler` abre a tela completa, só leitura (antes caía na tela do membro). Regra em `src/lib/acessoAoProjeto.ts` | `us-0087.acesso-ao-projeto.logica`, `us-0087.telas-seguem-as-capacidades.tela`, `us-0087.cartoes-de-valor.tela`, `project-detail.pm-permissions` (ajustado); e2e `e2e/telas-seguem-as-capacidades.spec.ts` |
| 2 — dados comerciais só para quem lê o financeiro | View `projects_condicoes_comerciais` com `financeiro:ler` no tenant (`20261203130000`, expandir) e SELECT de `authenticated` em `projects` por coluna, sem `success_fee_percent`, `installments_count` e `payment_method` (`20261203131000`, contrair, commit próprio e último). Front: toda leitura de `projects` com `COLUNAS_DO_PROJETO`; `getById` junta as condições da view (nulas para quem não lê); refazer parcelas lê o número gravado pela view. A escrita não muda | `us-0087.condicoes-comerciais` (varredura: `*`, `.select()`, `projects(*)`, as três colunas e coluna nova sem GRANT), `us-0087.condicoes-comerciais.servico`; ensaio `supabase/tests/us-0087-condicoes-comerciais.sql` n1–n8, g1–g6, o1, a1 e catálogo c1–c4 |
| 3 — "Quem pode o quê" vira a referência | Tabela de 13 linhas em `capability-matrix.md` (seção 5), com capacidade, predicado e prova de cada linha; duas divergências registradas (editar dados de projeto concluído só a tela segura; concluir abaixo do orçado é a TD-0032) | `us-0087.quem-pode-o-que.logica` (concluir o planejamento); ensaio US-0087 n9–n11, g7–g8, o2–o4, a2–a5; ensaios US-0085, US-0086 e US-0043 citados linha a linha |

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
| `20261203131000_condicoes_comerciais_fora_do_alcance` | **Não**: o front antigo pede `select('*')` em `projects` (abrir o projeto, lista, busca, projetos do cliente) e `.select()` ao criar, editar e mudar a fase — daria 42501. Vai num deploy **posterior** ao front desta história |

**Ensaio**: `supabase/tests/us-0087-condicoes-comerciais.sql` (as duas migrations coladas, BEGIN … ROLLBACK,
elenco por consulta, exceções só na transação). Rodado num Postgres local (PGlite) com esquema mínimo:
32 de 32. Falta rodar em produção.
