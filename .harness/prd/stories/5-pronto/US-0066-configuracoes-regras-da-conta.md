# US-0066 — Regras da conta: super-admin, dados da empresa e padrões da conta nova

- **Status:** Pronto (PRs #135, #136, #137 e parte 3b)
- **Tipo:** história
- **Prontidão:** PRONTA (refino de 01/12/2026)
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
  - **o admin no time**: cargo, vínculo (pró-labore, CLT ou PJ) e valor mensal do próprio
    admin, para a empresa de uma pessoa só funcionar sem convidar ninguém; preenchidos na própria
    ficha dele em Pessoas, que Minha conta abre por "Completar meu cadastro" (sem formulário novo de
    remuneração);
  - **encargos**: o regime tributário é escolhido pelo admin; até lá o item fica pendente; escolher
    preenche os percentuais do regime, que o admin ajusta como hoje (a vigência dos encargos é a
    US-0070);
  - **financeiro**: os 4 percentuais de orçamento são obrigatórios; o de impostos vem sugerido pelo
    regime escolhido; metas são opcionais;
  - **feriados**: nacionais entram sozinhos todo ano, incluindo os móveis; os da cidade e as folgas o
    admin cadastra;
  - **atividades internas** nascem ativas: Administrativo, Atestado médico, Férias, Comercial e
    Marketing; o admin edita, exclui e cria outras;
  - **lembretes de timesheet** nascem ligados e passam a disparar de verdade: a partir de sexta às 16h,
    a pessoa recebe a notificação no sistema todo dia útil às 9h e às 16h, no fuso da empresa, até
    enviar as horas da semana; o alerta ao gestor sai na segunda às 9h;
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
- **Quando** ele abre "Completar meu cadastro" em Minha conta e preenche, na ficha dele em Pessoas,
  cargo, vínculo e valor mensal;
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
- **E** o admin pode mudar a data de um nacional dentro do ano, ou desligá-lo, mas não apagá-lo;
- **E** cadastra os da cidade e as folgas, que pode editar e remover.

**Cenário 7: padrões da conta nova**

- **Dado** uma conta recém-criada;
- **Então** as atividades internas são Administrativo, Atestado médico, Férias, Comercial e Marketing,
  todas ativas;
- **E** os lembretes estão ligados, sexta às 16h e alerta na segunda às 9h.

**Cenário 7b: lembrete até enviar a semana**

- **Dado** uma pessoa que, na sexta às 16h (fuso da empresa), ainda não enviou as horas da semana;
- **Então** ela recebe a notificação no sistema, e de novo a cada dia útil às 9h e às 16h;
- **Quando** ela envia a semana com as horas esperadas;
- **Então** os lembretes daquela semana param;
- **E** na segunda às 9h o gestor recebe o alerta de quem não enviou.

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

## Decisões (refino de 01/12/2026, Victor)

- **Impostos sugeridos por regime:** Simples Nacional 6%, Lucro Presumido 11,33%, Lucro Real 14,25%.
  Só preenchem o percentual de impostos do Financeiro se ele estiver vazio; o admin muda à vontade.
- **Super-admin que sai sem transferir:** só o suporte da Origami troca, a pedido, por um caminho
  documentado no runbook. Ninguém da conta assume o papel sozinho.
- **Admin no time:** os dados ficam na ficha da pessoa em Pessoas, com as mesmas regras e permissões
  de qualquer pessoa; Minha conta só leva até lá.
- **Entrega em 3 PRs, em sequência**, cada um testado e aprovado antes do próximo:
  1. **acesso:** super-admin travado e transferência; exceção de acesso com data de fim
     (cenários 1, 2 e 9);
  2. **empresa e dono:** dados da empresa pelo CNPJ, fuso; o admin no time (cenários 3 e 4);
  3. **padrões da conta nova:** regime e impostos sugeridos, feriados nacionais automáticos,
     atividades e lembretes padrão, centro em uso (cenários 5 a 8).

- **Parte 2 (refino de 01/12/2026, Victor):**
  - **sem senioridade da pessoa:** no Pulse a senioridade é do papel no projeto, não da pessoa; o cadastro
    do admin fica pronto com cargo, vínculo e valor mensal, que a ficha em Pessoas já tem;
  - **logo** é guardado e aparece só na tela Empresa por enquanto (uso futuro em propostas e relatórios);
  - **"Seu cadastro no time"** no kanban olha o cadastro de quem está na tela.

- **Parte 3 (refino de 01/12/2026, Victor):**
  - **percentuais por regime** (o admin ajusta depois):

    | Regime | INSS patronal | RAT | Terceiros | FGTS | INSS do pró-labore |
    |---|---|---|---|---|---|
    | Simples Nacional (Anexo III) | 0% | 0% | 0% | 8% | 0% |
    | Lucro Presumido | 20% | 2% | 5,8% | 8% | 20% |
    | Lucro Real | 20% | 2% | 5,8% | 8% | 20% |

  - **contas atuais:** Origami Lab e Pulse Demo gravadas como Simples Nacional, sem mudar os percentuais
    que já usam; a 8020 fica sem regime (pendente);
  - **encargos sem vigência nesta história:** hoje a folha de todos os meses, inclusive os passados, é
    calculada com os encargos atuais; a vigência vai para a US-0070, com refino próprio. A parte 3 não
    piora nada: na conta nova o regime é escolhido antes de existir histórico;
  - **semana enviada** = as horas da pessoa na semana enviadas (travadas, sem edição) e somando o
    esperado: jornada × dias úteis, sem feriados, férias e ausências. Até isso, o lembrete continua;
  - **jornada como regra do timesheet** (preencher pela jornada, alertar envio abaixo ou acima do
    esperado) fica para validar na US-0071;
  - **feriados nacionais** incluem a Consciência Negra (20/11, Lei 14.759/2023), que já está na
    Origami. **Decidido (Victor, 01/12/2026):** o Pulse cria os nacionais de cada ano; o admin muda a
    data dentro do ano (o combinado com a equipe) ou desliga, mas não apaga; o Pulse nunca recria no
    dia original;
  - **só Simples Nacional por enquanto** (Victor, 01/12/2026): Lucro Presumido e Lucro Real entram em
    2027, quando o Pulse for ao mercado. A tabela de percentuais por regime acima fica guardada para lá;
  - **área "Tributação"** no menu de Configurações, fora de Finanças, com "Impostos" e "Encargos da
    folha". Impostos é uma lista de tributos com nome e alíquota, com versão por vigência: a reforma
    tributária muda nomes e alíquotas a partir de 2027, e parte se define durante 2027, então nenhum
    tributo é fixo no código. No Simples, a lista começa com o DAS. O total vai para os orçamentos e o
    Financeiro passa a mostrá-lo em leitura. ISS, quando houver regime fora do Simples, é linha
    própria sugerida em 5%. Desenho em aprovação no canvas
    (https://claude.ai/artifact/V9TDCjgLs9p43tGwzhspxp, linha "Tributação");
  - **uma coisa de cada vez** (Victor, 01/12/2026): a parte 3 entra por assunto. Primeiro o regime
    (cenário 5); depois feriados, atividades padrão e lembretes, cada um testado antes do próximo;
  - **cenário 8 já atende:** centro de custo não tem exclusão em lugar nenhum (sem política de DELETE
    nem botão); sair de uso é desativar. Nada a mudar.

## Decisões pendentes

- Nenhuma.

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
  20261201120000 (reservado pela outra frente, orçamento, em 30/11/2026).
- **Riscos para investigar:** a trava do super-admin precisa valer no banco (trigger ou policy), não só
  na tela; transferência atômica; trigger DEFERRED e o autocadastro em várias requisições (ver o
  defeito do PUL-256); feriados automáticos não podem duplicar os 12 já semeados; lembretes passam de
  UTC para o fuso da empresa.
- **Provas esperadas:** cenários 1 a 9; tentativa de remover capacidade do super-admin por API é
  recusada; transferência deixa exatamente um super-admin; conta criada por `register-tenant` chega
  com os padrões (com COMMIT de verdade, não só em transação desfeita).
- **Fora do escopo:** diálogo da US-0067; feriados estaduais.

## Implementação

### Parte 3b — rotina da conta (cenários 6, 7 e 7b)

Branch `feat/us-0066-rotina`, sobre a parte 3a. Migration `20261201170000_padroes_da_rotina`.

- **Feriados nacionais:** um registro por feriado por ano, com a chave do nacional
  (`company_holidays.feriado_nacional`). Garantidos para o ano corrente e o seguinte na conta nova
  (`seed_tenant_defaults`) e todo mês pelo cron. Os fixos nacionais das contas atuais viraram registros
  por ano de 2024 ao seguinte; os avulsos na data de um nacional passaram a ser o nacional. Trigger: a
  conta muda só a data (dentro do ano) e o ligado; não apaga, não renomeia, não cria nacional.
- **Tela:** selo "Nacional" (ou "Desligado"), botão de mudar a data e chave de ligar; os demais
  continuam com editar e remover.
- **Conta nova:** atividades Administrativo, Atestado médico, Férias, Comercial e Marketing; lembretes
  ligados (sexta 16h, alerta segunda 9h).
- **Lembretes:** cron a cada 15 minutos, no fuso da empresa; a pessoa é lembrada a partir de sexta 16h,
  a cada dia útil às 9h e às 16h, até as horas enviadas (travadas) somarem o esperado (jornada × dias
  úteis, sem feriados e férias aprovadas); o gestor do projeto recebe na segunda 9h quem não enviou a
  semana anterior. Começa na semana de 30/11/2026. A tela de lembretes ganhou o dia do alerta e mostra o
  horário da empresa (antes era UTC e não disparava).
- **Na Origami ficam dois avulsos para conferir:** "Tiradentes" em 20/04 (recorrente; o nacional é 21/04)
  e "Carnaval (Segunda)" gravado em 17/02/2026, que é a terça.

### Parte 3a — regime tributário (cenário 5)

Branch `feat/us-0066-padroes`, sobre a parte 2. Migration `20261201150000_regime_tributario` (aplicada em
produção em 01/12/2026, com OK do Victor), e `20261201160000_impostos_do_mes` da US-0072 põe o Simples
como padrão.

- **Só Simples Nacional** até 2027: `tenants.regime_tributario` nasce `simples` e todas as contas estão
  nele. A RPC `escolher_regime_tributario` (percentuais por regime) fica no banco para 2027; a tela não a usa.
- **Configurações › Tributação:** grupo novo no menu, fora de Finanças, com "Impostos" (US-0072) e
  "Encargos da folha" (a tabela de encargos, com o selo do regime). A vigência dos encargos é a US-0070.
- **Visão geral:** "Encargos da folha" fica pronto com o regime e mostra o nome dele; "Impostos" é item
  obrigatório novo (US-0072).
- **Feriados, atividades padrão e lembretes** (cenários 6 a 8): ainda não; o rascunho ficou fora do
  branch, e os feriados esperam a decisão pendente acima.

### Parte 1 — acesso (cenários 1, 2 e 9)

Branch `feat/us-0066-super-admin`, sobre a US-0065 (PR #134). Migration `20261201130000_super_admin_e_excecao_com_prazo`.

- **Super-admin é coluna, não perfil:** `tenants.super_admin_user_id`. `has_capability` responde "sim" para
  ele em qualquer capacidade, inclusive as que surgirem depois. Triggers recusam tirar o perfil dele
  (`user_tenant_roles`), criar exceção para ele e trocar a coluna fora da RPC `transferir_super_admin`.
  Só sessão direta no banco e service role passam (o suporte; ver `patterns/troubleshooting.md`).
- **Conta nova:** a primeira pessoa vinculada vira super-admin (trigger em `user_tenant_roles`), sem
  depender de publicar a Edge Function `register-tenant`.
- **Contas atuais:** Origami Lab com o Victor Couto; Pulse Demo e 8020 Consultoria sem super-admin.
- **Transferência:** em Minha conta, só para o super-admin; escolhe um administrador ativo. A RPC confere
  de novo no banco, troca em uma instrução e recalcula o papel de exibição dos dois.
- **Exceção com prazo:** `user_capability_overrides.valid_until` (data, Brasília), "Vale até" opcional no
  diálogo, coluna "Até" na tabela. `has_capability` ignora a vencida; o cron
  `remover-excecoes-vencidas-daily` (00:10 em Brasília) apaga uma a uma, recalculando o papel de exibição.
- **Telas:** coluna "Super-admin" travada na matriz de Perfis; "Super-admin" no cartão da Minha conta;
  na gaveta do perfil, o super-admin não pode ser movido; não aparece para receber exceção.

**Provas da parte 1 (01/12/2026, produção, em transação desfeita):** com sessão "authenticated", tirar o perfil
do super-admin, criar exceção para ele e trocar a coluna são recusados; a RPC recusa quem não é o
super-admin e o destino que não é administrador ativo; a transferência troca o super-admin e o antigo
continua com o perfil Admin; exceção vencida ontem não vale, a que vence hoje vale, e o cron apaga a vencida.
O primeiro teste achou a trava inerte (`pode_mudar_super_admin` devolvia nulo sem a marca); corrigida na
mesma migration, antes do merge. Migration aplicada em produção com OK do Victor, depois da 20261201120000.

### Parte 2 — empresa e dono (cenários 3 e 4)

Branch `feat/us-0066-empresa`, sobre a parte 1. Migration `20261201140000_dados_da_empresa` (aplicada em
produção em 01/12/2026, com OK do Victor).

- **Empresa** (`/configuracoes/empresa`, `configuracao:editar`), no layout aprovado em 01/12/2026: prévia à
  esquerda (logo, nome, CNPJ, endereço com o obrigatório vazio marcado, fuso e "Campos obrigatórios N de 9")
  e formulário à direita (CNPJ com "Buscar" na Receita, razão social, nome fantasia, Endereço e fuso).
  Buscar preenche e marca "Dados da Receita"; o admin revisa e salva. Salvar também troca o nome da conta
  (`tenants.name`) pelo fantasia, ou pela razão social.
- **Colunas novas em `tenants`**; fuso restrito aos quatro do Brasil, Brasília por padrão; UF com duas letras.
- **Logo:** bucket público `tenant-logos` (PNG, JPG, WebP até 2 MB; sem SVG), escrita só por quem tem
  `configuracao:editar`, na pasta da própria conta. Troca-se clicando no quadrado do logo na prévia (no hover
  aparece o lápis), que abre o modal com prévia, "Escolher imagem" e "Remover logo"; grava no "Salvar" do
  modal, fora do "Salvar" da tela.
- **Minha conta** refeita (01/12/2026): pessoa no topo e duas colunas iguais, "Dados da conta" (e-mail,
  perfil, jornada, último acesso e, para quem configura a conta, "Cadastro no time": "Completo" ou o que
  falta entre cargo, vínculo e valor mensal, lido da ficha sem trazer o valor) e "Ações" (abrir minha ficha,
  alterar senha, transferir super-admin, refazer o tour, primeiros passos). O tema saiu da tela: fica no
  menu do nome ("Modo Escuro").
- **Kanban:** dois itens obrigatórios novos, "Seu cadastro no time" (de quem está na tela) e "Empresa"
  (todos os campos obrigatórios salvos). A conta passa a ter 11 obrigatórios (eram 9).
