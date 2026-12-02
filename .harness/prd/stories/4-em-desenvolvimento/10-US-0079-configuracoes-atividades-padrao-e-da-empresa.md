# US-0079 — Atividades internas padrão do Pulse e personalizadas da conta

- **Status:** Em desenvolvimento (implementada em 02/12/2026; aguarda o teste local do Victor)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Prioridade:** 10 na pasta de desenvolvimento
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Aprovada por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0066 (padrões da conta nova e feriado nacional, o modelo desta), US-0067
  (seed das atividades com centro de custo), US-0069 (telas no padrão, ações da página), PUL-219 e
  PUL-247 (centro de custo obrigatório na atividade), ADR-0027 (capacidade)

## Descrição

**Como** admin da conta,
**quero** ver separadas as atividades internas que o Pulse traz em toda conta e as que a empresa
criou,
**para** ajustar as padrão sem correr o risco de apagá-las ou trocar o nome, e cuidar livremente das
da empresa.

### Contexto

Toda conta nova já nascia com Administrativo, Atestado médico, Férias, Comercial e Marketing
(US-0066), mas elas eram atividades comuns: o admin podia renomear ou excluir, e excluir uma
atividade apaga as horas lançadas nela. As contas antigas tinham as mesmas atividades criadas à mão,
às vezes com outra grafia ("Atestado Médico"). Não havia como o Pulse saber quais eram "as dele".

Agora as 5 são **padrão do Pulse**: nome fixo, não se excluem; o admin liga e desliga, muda o centro
de custo e quem lança horas. As demais são **da empresa**, como antes.

### Escopo

- Inclui:
  - tela Configurações › Atividades internas em duas abas, como Perfis de acesso: **Padrão do
    Pulse** (as 5, com a chave de ligar e o editar só do centro de custo e de quem lança) e **Da
    empresa** (criar, editar, excluir);
  - no banco, a chave da padrão em `activity_types.atividade_padrao`, a guarda que recusa renomear,
    excluir, criar ou desmarcar uma padrão (também pela API) e a recusa de uma da empresa com o nome
    de uma padrão;
  - backfill: a atividade que já existe com o nome de uma padrão vira a padrão, com as horas; a que
    falta é criada;
  - conta nova nasce com as 5 padrão marcadas.
- Não inclui:
  - mudar o que acontece com as horas ao excluir uma atividade da empresa (continua apagando, com a
    confirmação que já avisa);
  - juntar atividades duplicadas;
  - outras telas que listam atividades (timesheet, análises): seguem lendo `activity_types` como antes.

## Critérios de aceite

**Cenário 1: as duas listas**

- **Dado** que a conta tem as 5 padrão e atividades criadas pela empresa;
- **Quando** o admin abre Configurações › Atividades internas;
- **Então** vê as abas **Padrão do Pulse | Da empresa** em linha própria, com Padrão do Pulse aberta:
  Administrativo, Comercial, Marketing, Atestado médico e Férias nessa ordem;
- **E** a aba **Da empresa** tem as demais; a aba fica na URL (`?aba=empresa`) e o voltar do
  navegador respeita;
- **E** o **+ Nova atividade** fica à direita da linha das abas, visível nas duas.

**Cenário 2: padrão sem renomear nem excluir**

- **Dado** uma atividade padrão;
- **Quando** o admin olha a linha e abre o editar;
- **Então** não há excluir, e o diálogo, com o nome da atividade no título, traz só o centro de custo
  e quem lança, sem o campo do nome nem o da descrição.

**Cenário 3: desligar e religar uma padrão**

- **Dado** uma atividade padrão ligada;
- **Quando** o admin desliga a chave;
- **Então** ela fica desligada e continua na aba Padrão do Pulse, para religar;
- **E** só o ligado é gravado.

**Cenário 4: centro de custo e quem lança numa padrão**

- **Dado** uma atividade padrão;
- **Quando** o admin muda o centro de custo ou quem lança e salva;
- **Então** a mudança é gravada e o nome não é enviado ao banco.

**Cenário 5: atividades da empresa**

- **Dado** a tela de Atividades internas, em qualquer aba;
- **Quando** o admin cria pelo **+ Nova atividade**, edita ou exclui;
- **Então** a atividade aparece, muda ou sai da aba Da empresa (ao criar, a tela vai para essa aba e
  mostra a nova);
