# US-0093 — O Ganho cria o projeto, com o CNPJ de faturamento e tudo herdado do orçamento

- **Status:** Em desenvolvimento
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Comercial
- **Pipe:** Projetos (e Fomento para clientes)
- **Épico:** Do Pipeline ao projeto (épico 4 de 25/11, item 4.2, parte b)
- **Prioridade:** 9
- **Aprovada por / em:** Victor Couto, 03/12/2026 (começou em 03/12/2026, depois da US-0091 e da US-0092 conferidas na 8080)
- **Relacionadas:** US-0091, US-0092, US-0045, US-0050, US-0058 a US-0064, US-0076, ADR-0060, ADR-0017, ADR-0024, ADR-0037, ADR-0044

## Descrição

**Como** pessoa do comercial,
**quero** que o Ganho crie o projeto já com o CNPJ de faturamento e tudo o que foi vendido no
orçamento,
**para** o GP receber o projeto pronto para planejar, sem redigitar nada, e o financeiro faturar
para o CNPJ certo.

### Contexto

Levantamento de 03/12/2026, no main:

- Ganho e projeto são dois passos. Registrar o Ganho (`mark_prospect_won`) não cria o projeto.
  "Criar projeto" é uma oferta, logo depois ou pela ficha, e só para quem tem `projeto:editar`. Por
  isso há Ganho sem projeto e orçamento que fica sem aceite.
- O projeto é gravado pelo front, em várias chamadas sem transação. Quando a parcela, o custo ou o
  cargo falham, o erro fica só no console.
- O projeto herda do orçamento o título, o cliente, os cargos com as horas, os fornecedores, os
  materiais e as datas. **Não herda:**
  - o serviço e o modelo;
  - a forma de receita e o tipo do projeto (abre sempre em escopo fechado);
  - a tarifa, o teto, o piso e o "ao bater o teto";
  - a categoria do custo (viagem e outros viram material);
  - as comissões por beneficiário e por indicação;
  - os contatos da Oportunidade.
- O valor do contrato prioriza o valor digitado no Ganho, não o total do orçamento. As parcelas são
  refeitas no diálogo, em partes iguais, e podem divergir do orçamento.
- Não existe CNPJ de faturamento. A conciliação com o Conta Azul aceita qualquer CNPJ da matriz ou
  das filiais do cliente.

A US-0092 faz do Ganho o aceite do orçamento enviado. Esta história faz o Ganho criar também o
projeto, no mesmo passo.

### Escopo

- **Inclui:**
  - o diálogo do Ganho, que confirma valores, datas das parcelas e datas de emissão das NF, recebe
    o CNPJ de faturamento e o GP, e cria o projeto;
  - a herança completa do orçamento aceito;
  - a trava dos dados financeiros herdados;
  - os cargos que o GP pode editar no planejamento;
  - os contatos da Oportunidade como stakeholders do projeto.
- **Não inclui:**
  - o alerta do teto de horas (5.3);
  - a situação única do projeto (5.1);
  - o de-para dos ativos (5.2);
  - o quadro de Fomento (épico 6);
  - os 2 Ganhos antigos sem orçamento e sem projeto, que continuam com o caminho antigo
    (decisão 7 da US-0092).

## Critérios de aceite

**Cenário 1: o Ganho cria o projeto num passo só**

- **Dado** uma Oportunidade em Proposta com o orçamento Enviado;
- **Quando** a pessoa do comercial registra o Ganho, confirma o que o diálogo pede e conclui;
- **Então** o orçamento é aceito, a Oportunidade vai para Ganho e o projeto nasce em Planejamento,
  com o GP escolhido;
- **E** se qualquer parte falha, nada é gravado, e a pessoa vê o motivo;
- **E** fechar o diálogo antes de concluir não grava nada.

**Cenário 2: o comercial confirma os valores e as datas, e informa o CNPJ**

