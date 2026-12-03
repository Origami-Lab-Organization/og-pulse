# ADR 0060: O Ganho cria o projeto, com o financeiro, numa função só do banco

- Status: aceito (implementado na US-0093, migration 20261203190000, 03/12/2026)
- Data: 2026-12-03
- Decisores: Victor Couto (produto); Origami Lab

## Contexto

A US-0093 faz o Ganho criar o projeto num passo só. Esse passo aceita o orçamento, marca o Ganho e
cria o projeto em Planejamento com tudo o que o orçamento vendeu:

- valor do contrato e parcelas, com as datas confirmadas pelo comercial;
- CNPJ de faturamento;
- serviço, modelo e forma de receita;
- papéis com tarifa, teto e piso;
- custos e comissões;
- os contatos da Oportunidade como stakeholders.

Os dados financeiros herdados ficam travados (decisões do Victor, 03/12/2026).

Hoje o projeto é gravado pelo front, em várias chamadas sem transação (`useCloseBusinessDeal`,
`projectService`). Cada escrita passa pela RLS de quem clica:

- `projects` pede `projeto:editar`;
- `project_financials`, as parcelas e os custos pedem `financeiro:editar` e `can_manage_project`,
  desde a US-0085.

Quem registra o Ganho é o comercial (`prospeccao:editar`), que em geral não tem essas capacidades.
Com isso, a criação pelo comercial falharia no financeiro. Quando um GP diferente é escolhido sem
`projeto:gerir-qualquer`, as parcelas, os custos e os cargos falhariam em silêncio. Uma falha no
meio deixa um projeto pela metade.

Alternativas consideradas:

1. **Dar ao comercial `financeiro:editar` e `projeto:editar`.** Abre a escrita de todo projeto
   para o comercial, além do que nasce do Ganho dele.
2. **Manter as chamadas no front e exigir que um GP crie o projeto.** Volta aos dois passos, que o
   Victor recusou na decisão 1 da US-0093.
3. **Uma função `SECURITY DEFINER` que faz o Ganho inteiro numa transação.** A função confere o
   tenant e a capacidade do Ganho, e grava o projeto e o financeiro como o banco, não como quem
   clicou.

## Decisão

Opção 3. Uma função do banco registra o Ganho e cria o projeto numa transação: ou grava tudo, ou
nada.

- **Quem chama.** A capacidade de quem chama é a do Ganho (`prospeccao:editar`), conferida dentro
  da função, junto com `assert_tenant_access` (ADR-0021). A Oportunidade precisa estar em Proposta
  com o orçamento escolhido Enviado, pelas regras da US-0092.
- **O que ela escreve.** Só o projeto que nasce desse Ganho: o projeto, o valor do contrato, as
  parcelas, os papéis, os custos, as comissões, os stakeholders e o CNPJ de faturamento. Não dá ao
  comercial escrita em nenhum outro projeto. A RLS das tabelas não muda.
- **Os mesmos caminhos.** A tela e o MCP (`mark_contact_won`) chamam a mesma função (TD-0022).
- **A trava.** Depois do Ganho, gatilhos recusam com PU001 a mudança, por usuário, de:
  - valor do contrato;
  - valor e quantidade das parcelas;
  - forma de receita;
  - tarifa, teto e piso;
  - custos e comissões herdados.

  A trava deixa passar:
  - o aditivo (US-0064);
  - a mudança de datas da parcela pelo GP ou pelo financeiro, com registro de quem mudou;
  - a baixa da parcela (NF emitida, recebida);
  - a edição dos papéis pelo GP, em qualquer fase.
- **A função recriada.** Toda função recriada parte da versão em produção
  (`pg_get_functiondef`).

### Como ficou na implementação (03/12/2026)

- **Duas funções, uma transação.** `registrar_ganho_com_projeto` é `SECURITY INVOKER`: registra o
  Ganho como a pessoa (`mark_prospect_won`, sem mudança), para os gatilhos "só da pessoa" da US-0092
  (`WHEN current_user IN (authenticated, anon)`) continuarem valendo — dentro de uma definer eles
  seriam pulados. Em seguida chama `criar_projeto_do_ganho` (`SECURITY DEFINER`, `SET search_path =
  ''`, `assert_tenant_access`, `prospeccao:editar` conferida dentro), que grava o projeto. A chamada
  é uma só: qualquer recusa desfaz o Ganho e o projeto.
- **A origem marca a trava.** `projects.nasceu_do_ganho` só é verdadeiro no projeto criado pela
  função; os projetos de antes e os do "Criar projeto" antigo não têm trava. As travas valem só para
  a escrita da pessoa (`authenticated`/`anon`): o aditivo, a conciliação, a função do Ganho e a
  cascata da exclusão passam. O contrato e as tarifas herdados ficam em `project_contrato` e
  `project_tarifas_da_hora`, sem policy de escrita: a própria RLS é a trava.
- **CNPJ de faturamento.** No projeto (`cnpj_de_faturamento`, confirmado por quem e quando). Sem
  confirmação, pendência no sino e a NF não sai (`trg_project_installments_nf_exige_cnpj`). A
  conciliação casa por ele (`conta_azul_reconcile_receivables` e
  `conta_azul_revenue_outside_projects`, recriadas da versão de produção).
- **Janela do deploy.** `mark_prospect_won` não muda: o front antigo continua registrando o Ganho
  sem projeto, e esse Ganho ganha o projeto depois por `criar_projeto_do_ganho` (tela: "Criar
  projeto" da ficha; chat: `create_project_from_win`). O "Criar projeto do ganho" antigo continua
  gravando, sem a origem e sem a trava; fica só para os Ganhos sem orçamento.
- **Prova.** Ensaio em produção, BEGIN…ROLLBACK, 59 de 59
  (`supabase/tests/us-0093-ganho-cria-o-projeto.sql`), com o rollback colado no fim.

## Consequências

- **Benefícios:**
  - todo Ganho tem orçamento Aceito e projeto;
  - não existe mais projeto pela metade;
  - o comercial fecha o negócio sem depender de outra pessoa;
  - o financeiro vendido não muda sem aditivo.
- **Custos:**
  - mais uma função definer, que precisa do guard de tenant e de testes de acesso negado;
  - o diálogo "Criar projeto do ganho" e o `useCloseBusinessDeal` saem. O modo sem orçamento fica
    só para os 2 Ganhos antigos (US-0092, decisão 7).
- **Riscos:**
  - uma escrita definer mal guardada grava em outro tenant. Mitigação: `assert_tenant_access` e o
    ensaio com tenant trocado.
  - a trava barrar fluxos legítimos, como a baixa de parcela ou o aditivo. Mitigação: ensaio de
    cada exceção.
  - o front antigo, durante o deploy, ainda oferecer "Criar projeto" com as chamadas antigas.
    Mitigação: expandir e contrair (ADR-0026).
- **Como reverter:** remover a função e os gatilhos da trava pelo rollback da migration. O front
  volta ao "Criar projeto" em dois passos.

## Evidências

- `.harness/prd/stories/4-em-desenvolvimento/01-US-0093-comercial-ganho-cria-o-projeto-com-tudo-herdado.md`
- Levantamento de 03/12/2026 (Contexto da US-0093): `useCloseBusinessDeal.ts`, `projectService.ts`,
  `20261203100000_escrita_do_projeto_so_de_quem_gere.sql`.
- ADR-0021, ADR-0024, ADR-0026, ADR-0027, ADR-0037, TD-0022.