- **E** excluir pede confirmação com o botão vermelho;
- **E** criar ou renomear com o nome de uma padrão ("férias", "MARKETING") é recusado com
  "Férias já é uma atividade padrão do Pulse."

**Cenário 6: backfill por nome**

- **Dado** uma conta com atividades criadas antes desta história;
- **Quando** a migration roda;
- **Então** a que tem o nome de uma padrão, sem diferenciar maiúsculas, acentos nem espaços, vira a
  padrão e mantém nome, centro, ligado, quem lança e as horas lançadas;
- **E** a padrão que falta é criada, ligada, para todos, no centro de custo mais próximo;
- **E** nada é apagado.

**Cenário 7: conta nova recebe as 5**

- **Dado** uma conta criada pelo autocadastro;
- **Quando** o seed da conta roda;
- **Então** ela tem as 5 padrão, ligadas, para todos, com centro de custo.

**Cenário 8: recusa no banco, mesmo pela API**

- **Dado** um admin com `catalogo:editar` chamando o PostgREST direto;
- **Quando** tenta renomear, excluir, desmarcar uma padrão ou criar uma já marcada como padrão;
- **Então** o banco recusa com `PU001` e uma frase para a pessoa;
- **E** a tela mostra essa frase (e não o texto cru do Postgres em erro técnico).

## Decisões (Victor Couto, 02/12/2026)

- As 5 padrão são Administrativo, Comercial, Marketing, Atestado médico e Férias; nome fixo, não se
  excluem nem se renomeiam; o admin liga e desliga e muda centro de custo e quem lança.
- As demais são da empresa: criar, editar e excluir como antes.
- ~~Tela em dois cartões, Padrão do Pulse em cima e Da empresa embaixo.~~ **Revisto no mesmo dia,
  depois do primeiro teste:** "nas atividades internas faça as padrões do Pulse e as customizadas em
  abas, como na tela de perfis de acesso". Abas **Padrão do Pulse | Da empresa** em linha própria
  (Radix Tabs, o mesmo estilo de Perfis), com o encaixe das ações à direita; a aba na URL
  (`?aba=empresa`; Padrão do Pulse é a padrão e não aparece); dentro de cada aba, um cartão só com a
  tabela, sem cabeçalho (a aba já diz o que é). As regras de cada tabela não mudam.
- A atividade que já existe com o nome de uma padrão vira a padrão e mantém as horas; a que falta é
  criada.

### Decisões do desenvolvimento (02/12/2026)

- **Lugar do + Nova atividade:** à direita da linha das abas (o `EncaixeDasAcoes` dela), visível
  nas duas abas. Criar leva à aba **Da empresa**, onde a nova aparece. (Antes das abas, ficava no
  cabeçalho do cartão Da empresa.)
- **Duas com o mesmo nome numa conta:** vira padrão a com mais lançamentos (empate: a ativa, depois a
  mais antiga); a outra continua da empresa, sem mudar nada. Em 02/12/2026 nenhuma conta tinha
  duplicadas, então nada ficou para `supabase/pending/`.
- **Grafia mantida:** a atividade marcada mantém o nome que a conta escreveu (na Origami,
  "Atestado Médico"). O backfill só marca; a grafia do Pulse ("Atestado médico") vale para as criadas.
- **Da empresa não usa o nome de uma padrão:** criar ou renomear para "férias", "Marketing" etc. é
  recusado na tela e no banco, para não haver a mesma atividade duas vezes.
- **Na padrão, a descrição também é fixa:** o diálogo da padrão mostra só centro de custo e quem
  lança, e o banco recusa mudar nome ou descrição.
- **Centro da padrão criada:** o centro de mesmo nome da atividade; senão o preferido (Comercial para
  Comercial e Marketing, Ausências para Atestado médico e Férias, como na PUL-247); senão
  Administrativo; senão o mais antigo ativo.
- **Normalização sem `unaccent`:** a extensão não está instalada; o nome é normalizado com
  `translate` dos acentos do português, `lower`, `btrim` e espaços colapsados
  (`normalizar_nome_de_atividade`). O front usa a mesma regra (`normalizarNomeDeAtividade`).