- **Dado** o diálogo do Ganho aberto;
- **Quando** a pessoa revisa o que veio do orçamento;
- **Então** ela vê o valor do contrato e as parcelas do orçamento, cada parcela com a data de
  vencimento e a data de emissão da NF, e confirma esses dados;
- **E** o CNPJ de faturamento já vem com o da matriz do cliente; a pessoa confirma ou informa
  outro, que o sistema confere (dígitos verificadores);
- **E** o valor de cada parcela e o valor do contrato são os do orçamento e não se digitam.

**Cenário 3: o projeto herda tudo o que foi vendido**

- **Dado** o projeto criado pelo Ganho;
- **Quando** o GP abre o projeto;
- **Então** o projeto traz, do orçamento aceito:
  - o cliente e o CNPJ de faturamento;
  - o serviço e o modelo do catálogo;
  - a forma de receita, que dá o tipo do projeto;
  - o valor do contrato e as parcelas confirmadas no Ganho;
  - os cargos com as horas por mês, com a tarifa, o teto, o piso e o "ao bater o teto" quando o
    orçamento é por hora;
  - os custos com a categoria do orçamento;
  - as comissões por beneficiário e a comissão por indicação;
  - as datas de início e fim;
- **E** os contatos da Oportunidade aparecem como stakeholders do projeto (ADR-0037).

**Cenário 4: os dados financeiros ficam travados**

- **Dado** um projeto criado pelo Ganho;
- **Quando** alguém tenta mudar o valor do contrato, as parcelas, a forma de receita, a tarifa, os
  custos ou as comissões no projeto;
- **Então** o projeto não deixa, nem a tela, nem o banco;
- **E** a mudança acontece por aditivo (US-0064).

**Cenário 5: o GP forma a equipe no planejamento**

- **Dado** um projeto em Planejamento, criado pelo Ganho;
- **Quando** o GP monta a equipe olhando a disponibilidade das pessoas;
- **Então** ele pode editar os papéis que vieram do orçamento, em qualquer fase do projeto: trocar o cargo, dividir ou juntar
  papéis, mudar as horas por mês e escolher a pessoa;
- **E** o planejamento mostra o orçado × o planejado, como já mostra hoje.

**Cenário 6: Ganho sem o CNPJ confirmado**

- **Dado** que o cliente ainda não informou o CNPJ de faturamento;
- **Quando** a pessoa registra o Ganho sem confirmar o CNPJ;
- **Então** o Ganho e o projeto nascem normalmente;
- **E** o projeto mostra a pendência "CNPJ de faturamento" no sino até alguém informar;
- **E** a primeira NF não é emitida sem o CNPJ.

**Cenário 7: as datas das parcelas mudam; os valores não**

- **Dado** um projeto criado pelo Ganho;
- **Quando** o cliente adia uma NF e o GP ou o financeiro mudam a data de vencimento ou a data de
  emissão da NF de uma parcela;
- **Então** a data muda e fica registrado quem mudou e quando;
- **E** o valor e a quantidade das parcelas continuam só por aditivo.

**Cenário 8: Ganho pelo chat**

- **Dado** uma Oportunidade em Proposta;
- **Quando** a pessoa registra o Ganho pelo chat (`mark_contact_won`);
- **Então** o chat pede o GP, o CNPJ (ou deixa pendente) e a confirmação das parcelas antes de
  registrar;
- **E** o banco aplica a mesma regra da tela, na mesma função.

**Cenário 9: a conciliação usa o CNPJ de faturamento**

- **Dado** um projeto com CNPJ de faturamento;
- **Quando** a conciliação com o Conta Azul procura os recebimentos do projeto;
- **Então** ela casa pelo CNPJ de faturamento do projeto.

## Decisões (Victor Couto, 03/12/2026)

1. O Ganho cria o projeto, num passo só: aceita o orçamento, marca o Ganho e cria o projeto em
   Planejamento. O diálogo pede o GP.
2. O CNPJ de faturamento é informado pelo comercial no Ganho, junto com a confirmação dos valores,
   das datas das parcelas e das datas de emissão das NF.
