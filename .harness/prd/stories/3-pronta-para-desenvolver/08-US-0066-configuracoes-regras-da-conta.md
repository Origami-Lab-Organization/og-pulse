# US-0066 — Regras da conta: super-admin, dados da empresa e padrões da conta nova

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA COM RESSALVAS
- **Épico:** Configurações do admin e conta nova (ADR-0058), 2 de 3
- **Pedida por / em:** Victor Couto, refino de 30/11/2026, sobre o protótipo
  https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F
- **Depende de:** US-0065 (página e Visão geral)
- **Relacionadas:** US-0067 (configuração inicial); ADR-0032, ADR-0027, ADR-0036 (vigência)

## Descrição

**Como** dono de uma empresa que acabou de criar a conta,
**quero** que o Pulse já nasça com o que dá para deduzir e me peça só o que depende de mim,
**para** a conta funcionar sem eu precisar entender cada parâmetro, e sem risco de me trancar fora.

### Contexto

A conta nova nasce com perfis, centros de custo, uma linha de serviço, encargos do Simples Nacional e
12 feriados com as datas móveis só de 2026. Não há dono travado: o admin pode tirar de si mesmo o
acesso às configurações (a guarda de "último admin" protege só a gestão de perfis). A empresa guarda
nome e CNPJ, sem endereço nem fuso. Empresas de uma pessoa só precisam que o dono conte como o time.

### Escopo

- Inclui:
  - **super-admin**: quem criou a conta tem acesso total, que ninguém edita nem remove; sempre existe
    exatamente um; só ele transfere o papel a outro administrador, e passa a administrador comum;
  - **perfis padrão** (Administrador, Gestor de projetos, Comercial, Colaborador) editáveis, e o admin
    cria outros;
  - **"RH" passa a se chamar "DP"** (departamento pessoal), no padrão da conta nova
    (`default_tenant_roles`) e nas contas que já existem; o perfil **"TESTE"** da conta da Origami
    sai (0 pessoas). Pedido do Victor em 30/11/2026. **Feito** na migration 20261201100000, já
    aplicada em produção (PR #133): Origami Lab e Pulse Demo com "DP"; a 8020 Consultoria (teste
    vencido) fica com "RH" até ser reativada, porque a guarda do último admin recusa mudança de
    perfil em conta bloqueada pelo plano. Falta publicar a Edge Function `create-employee-user`
    (a CLI deu 403 no deploy);
  - **empresa**: CNPJ, razão social, nome fantasia e endereço completo (CEP, logradouro, número,
    complemento, bairro, cidade, UF) obrigatórios; buscar pelo CNPJ preenche; logo opcional; fuso
    opcional com Brasília (GMT−3) como padrão;
  - **o admin no time**: cargo, senioridade, vínculo (pró-labore, CLT ou PJ) e valor mensal do próprio
    admin, para a empresa de uma pessoa só funcionar sem convidar ninguém;
  - **encargos**: o regime tributário é escolhido pelo admin; até lá o item fica pendente; escolher
    preenche os percentuais do regime, que o admin ajusta com vigência (ADR-0036);
  - **financeiro**: os 4 percentuais de orçamento são obrigatórios; o de impostos vem sugerido pelo
    regime escolhido; metas são opcionais;
  - **feriados**: nacionais entram sozinhos todo ano, incluindo os móveis; os da cidade e as folgas o
    admin cadastra;
  - **atividades internas** nascem ativas: Administrativo, Atestado médico, Férias, Comercial e
    Marketing; o admin edita, exclui e cria outras;
  - **lembretes de timesheet** nascem ligados: sexta às 16h e alerta na segunda às 9h, no fuso da
    empresa;
  - **centros de custo**: os 3 padrão contam como prontos; centro com serviço ou projeto só pode ser
    desativado, nunca excluído;
  - **serviços**: pronto com um serviço ativo, com centro de custo e forma de cobrança;
  - **tabela de preços**: pronta com um papel com valor/hora;
  - **exceções de acesso** com data de fim opcional; ao vencer, volta a valer o perfil;
  - **integrações** opcionais; conecta quem tem "Gerir integrações"; mostram quem conectou e quando.
- Não inclui:
  - o diálogo da configuração inicial: US-0067;
  - feriados estaduais automáticos (fica para quando houver fonte confiável por UF);
  - mudar contas que já existem além do que está em "Contas atuais".

## Critérios de aceite

**Cenário 1: o super-admin não se tranca fora**

- **Dado** o super-admin da conta;
- **Então** o perfil dele aparece travado, com todas as capacidades marcadas e sem edição;
- **E** ninguém consegue remover o papel ou capacidades dele, nem pela tela nem por outro caminho.

**Cenário 2: transferir o super-admin**

- **Dado** o super-admin e outro administrador ativo;
- **Quando** o super-admin transfere o papel em Minha conta e confirma;
- **Então** o outro vira super-admin e ele vira administrador comum;
- **E** só o super-admin vê a ação de transferir.

**Cenário 3: empresa pelo CNPJ**

- **Dado** a tela da empresa com um CNPJ válido;
- **Quando** o admin busca;
- **Então** razão social, nome fantasia e endereço completo são preenchidos;
- **E** o item só conta como pronto com todos os campos obrigatórios salvos;
- **E** o fuso vem como Brasília (GMT−3) se ninguém mudar.

