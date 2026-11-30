# US-0058 — Orçamento da Oportunidade qualificada, com serviço e estados

- **Status:** Pronto
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Orçamento composto (épico 3 do roadmap em `prd/refino-fluxo-comercial-a-projeto.md`), 3.1
- **Pedida por / em:** Victor Couto, refino de 24 e 25/11/2026; de-para e "Vencido" decididos em 29/11/2026;
  pendências respondidas em 30/11/2026
- **Depende de:** US-0046 (catálogo 2027 e modelos de receita)
- **Relacionadas:** US-0059 a US-0064 (formas de receita, custos e aditivo); épico 4 (Ganho só com orçamento aceito)

## Descrição

**Como** pessoa do comercial,
**quero** fazer o orçamento dentro da Oportunidade qualificada, com o serviço e o modelo de receita do
catálogo, e acompanhar o estado dele até a resposta do cliente,
**para** saber o que foi proposto, o que o cliente aceitou e o que venceu sem resposta.

### Contexto

Hoje o orçamento tem dois estados ("Proposta" e "Ativo"), pode existir sem Oportunidade (7 dos 34 da
Origami) e escolhe uma forma de cobrança solta, sem o catálogo. O refino decidiu que o orçamento
pertence à Oportunidade, guarda o serviço e tem estados claros; o Ganho passará a exigir um orçamento
aceito (épico 4).

### Escopo

- Inclui:
  - criar orçamento só a partir de uma Oportunidade em "Oportunidade qualificada" ou depois;
  - linha de serviço, serviço e modelo de receita do catálogo (US-0046), só os ativos, cada um no
    seu campo: a linha filtra os serviços e o serviço filtra os modelos; com um modelo só, ele já vem
    escolhido; a junção dos três substitui o antigo "Tipo de orçamento" e decide o formulário;
  - até as US-0059 a US-0062, só os modelos que já têm formulário (escopo fixo, percentual e
    cortesia); cobrança por hora, comissão por indicação e os modelos combinados não aparecem;
  - estados Rascunho, Enviado, Aceito, Recusado e Vencido;
  - Vencido sozinho, na data de validade, para o Enviado sem resposta; o Vencido pode ter a validade
    prorrogada e volta a Enviado;
  - versões: vale a última versão aceita; só um orçamento aceito por Oportunidade;
  - editar um orçamento Enviado cria uma versão nova, em Rascunho;
  - registrar a resposta do cliente (Aceito ou Recusado) por capacidade própria, que nasce com o
    comercial e o admin e se ajusta em Perfis;
  - a validade é informada por quem gera o orçamento; sem ela, vale a padrão de 15 dias depois do
    envio, configurável pelo admin;
  - na Oportunidade, a lista dos orçamentos dela (número, versão, valor e estado, com a validade do
    Enviado); na página do orçamento, só as ações que valem no estado dele;
  - de-para dos 34 atuais: Ativo vira Aceito, Proposta vira Enviado; os 7 sem Oportunidade ficam
    como estão, só para consulta.
- Não inclui:
  - as formas de receita combinadas (US-0059 a US-0062) e os custos revistos (US-0063);
  - exigir orçamento aceito no Ganho (épico 4);
  - aditivo (US-0064).

## Critérios de aceite

**Cenário 1: orçamento só da Oportunidade qualificada**

- **Dado** uma Oportunidade antes de "Oportunidade qualificada";
- **Então** ela não oferece "Novo orçamento";
- **Quando** a Oportunidade chega a "Oportunidade qualificada";
- **Então** o comercial cria o orçamento dentro dela, escolhendo o serviço e o modelo de receita entre
  os ativos do catálogo.

**Cenário 2: estados**

- **Dado** um orçamento novo;
- **Então** ele nasce Rascunho;
- **E** passa a Enviado quando o comercial o envia ao cliente, com a data de validade;
- **E** passa a Aceito ou Recusado quando alguém com a capacidade de registrar a resposta (o comercial e
  o admin, ajustável em Perfis) registra a resposta do cliente;