3. Os dados financeiros herdados ficam travados. Os papéis podem ser editados pelo GP durante o
   planejamento, porque ele precisa saber a disponibilidade das pessoas para formar a equipe.
4. Uma história só, com os cenários acima ("siga as respostas anteriores").
5. O Ganho entra sem o CNPJ confirmado: o CNPJ vem com o da matriz, e sem confirmação fica a
   pendência no sino até alguém informar; a primeira NF não sai sem ele.
6. Depois do Ganho, as datas de vencimento e de emissão da NF mudam no projeto (GP ou financeiro,
   com registro de quem mudou); valor e quantidade de parcelas só por aditivo.
7. O Ganho pelo chat também cria o projeto, com as mesmas perguntas e a mesma função do banco.
8. O GP edita os papéis herdados em qualquer fase; o orçado × planejado mostra a diferença.

## Pontos em aberto

### Decisões pendentes

- Nenhuma: as quatro foram decididas pelo Victor em 03/12/2026 (decisões 5 a 8).

### Hipóteses para validar

- Quem registra o Ganho (`prospeccao:editar`) cria o projeto inteiro, inclusive o financeiro,
  mesmo sem `financeiro:editar` nem `projeto:editar`. Para isso o banco cria tudo numa função só,
  com as conferências de tenant e de capacidade do Ganho (ADR-0021). É uma mudança de quem escreve
  o financeiro do projeto: registrar em ADR antes do código.

### Provocações para produto

- Um orçamento com várias formas de receita (fixo + percentual) gera um tipo de projeto só?
  Impacto possível: o tipo do projeto deixa de ser um campo único e passa a ser lido das formas do
  orçamento.
- O cliente pede para faturar parte do contrato em outro CNPJ (outra filial). Impacto possível: o
  CNPJ por projeto não basta, e ele passa para a parcela.

## Contexto técnico

- **Objetivo observável:** um Ganho = um orçamento Aceito + um projeto em Planejamento com o
  CNPJ, o GP e tudo do orçamento, gravados numa transação.
- **Termos do domínio:** Ganho, Proposta, orçamento Aceito, CNPJ de faturamento, aditivo, papéis
  (cargos do orçamento na alocação).
- **Comportamento atual:** PROVADO pelo levantamento de 03/12/2026 (Contexto acima). Telas:
  `ProspectWonDialog.tsx`, `ProspectProjectDialog.tsx`, `CloseBusinessDialog.tsx`; gravação em
  `useCloseBusinessDeal.ts` e `projectService.ts`; Ganho em `mark_prospect_won` (20260928200000).
- **Comportamento esperado:**
  - uma função do banco que aceita o orçamento, marca o Ganho e cria o projeto, as parcelas, os
    papéis, os custos, as comissões e os stakeholders, ou nada;
  - um diálogo só, que substitui o "Criar projeto do ganho";
  - a coluna do CNPJ de faturamento no projeto;
  - travas de escrita nos dados financeiros do projeto criado pelo Ganho;
  - a conciliação por esse CNPJ.
- **Superfícies conhecidas:**
  - Oportunidade: `ProspectWonDialog`, `EscolhaDoGanho` (US-0092), `OpportunityOutcomeStrip`;
  - projeto: `projects`, `project_financials`, `project_installments`, `project_members`,
    `project_member_months`, `project_costs`, comissões, `project_stakeholders`;
  - conciliação: `conta_azul_reconcile_receivables`, `cnpjs_do_cliente`;
  - MCP: `mark_contact_won`.
- **Restrições e padrões aplicáveis:**
  - SECURITY DEFINER com `assert_tenant_access` (ADR-0021);
  - capacidades (ADR-0027);
  - valor total em tabela filha (ADR-0024);
  - expandir e contrair entre deploys (ADR-0026);
  - truncar centavos (ADR-0011);
  - mesma regra na tela e no MCP (TD-0022);
  - recriar função a partir da versão em produção.
