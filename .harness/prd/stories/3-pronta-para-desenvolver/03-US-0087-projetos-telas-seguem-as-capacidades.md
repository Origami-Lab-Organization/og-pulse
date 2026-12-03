# US-0087 — As telas do projeto seguem as capacidades do banco

- **Status:** Pronta para desenvolver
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
  `project_financials` (já protegido por `financeiro:ler`) ou expor por view. Conferir quem lê e
  quem ESCREVE essas colunas hoje (portfólio, Meus Projetos, MCP, relatórios, formulário do
  projeto e `aplicar_aditivo` em `20261130160000`, que soma `installments_count`) antes de mover.
  Migration com ensaio.
- **Provas:** testes de tela por capacidade; ensaio em produção impersonando pessoa sem
  `financeiro:ler`.