- **E** a validade é a que o comercial informou; sem ela, o Enviado vale por 15 dias, ou pelo prazo que o
  admin configurou.

**Cenário 2c: a Oportunidade mostra os orçamentos**

- **Dado** uma Oportunidade com orçamentos;
- **Então** ela lista cada um com número, versão, valor e estado, e a validade do Enviado;
- **E** a página do orçamento mostra só as ações do estado: Rascunho (Editar, Enviar ao cliente),
  Enviado (Registrar resposta, Prorrogar validade, Editar como versão nova), Recusado e Vencido
  (Nova versão; o Vencido também Prorrogar validade), Aceito (só consulta).

**Cenário 2b: editar o que já foi enviado**

- **Dado** um orçamento Enviado;
- **Quando** o comercial o edita;
- **Então** nasce uma versão nova, em Rascunho, e a enviada fica guardada como estava.

**Cenário 3: vencido e prorrogado**

- **Dado** um orçamento Enviado sem resposta;
- **Quando** passa a data de validade;
- **Então** ele vira Vencido sozinho;
- **E** o comercial pode prorrogar a validade, e ele volta a Enviado, ou criar uma versão nova.

**Cenário 4: um aceito por Oportunidade**

- **Dado** uma Oportunidade com um orçamento Aceito;
- **Então** nenhum outro orçamento dela pode ser aceito;
- **E** o que vale é a última versão aceita.

**Cenário 5: linha, serviço e modelo decidem o formulário**

- **Dado** um orçamento novo;
- **Quando** o comercial escolhe a linha de serviço;
- **Então** o campo Serviço lista só os serviços ativos dela, sem repetidos;
- **E** com um modelo de receita só, o serviço já traz o modelo escolhido;
- **E** o modelo escolhido decide o formulário (escopo fixo, percentual ou cortesia), sem o antigo
  "Tipo de orçamento";
- **E** sem o modelo, o assistente não passa do primeiro passo.

**Cenário 6: os orçamentos de hoje**

- **Dado** os 34 orçamentos da Origami;
- **Então** os "Ativo" passam a Aceito e os "Proposta" a Enviado;
- **E** os 7 sem Oportunidade continuam visíveis, sem as regras novas.

## Decisões (Victor Couto)

1. Orçamento só a partir de Oportunidade qualificada (25/11/2026).
2. Estados Rascunho, Enviado, Aceito, Recusado e Vencido; vale a última versão aceita; só um aceito
   por Oportunidade (24/11/2026).
3. ~~Chance da receita ponderada ajustada pelo comercial e pelo admin (25/11/2026).~~ Trocada pela
   decisão 12.
4. De-para: Ativo → Aceito, Proposta → Enviado; os sem Oportunidade ficam como estão (29/11/2026).
5. Vencido sozinho na data de validade; reabrir é versão nova (29/11/2026).

6. Editar um orçamento Enviado volta a Rascunho, como versão nova (30/11/2026).
7. Registrar a resposta do cliente: comercial e admin, por capacidade própria ajustável em Perfis
   (30/11/2026).
8. Validade padrão de 15 dias, configurável no painel do admin (30/11/2026).
9. Quem gera o orçamento informa a validade; os 15 dias só valem sem ela (30/11/2026).
10. O Vencido pode ter a validade prorrogada e volta a Enviado, porque o cliente pode demorar a
    responder; muda a decisão 5, que só previa a versão nova (30/11/2026).
11. Na Oportunidade, a lista curta dos orçamentos; na página do orçamento, as ações no cabeçalho, só
    as do estado (30/11/2026).
12. A chance não fica no orçamento; ela só pondera a parte em percentual, com a chance padrão do
    serviço, do catálogo (30/11/2026, ao conferir a tela).
13. Linha de serviço e serviço em campos separados; a linha filtra os serviços, para não haver
    serviço repetido (30/11/2026).
14. Com um modelo de receita só, o formulário já o preenche (30/11/2026).
15. A junção de linha, serviço e modelo de receita substitui o "Tipo de orçamento" (30/11/2026); os
    modelos sem formulário não aparecem até a história deles (US-0059 a US-0062).