- **Sessão interna:** como no feriado nacional, o próprio Pulse (marca `pulse.atividade_padrao`),
  sessão direta no banco e service role passam pela guarda — o seed da conta nova e a exclusão da
  conta inteira (cascata) não são barrados.
- Sem texto explicativo na tela: a frase de ajuda do centro de custo saiu do diálogo.

## Pontos em aberto

### Decisões pendentes

- Nenhuma.

### Hipóteses para validar

- Excluir uma atividade da empresa continua apagando as horas lançadas nela (comportamento anterior,
  avisado na confirmação). Se o Victor preferir "arquivar" quando houver horas, é história nova.

### Provocações para produto

- A Origami tem "Folga" e "Folga/Férias" como da empresa, ao lado de Férias padrão — impacto
  possível: a pessoa escolhe a errada ao lançar ausência; o admin pode desligar as antigas.

## Contexto técnico

- **Objetivo observável:** duas abas na tela; o banco recusa renomear/excluir a padrão.
- **Termos do domínio:** atividade interna (`activity_types`), padrão do Pulse (`atividade_padrao`
  preenchida), da empresa (`atividade_padrao` nula), quem lança (`applies_to_all` +
  `activity_type_employees`).
- **Comportamento atual:** [PROVADO] antes da história, uma tabela só, com editar e excluir em todas;
  `seed_tenant_activity_types` criava as 5 sem marca e só se a conta não tivesse nenhuma atividade;
  `activity_timesheets.activity_type_id` é `ON DELETE CASCADE` (excluir a atividade apaga as horas).
  Em produção, só a Origami tinha atividades (10); 8020 e Pulse Demo tinham 0.
- **Comportamento esperado:** os cenários acima.
- **Superfícies conhecidas:** `supabase/migrations/20261202212000_atividades_padrao.sql`,
  `src/components/settings/ActivityTypesSettings.tsx`, `TabelaDeAtividades.tsx`,
  `ActivityTypeFormDialog.tsx`, `DeleteActivityTypeDialog.tsx`, `src/hooks/useActivityTypes.ts`,
  `src/lib/atividadesInternas.ts`, `src/types/atividadeInterna.ts`.
- **Restrições e padrões aplicáveis:** feriado nacional como modelo (`trg_company_holidays_guarda_nacional`,
  20261201170000); `PU001` + `mensagemParaUsuario`; ações da página pelo `EncaixeDasAcoes` (US-0069);
  rollback sem BEGIN/COMMIT — fonte: `.harness/ai-review-checklist.md`.
- **Riscos para investigar:** gatilho de proteção numa tabela com o gatilho de auditoria
  `trg_alteracao_de_configuracao` (AFTER, ignora sessão sem `auth.uid()`): provado no ensaio.
- **Provas esperadas:** unidade, integração do front, integração do banco em produção (BEGIN …
  ROLLBACK) e ponta a ponta.
- **Fora do escopo:** escopo "Não inclui".

## Implementação

**Banco:** migration `20261202212000_atividades_padrao` (rollback em
`supabase/rollback/20261202212000_atividades_padrao_rollback.sql`):

- `activity_types.atividade_padrao` (texto; `CHECK` nas 5 chaves), índice único parcial
  `activity_types_uma_padrao_por_conta (tenant_id, atividade_padrao)`;
- `atividades_padrao()`, `normalizar_nome_de_atividade(text)`, `eh_mexida_interna_em_atividade()`;
- gatilho `trg_activity_types_guarda_padrao` (BEFORE INSERT/UPDATE/DELETE) com
  `atividade_conferir_criacao`, `atividade_conferir_mudanca` e `atividade_conferir_nome_livre`;
  recusas com `PU001`;
- `garantir_atividades_padrao(uuid)` (definer, sem EXECUTE para a API): marca por nome, cria o que
  falta; `seed_tenant_activity_types` passa a chamá-la; o backfill a chama em cada conta.

Ensaiada em produção numa transação desfeita (a migration colada em
`supabase/tests/us-0079-atividades.sql`) e **aplicada em 02/12/2026**, registrada em
`supabase_migrations.schema_migrations` (versão 20261202212000). Backfill:

| Conta | Viraram padrão | Criadas | Atividades | Lançamentos / horas |
|---|---|---|---|---|
| Origami Lab | 5 (Administrativo, Comercial, Marketing, Atestado Médico, Férias) | 0 | 10 → 10 | 580 / 2017 h, intactos |
| 8020 Consultoria em Gestão | 0 | 5 | 0 → 5 | 0 |
| Pulse Demo Consultoria | 0 | 5 | 0 → 5 | 0 |