- **Riscos para investigar:**
  - parcelas do orçamento que não têm data (só a quantidade e o início);
  - orçamento combinado (fixo + percentual) e o tipo do projeto;
  - a trava de escrita não pode barrar o aditivo nem a baixa de parcela (NF emitida, recebida);
  - o front antigo, durante o deploy, ainda chamando o "Criar projeto".
- **Provas esperadas:**
  - ensaio em produção de cada cenário (BEGIN…ROLLBACK), com a falha no meio provando que nada
    foi gravado;
  - testes do diálogo e da trava;
  - teste do MCP;
  - e2e do caminho Proposta → Ganho → projeto.
- **Fora do escopo:** alerta do teto (5.3), situação única (5.1), de-para dos ativos (5.2), Fomento
  (épico 6).

## Implementação

> Branch `feat/us-0093-ganho-cria-o-projeto`, 03/12/2026. Migration `20261203190000_ganho_cria_o_projeto`
> (rollback em `supabase/rollback/`). Ensaio em produção, BEGIN…ROLLBACK, com a migration e o
> rollback colados: **59 de 59** (`supabase/tests/us-0093-ganho-cria-o-projeto.sql`); depois dele, a
> última migration continua `20261203180000` e `criar_projeto_do_ganho` não existe. Desenho no
> ADR-0060 (aceito).

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 — um passo só; falha não grava | Ensaio t02–t04c (GP que não gere, parcela faltando depois do Ganho, CNPJ errado, emissão depois do vencimento: recusa PU001 e a Oportunidade, o orçamento e o projeto ficam como estavam), t05–t07 (o comercial, sem `financeiro:editar` nem `projeto:editar`, cria tudo). `ganho-com-projeto.tela.test.tsx` (uma chamada só; recusa mantém o diálogo aberto; sem a oferta antiga). e2e `ganho-cria-o-projeto.spec.ts` (escrito, não rodado) |
| 2 — confirma valores, datas e CNPJ | Ensaio t01 (parcelas do orçamento truncadas, resto na última), t09 (datas confirmadas gravadas). `ganho-com-projeto.tela.test.tsx` e `ganho-com-projeto.regras.test.ts` (valor fixo, datas editáveis, CNPJ da matriz preenchido e conferido pelos dígitos) |
| 3 — herda tudo | Ensaio t08 (Planejamento, GP, origem, forma, serviço, cliente), t10 (papéis com as horas por mês), t11 (custos com a categoria do orçamento), t12 (comissão percentual e por beneficiário), t13 (contatos como stakeholders do projeto e da conta), t14–t15 (contrato, tarifa, piso, teto, "ao bater o teto") |
| 4 — financeiro travado | Ensaio t20–t29 (contrato, parcela, parcela nova, apagar, forma, quantidade, custo, mês do custo, comissão: PU001; contrato e tarifas: sem escrita pela API), t36 (o aditivo passa). Tela: `ganho-com-projeto.regras.test.ts` (parcela sem valor nem exclusão; edição do projeto sem os campos do contrato); custos e comissões herdados sem editar/excluir |
| 5 — o GP forma a equipe | Ensaio t35 (divide o papel, muda horas, remove mês) |
| 6 — sem o CNPJ confirmado | Ensaio t15–t19 (nasce pendente; NF recusada; CNPJ inválido recusado; o financeiro informa; NF sai). `ganho-com-projeto.regras.test.ts` (pendência "CNPJ de faturamento" no sino, com e sem valores) e `ganho-com-projeto.tela.test.tsx` (informar no projeto) |
| 7 — datas mudam, valores não | Ensaio t30–t31 (o GP muda o vencimento, o financeiro a emissão; fica quem e quando), t32–t34 (baixa, realizado do custo, pagamento da comissão) |
| 8 — Ganho pelo chat | `ganho-com-projeto.mcp.test.ts` (15): sem GP, parcelas ou CNPJ não grava e devolve o que perguntar; com tudo, `registrar_ganho_com_projeto`; correção continua em `mark_prospect_won`; `create_project_from_win` |
| 9 — conciliação pelo CNPJ de faturamento | Ensaio t47 (NF + CNPJ de faturamento casa forte; o CNPJ da matriz não) |
| Acesso | Ensaio t43–t46 (tenant trocado 42501; auxiliares sem EXECUTE; sem `prospeccao:editar` PU001; parcela direto pela API recusada) |
| Front antigo na janela | Ensaio t38–t42 (`mark_prospect_won` com 3 argumentos; "Criar projeto do ganho" antigo grava sem trava; o Ganho sem projeto ganha o projeto depois; projeto repetido recusado) |
| Exclusão e rollback | Ensaio t49 (o admin exclui o projeto: a trava não barra a cascata), t50 (o rollback tira tudo e a conciliação volta ao CNPJ do cliente) |