## Contexto técnico

- **Objetivo observável:** o orçamento nasce na Oportunidade qualificada, com serviço e modelo do
  catálogo, e anda pelos cinco estados.
- **Comportamento atual:**
  - PROVADO: `budgets.status` só tem `active` (24) e `proposal` (10) na Origami; o tipo
    `BudgetStatus` em `src/types/budget.ts` já lista `draft`, `sent`, `approved`, `rejected` e
    `expired`, sem uso.
  - PROVADO: 7 orçamentos sem `prospect_id`; `budgets.valid_until` existe.
  - PROVADO: versões em `budget_versions` (foto em `snapshot_data`).
  - PROVADO: modelos de receita em `service_revenue_models` (US-0046), chance padrão em
    `services.chance_padrao_percent`.
- **Restrições:** capacidade `orcamento:editar` hoje é de admin e gerente (`is_admin_or_manager`);
  rever quem cria orçamento na Oportunidade sem abrir valores a quem não deve ver; a capacidade nova
  de registrar a resposta nasce com quem tem `prospeccao:editar` e com o Admin, com linha na matriz e
  RLS (ADR-0027); a validade padrão é configuração do tenant, no painel do admin; sem texto
  explicativo na tela; complexidade até 7.
- **Riscos para investigar:** telas e indicadores que leem `active` como "negócio fechado"
  (Análises, Portfólio); o job do Vencido (cron diário ou leitura na hora).
- **Provas esperadas:** cenários 1 a 6 no localhost; consulta antes e depois do de-para.
- **Fora do escopo:** formas de receita, custos, aditivo e o Ganho.

## Implementação

- **Migration** `20261130100000_orcamento_estados_e_validade.sql`, aplicada em produção e levada ao main
  pelo PR #131: capacidade `orcamento:registrar-resposta`, colunas do orçamento, `comercial_settings`,
  funções dos estados (enviar, registrar a resposta, prorrogar, nova versão), guarda dos estados, um
  aceito por Oportunidade e o cron do Vencido.
- **Migration** `20261130110000_orcamento_de_para_e_trava.sql`, que só roda no merge: de-para (Ativo →
  Aceito, Proposta → Enviado), Vencido na hora, guarda para todo estado, trava de etapa (nasce na
  Oportunidade qualificada, como Rascunho) e a coluna da chance fora.
- **Tela:** lista dos orçamentos na Oportunidade (`OrcamentosDaOportunidade.tsx`), ações no cabeçalho
  (`AcoesDoOrcamento.tsx`), linha, serviço, modelo e validade no formulário
  (`DadosComerciaisDoOrcamento.tsx`), validade padrão em Configurações › Financeiro.
- **Orçamento vigente** (`orcamentoVigente`) no valor da Oportunidade, no Ganho e no MCP.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1. Só da Oportunidade qualificada | Victor no localhost, 30/11/2026: "Novo orçamento" só nas qualificadas. Ensaio da 110000 (transação desfeita): o banco recusa antes de qualificada e nasce Rascunho na qualificada. |
| 2. Estados | Ensaio da 100000 em produção (transação desfeita, 30/11): enviar (15 dias sem data, 30 com data), recusar com quem respondeu, aceitar como final; mudar o estado direto é barrado. Pela tela, só conferido até o formulário: o teste não gravou orçamento. |
| 2b. Editar o enviado | Ensaio: nova versão volta a Rascunho como v2. |
| 2c. Lista e ações | Victor no localhost, 30/11: lista e cabeçalho conferidos. |
| 3. Vencido e prorrogado | Ensaio: o cron vence o Enviado com a validade passada; prorrogar volta a Enviado. |
| 4. Um aceito por Oportunidade | Ensaio: o segundo aceite é recusado. |
| 5. Linha, serviço e modelo | Victor no localhost, 30/11: linha filtra serviço sem repetidos, modelo único preenchido, sem "Tipo de orçamento". |
| 6. Orçamentos de hoje | Ensaio da 110000: Origami fica com 24 Aceito, 9 Enviado, 1 Vencido. |
