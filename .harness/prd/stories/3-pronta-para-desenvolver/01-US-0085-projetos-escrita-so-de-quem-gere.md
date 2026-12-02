# US-0085 — Custos, parcelas, horas e exclusão do projeto só por quem pode

- **Status:** Pronta para desenvolver
- **Tipo:** bug (correção de permissão)
- **Prontidão:** PRONTA
- **Épico:** Correções (prioridade, antes da visão do membro)
- **Prioridade:** 1
- **Aprovada por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0086, US-0087, ADR-0002, ADR-0022, ADR-0027, `capability-matrix.md`

## Descrição

**Como** dono da conta,
**quero** que só o GP do projeto (ou o admin) mexa no financeiro e na equipe de um projeto, e que
só o admin exclua projeto,
**para** um gerente não alterar, pela API, o financeiro de um projeto que não gerencia.

### Contexto (comparativo de 02/12/2026, pelas migrations)

A tela já esconde essas ações, mas o banco deixa passar:

- **Custos, parcelas, comissões, fornecedores e materiais do projeto:** as policies de escrita exigem
  só `financeiro:editar`, sem relação com o projeto (`20260902230000`, linhas 27-53, 87-113,
  136-169). Pela API, um Gerente grava no financeiro de qualquer projeto. A matriz de capacidades
  já diz "PM" para o Gerente; a policy não confere.
- **Lançamento de horas:** além da policy da própria pessoa (exige estar alocada), há uma policy que
  deixa quem tem `financeiro:editar` inserir em qualquer projeto (`20260902230000:346-350`).
- **Excluir projeto:** a RLS de DELETE em `projects` é `projeto:editar` com `can_manage_project`
  (`20260904220000:152-156`): o GP exclui pela API, embora a tela mostre "Excluir" só ao admin.
  E o diálogo exclui mesmo com lançamentos, bastando uma justificativa; "Arquivar" não funciona
  (`ProjectRemoveDialog.tsx:19-26, 45, 58`).

## Critérios de aceite

**Cenário 1: financeiro do projeto só de quem gere**

- **Dado** um Gerente que não é o GP do projeto X;
- **Quando** tenta gravar custo, parcela, comissão, fornecedor ou material do projeto X pela API;
- **Então** o banco recusa;
- **E** o GP do projeto X (com `financeiro:editar`) e o admin continuam gravando.

**Cenário 2: horas só de quem está alocado**

- **Dado** uma pessoa que não está alocada no projeto X;
- **Quando** tenta lançar horas no projeto X pela API;
- **Então** o banco recusa, mesmo com `financeiro:editar`;
- **E** quem gere o projeto continua lançando e corrigindo horas da equipe dele, como hoje pela tela
  de alocação e aprovação (confirmar no desenvolvimento qual caminho a tela usa e mantê-lo).

**Cenário 3: excluir só o admin, e só sem lançamentos**

- **Dado** um projeto;
- **Então** só o admin vê e consegue "Excluir" (tela e banco);
- **E** com algum lançamento (horas, custos ou parcelas recebidas), o diálogo não exclui: oferece
  "Arquivar";
- **E** o projeto arquivado sai do portfólio e das listas de lançamento, sem perder histórico;
- **E** sem lançamento, o admin exclui com a justificativa, como hoje.

**Cenário 4: nada muda para quem já podia**

- **Dado** o GP do projeto e o admin;
- **Então** tudo o que faziam pela tela continua funcionando.

## Contexto técnico

- Policies a mudar: escrita de `project_financials` (onde está o valor do contrato),
  `project_costs`, `project_cost_months`, `project_installments`, `project_commissions`,
  `project_member_months`, `project_subscriptions`, fornecedores (`project_suppliers`,
  `project_supplier_months`, `project_supplier_actuals`) e materiais do projeto
  (`financeiro:editar` **e** `can_manage_project`); INSERT de
  `project_timesheets` por `financeiro:editar`; DELETE de `projects` (admin: confirmar a capacidade,
  hoje a tela usa `pessoa:editar-papel` e o código tem `projeto:gerir-qualquer`).
- Arquivar: conferir se `projects` já tem coluna de arquivado ou status; o diálogo recebe `onArchive`
  e não usa.
- Migration nova, com ensaio em produção dentro de BEGIN…ROLLBACK impersonando GP, Gerente de
  outro projeto e admin. Atualizar `capability-matrix.md`.
- **Provas:** teste de banco (ensaio) recusando Gerente de outro projeto nas três frentes; testes de
  tela do diálogo de excluir/arquivar.