**Cenário 4: dono que faz tudo**

- **Dado** uma conta só com o admin;
- **Quando** ele preenche cargo, senioridade, vínculo e valor mensal em Minha conta;
- **Então** o item passa a Pronto e o custo da hora dele entra nos cálculos como o de qualquer pessoa.

**Cenário 5: regime escolhido pelo admin**

- **Dado** uma conta nova;
- **Então** Encargos e folha aparece pendente, mostrando só a escolha do regime;
- **Quando** o admin escolhe o regime;
- **Então** os percentuais do regime aparecem preenchidos e o item fica pronto;
- **E** o percentual de impostos do Financeiro vem sugerido pelo regime, se estiver vazio.

**Cenário 6: feriados nacionais todo ano**

- **Dado** uma conta qualquer;
- **Quando** começa um ano novo (ou antes, para o ano seguinte aparecer no calendário);
- **Então** os feriados nacionais desse ano, incluindo Carnaval, Sexta-feira Santa e Corpus Christi,
  já estão lá sem ação do admin;
- **E** o admin não remove nem edita os automáticos;
- **E** cadastra os da cidade e as folgas, que pode editar e remover.

**Cenário 7: padrões da conta nova**

- **Dado** uma conta recém-criada;
- **Então** as atividades internas são Administrativo, Atestado médico, Férias, Comercial e Marketing,
  todas ativas;
- **E** os lembretes estão ligados, sexta às 16h e alerta na segunda às 9h.

**Cenário 8: centro de custo em uso**

- **Dado** um centro de custo com serviço ou projeto;
- **Então** ele pode ser desativado, mas não excluído.

**Cenário 9: exceção com prazo**

- **Dado** uma exceção de acesso com data de fim;
- **Quando** a data passa;
- **Então** a pessoa volta a ter só o que o perfil dela concede.

## Contas atuais

- **Decidido (Victor, 30/11/2026):** na conta da Origami, o super-admin é o Victor Couto, que criou a
  conta. Para outras contas que já existam, a migração recebe o nome por conta; sem nome informado,
  a conta fica sem super-admin até o suporte definir.
- Contas atuais não perdem nada: feriados e atividades que já existem ficam; os novos padrões valem
  para contas novas, e os feriados automáticos passam a valer para todas.

## Decisões pendentes

- Sugestão de impostos por regime: valores de partida a confirmar com o financeiro (o protótipo usa
  6% no Simples, 11,33% no Presumido e 14,25% no Real).

## Provocações para produto

- Se o super-admin sair da empresa sem transferir o papel, a conta fica sem dono — impacto: só o
  suporte da Origami poderá trocar. Vale um caminho de suporte documentado.

## Contexto técnico

- **Objetivo observável:** conta nova funcional com o mínimo de ação do admin, e dono impossível de
  trancar fora.
- **Termos do domínio:** super-admin; administrador; perfil de acesso; capacidade; regime tributário;
  encargos; vigência (ADR-0036); feriado automático e feriado da empresa.
- **Comportamento atual:**
  - PROVADO — `register-tenant` insere 12 feriados, com as datas móveis só de 2026
    (`supabase/functions/register-tenant/index.ts`, `DEFAULT_HOLIDAYS`);
  - PROVADO — `seed_tenant_defaults` semeia centros de custo, linha de serviço e encargos do Simples
    (`supabase/migrations/20260910140000_tenant_base_defaults.sql`);
  - PROVADO — perfis padrão por `default_tenant_roles` e `seed_tenant_roles`
    (`20260904260000_default_profiles_for_new_tenants.sql`);
  - PROVADO — guarda de último admin `assert_tenant_keeps_profile_admin`
    (`20260902170000_capability_last_admin_guard.sql`, `20260910170000_...`);
  - PROVADO — `tenants` tem `name`, `cnpj`, `segment`, `employee_count`; sem endereço nem fuso;
  - PROVADO — `user_capability_overrides` existe (`20260902130000_capability_schema.sql`); prazo
    NÃO LOCALIZADO;
  - PROVADO — `timesheet_reminder_settings` com padrão sexta 08:00 e alerta 15:00, em UTC;
  - INFERIDO — atividades internas em `activity_types`, sem padrão semeado.
- **Restrições e padrões aplicáveis:** schema só por migration versionada; RLS e `tenant_id` em toda
  leitura; dado de custo e salário não é público — `boundaries.md`; RPC definer com guarda de tenant —
  ADR-0021; vigência sem reescrever o passado — ADR-0036; horário de migration depois de
  20261130110000 (reservado pela US-0058).
- **Riscos para investigar:** a trava do super-admin precisa valer no banco (trigger ou policy), não só
  na tela; transferência atômica; trigger DEFERRED e o autocadastro em várias requisições (ver o
  defeito do PUL-256); feriados automáticos não podem duplicar os 12 já semeados; lembretes passam de
  UTC para o fuso da empresa.
- **Provas esperadas:** cenários 1 a 9; tentativa de remover capacidade do super-admin por API é
  recusada; transferência deixa exatamente um super-admin; conta criada por `register-tenant` chega
  com os padrões (com COMMIT de verdade, não só em transação desfeita).
- **Fora do escopo:** diálogo da US-0067; feriados estaduais.