Nenhuma atividade sumiu; a assinatura (id, atividade e horas de cada lançamento) ficou igual.

**Teste de banco** `supabase/tests/us-0079-atividades.sql` (reexecutável:
`npx supabase db query --linked -f supabase/tests/us-0079-atividades.sql`), rodado depois de aplicar,
como o admin da Origami pelo papel `authenticated`:

| Item | Resultado |
|---|---|
| gatilho presente | sim |
| r1 renomear padrão | PASSOU (PU001) |
| r2 excluir padrão | PASSOU (PU001) |
| r3 desligar e religar padrão | PASSOU |
| r4 centro de custo e quem lança na padrão | PASSOU |
| r5 criar, editar e excluir da empresa | PASSOU |
| r6 criar da empresa com nome de padrão | PASSOU (PU001) |
| r7 renomear da empresa para nome de padrão | PASSOU (PU001) |
| r8 criar já marcada como padrão | PASSOU (PU001) |
| r9 desmarcar padrão | PASSOU (PU001) |
| r10 conta nova recebe as 5 | PASSOU |
| r11 normalização do nome | PASSOU |

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | `src/test/configuracoes.atividades.integracao.test.tsx › duas abas, como em Perfis de acesso` (ordem, padrão aberta, URL e voltar do navegador, link direto, "Nova atividade" na linha das abas); `atividades-internas.logica.test.ts › a aba na URL`; `e2e/atividades-internas.spec.ts › duas abas: Padrão do Pulse \| Da empresa…` |
| 2 | `configuracoes.atividades.integracao.test.tsx › padrão do Pulse › tem a chave de ligar e o editar; não tem excluir` e `› editar mostra só centro de custo e quem lança…`; `atividades-internas.logica.test.ts › o que cada uma permite` |
| 3 | `configuracoes.atividades.integracao.test.tsx › desligar e religar grava só o ligado`; `e2e/atividades-internas.spec.ts › desligar uma padrão…`; banco r3 |
| 4 | `configuracoes.atividades.integracao.test.tsx › editar mostra só centro de custo e quem lança…`; `atividades-internas.logica.test.ts › salvar uma padrão manda só o centro e quem lança`; banco r4 |
| 5 | `configuracoes.atividades.integracao.test.tsx › da empresa` (criar, nome de padrão, excluir com botão vermelho); `configuracoes.atividades.integracao.test.tsx › "Nova atividade" na aba Padrão do Pulse cria uma da empresa e leva à aba Da empresa…`; `e2e/atividades-internas.spec.ts › "+ Nova atividade" na aba Padrão do Pulse cria…`; banco r5, r6, r7 |
| 6 | backfill do ensaio e da aplicação (tabela acima); `atividades-internas.logica.test.ts › normalização do nome`; banco r11 |
| 7 | banco r10 |
| 8 | banco r1, r2, r8, r9; `configuracoes.atividades.integracao.test.tsx › erro do banco` |

**Front:** `ActivityTypesSettings.tsx` (duas abas na URL, `lerAbaDasAtividades` e
`parametrosDaAbaDasAtividades` em `src/lib/atividadesInternas.ts`, enum `AbaDasAtividades`), `TabelaDeAtividades.tsx` (a mesma tabela nos
dois, colunas alinhadas, excluir só na da empresa), `ActivityTypeFormDialog.tsx` (na padrão, só
centro e quem lança; na da empresa, recusa o nome de uma padrão), `DeleteActivityTypeDialog.tsx`
(botão `destructive`), `useActivityTypes.ts` (na padrão, o update manda só centro e quem lança; erros
por `mensagemParaUsuario`), regras em `src/lib/atividadesInternas.ts`, tipos em
`src/types/atividadeInterna.ts`.

**Testes:** unidade 13, integração do front 13, ponta a ponta 3 (depois das abas, 02/12/2026);
`npx vitest run` com só as 15 falhas antigas do `main`.

- **Commits / PR:** branch `feat/us-0079-atividades-padrao` (sem PR).
- **Implantada em:** migration aplicada em produção em 02/12/2026; front aguarda o PR.