Testes do front e do MCP rodados um a um (`--maxWorkers=1`): os 3 novos e os que tocam o que mudou
(US-0087, US-0089, US-0091, US-0092, permissões do projeto, botões de risco), todos verdes.
`tsc -p tsconfig.app.json` limpo.

### Decisões tomadas na implementação

- O Ganho novo é uma chamada só (`registrar_ganho_com_projeto`): o Ganho como a pessoa (os gatilhos
  da US-0092 valem) e o projeto pela definer (ADR-0060).
- Só o projeto criado pelo Ganho (`nasceu_do_ganho`) tem a trava; os de antes e os do "Criar projeto"
  antigo não.
- As datas sugeridas: emissão da NF a cada mês a partir do início do projeto do orçamento; vencimento
  no dia 10 do mês seguinte. A pessoa muda no diálogo.
- Sem `parcelas` no orçamento (nenhum tem hoje), vale a duração em meses (escopo fechado); por hora
  e taxa de sucesso não têm parcela fixa; indicação, uma.
- As comissões do orçamento viram `project_commissions` herdadas e aprovadas: a percentual por
  parcela; a por beneficiário dividida pelas parcelas na proporção do valor.
- Custos e comissões novos (não herdados) continuam livres no projeto do Ganho; cancelar um custo
  herdado continua possível (o planejado fica).
- Quem informa o CNPJ depois: quem gere o projeto, o financeiro que concilia (`conciliacao:receber`)
  e o comercial (`prospeccao:editar`).
- O Ganho aceito sem projeto (front antigo, janela do deploy) cria o projeto pela ficha ("Criar
  projeto", mesmos campos) ou pelo chat (`create_project_from_win`); o diálogo antigo fica só para os
  Ganhos sem orçamento.

### Para decidir

1. **Contrair `mark_prospect_won` para o Ganho novo** no próximo deploy (recusar Ganho novo sem
   projeto). Recomendo: sim, depois de uma semana sem front antigo no ar — senão volta a haver Ganho
   sem projeto pelo chat antigo ou por aba aberta.
2. **Quem não lê orçamento** (`orcamento:ler`) não vê as parcelas e não conclui o Ganho na tela.
   Recomendo: manter (o comercial tem `orcamento:ler`); se aparecer o caso, a leitura de
   `parcelas_do_ganho` passa a definer com `prospeccao:editar`.
3. **CNPJ sugerido.** A tela e o chat sugerem o da empresa da Prospecção; o banco, no pendente, usa o
   do cliente (copiado da empresa no Ganho). Recomendo: manter, são o mesmo no Ganho novo.
4. **Cancelar custo herdado** é possível (o planejado fica). Recomendo: manter, porque o realizado é
   livre; travar só se o Victor quiser o cancelamento por aditivo.
5. **Datas padrão das parcelas** (emissão no início de cada mês do projeto, vencimento dia 10 do mês
   seguinte). Recomendo: confirmar com o financeiro na 8080.
6. **Ganho sem projeto no `get_contact`** do MCP: falta o aviso para a IA oferecer
   `create_project_from_win`. Recomendo: história pequena depois desta.
