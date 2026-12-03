# US-0043 — Encerrar o projeto decidindo a renovação e entregando os resultados

- **Status:** Em desenvolvimento
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Portfólio de projetos
- **Prioridade:** 2
- **Aprovada por / em:** Victor Couto, 02/12/2026 (refino das ressalvas)
- **Depende de:** US-0045 (empresa e cliente num cadastro só), pronta
- **Relacionadas:** US-0022, US-0035, US-0037, US-0038, US-0039, US-0045, ADR-0019, ADR-0021, ADR-0027, ADR-0040, ADR-0049

> **Revisada em 02/12/2026** como a história 5.4 do roadmap de 25/11
> (`prd/refino-fluxo-comercial-a-projeto.md`): a decisão de renovação e os entregáveis valem só
> para a linha Projetos; a renovação vira projeto novo pela Oportunidade de expansão. Governo e
> Fomento têm épicos próprios: Governo ganha portfólio e menu próprios, para onde migram os projetos
> do Sebrae, e os de Lei do Bem migram para o Fomento (Victor, 02/12/2026).

## Descrição

**Como** GP de um projeto da linha Projetos, ou admin,
**quero** decidir a tempo se o projeto vai ter continuidade e concluí-lo só depois de entregar
os resultados ao cliente, o value book e o case,
**para** que nenhum cliente termine o projeto sem uma conversa de renovação e todo projeto
concluído deixe registrado o que entregou.

### Contexto

Hoje o fim do projeto não tem um ritual:

- O quadro do Portfólio já tem a coluna Encerramento, preenchida pela data: o projeto aparece
  nela nos últimos 20 dias antes da data de fim e depois dela (US-0035).
- O cabeçalho do projeto ainda mostra cinco fases, com Apresentação de Resultados e
  Aprendizado e Case como fases.
- Para concluir, basta arrastar o card para Concluído e informar a data. Nada pede os
  resultados, o value book ou o case.
- Ninguém é lembrado de conversar sobre a renovação antes do fim. A continuidade depende da
  memória do GP e do comercial.

A nova experiência:

- O projeto passa a ter quatro fases: Planejamento → Entrega de Valor → Encerramento →
  Concluído. Apresentação dos resultados e case viram entregáveis do Encerramento.
- 45 dias antes do fim, o GP decide a continuidade: abre uma Oportunidade de renovação no
  Pipeline ou confirma que o projeto encerra.
- Concluir é uma ação no projeto, liberada só com os três entregáveis prontos.

Protótipo: `prototipos/portfolio-de-projetos.html`, tela "Em Encerramento"
(https://claude.ai/artifact/TAaDNbHEnW1nASwtTaGPPk). Onde a história e o protótipo divergem,
vale a história: no protótipo os três entregáveis são caixas de marcar, e aqui o primeiro
é a confirmação do GP de que os resultados estão atualizados e os outros dois pedem o arquivo.

### Escopo

- Inclui:
  - stepper do cabeçalho com quatro fases;
  - decisão de renovação (abrir Oportunidade ou confirmar que encerra);
  - Oportunidade de renovação aberta pelo projeto, inclusive por GP sem acesso à Prospecção;
  - três entregáveis de encerramento com prazo;
  - "Concluir projeto" no projeto, só com os três entregáveis;
  - pendências de renovação e de entregáveis no sino do card e na Visão Geral (US-0037);
  - fim do arrasto para Concluído no quadro;
  - "Reabrir projeto" do admin, que devolve o projeto concluído ao Encerramento.
- Não inclui:
  - a decisão de renovação e os entregáveis dos projetos das linhas Governo e Fomento, que seguem
    em épicos próprios (a Lei do Bem renova no card do ano-base, no épico de Fomento). Enquanto
    esses projetos estão no Portfólio de projetos, até migrarem para os portfólios de Governo e
    de Fomento, valem para eles o stepper (cenário 1), "Concluir projeto" sem exigir os
    entregáveis (cenário 11), o fim do arrasto para Concluído (cenário 13) e "Reabrir projeto"
    (cenário 14);
  - a decisão de renovação e os entregáveis do projeto contínuo, sem data de fim, que renova o
    contrato pela data de renovação, e do projeto interno e do produto interno (ADR-0049), que não
    têm cliente para renovar. Eles concluem por "Concluir projeto", sem os entregáveis
    (cenário 12a);
  - visão do membro e matriz de permissões do protótipo, que serão histórias próprias;
  - gerar o value book ou o case (há skills para isso fora do Pulse);
  - ferramenta nova no MCP. O arquivo fica identificável no Pulse para o MCP achar, mas
    ensinar o MCP a perguntar "qual o value book do projeto X" é outra história.

## Critérios de aceite

**Cenário 1: quatro fases no cabeçalho**

- **Dado** qualquer projeto de cliente, de qualquer linha;
- **Quando** abro o projeto;
- **Então** o stepper mostra Planejamento → Entrega de Valor → Encerramento → Concluído;
- **E** o projeto está em Encerramento quando faltam 20 dias ou menos para a data de fim, ou
  quando a data de fim já passou e ele não foi concluído (mesma regra da coluna do quadro,
  US-0035);
- **E** projetos gravados nas fases antigas Apresentação de Resultados ou Aprendizado e Case
  aparecem como Encerramento.

**Cenário 2: hora de decidir a renovação**

- **Dado** um projeto da linha Projetos, não contínuo, em Entrega de Valor ou Encerramento, com
  45 dias ou menos até a data de fim;
- (a linha não vem do nome: cada linha do catálogo ganha a marca `service_lines.portfolio`
  ('projetos' | 'governo' | 'fomento'; nasce 'projetos'), no modelo de `services.regra_de_fit`
  (US-0047). É da linha Projetos todo projeto de cliente cujo serviço não está numa linha marcada
  como Governo ou Fomento: o da linha Projetos, o de linha antiga como Serviços Gerais, o de chave
  antiga sem linha no catálogo e o sem serviço. Em 02/12/2026, o Clube de Benefícios, em Serviços
  Gerais, é o caso real em produção.)
- **Quando** o GP do projeto ou o admin abre a Visão Geral;
- **Então** vê o bloco "Este projeto vai ter continuidade?" com "Abrir Oportunidade de
  renovação" e "Confirmar que encerra";
- **E** o card no Portfólio ganha a pendência "Decidir a renovação: o projeto termina em
  dd/mm/aaaa" no sino (US-0037).

**Cenário 3: projeto curto**

- **Dado** um projeto com menos de 45 dias entre o início e a data de fim;
- **Então** o bloco da renovação aparece desde o início do projeto.

**Cenário 4: abrir a Oportunidade de renovação**

- **Dado** o bloco da renovação;
- **Quando** o GP do projeto ou o admin escolhe "Abrir Oportunidade de renovação" e confirma;
- **Então** uma Oportunidade é criada no Pipeline da Prospecção para a empresa ligada ao
  cliente do projeto (US-0045):
  - na etapa Oportunidade qualificada;
  - com a alavanca Expansão;
  - com o GP do projeto como responsável;
  - ligada ao projeto de origem;
  - sem pessoa de contato (a Oportunidade exige só a empresa): o comercial completa;
- **E** a Oportunidade entra em Oportunidade qualificada sem a exigência do BANT comprovado
  (US-0038), por ser de cliente ativo — e essa é a única entrada NOVA dispensada na aplicação: a
  correção que volta de Ganho, Perda, Sem resposta ou Convertido já é dispensada pelo `WHEN` de
  20261124100000 e continua como está. A guarda do BANT passa a valer também no INSERT, hoje só no
  `UPDATE OF stage`, com a exceção da renovação e das cargas por service role (o seed do tenant demo, `supabase/functions/seed-demo-tenant`,
  cria Oportunidades já em `qualificado` sem evidência de BANT);
- **E** quem tem acesso para editar a Prospecção recebe no sino o aviso da renovação aberta,
  com o link da Oportunidade;
- **E** o bloco vira o aviso "Oportunidade de renovação aberta", com a data e quem abriu;
- **E** a pendência de renovação sai do sino;
- **E** o GP não precisa ter acesso à Prospecção. Abrir a renovação não lhe dá acesso ao resto
  do Pipeline.

**Cenário 4a: a empresa já tem outra Oportunidade em andamento**

- **Dado** que a empresa do cliente já tem outra Oportunidade em andamento no Pipeline (por
  exemplo, de outro serviço);
- **Quando** o GP abre a Oportunidade de renovação;
- **Então** a renovação é aberta mesmo assim, como no cenário 4;
- **E** o aviso no sino a quem edita a Prospecção diz que a empresa já tem outra Oportunidade em
  andamento, com o link dela.

**Cenário 5: confirmar que encerra**

- **Dado** o bloco da renovação;
- **Quando** o GP do projeto ou o admin escolhe "Confirmar que encerra" e confirma;
- **Então** nenhuma Oportunidade é aberta;
- **E** o bloco vira o aviso "Encerramento confirmado", com a data e quem confirmou;
- **E** a pendência de renovação sai do sino.

**Cenário 6: a renovação se decide uma vez**

- **Dado** um projeto com a renovação já decidida;
- **Então** as duas opções não aparecem de novo;
- **E** quem não é GP do projeto nem admin vê o aviso da decisão, sem os botões.

**Cenário 6a: o admin desfaz a decisão**

- **Dado** um projeto com a renovação decidida e ainda não concluído;
- **Quando** o admin escolhe "Desfazer decisão" no aviso e confirma;
- **Então** o bloco volta com as duas opções;
- **E** a pendência de renovação volta ao sino, se o projeto estiver na janela dos 45 dias;
- **E** a Oportunidade já aberta, se houver, continua no Pipeline: desfazer não a apaga;
- **E** com uma Oportunidade de renovação em andamento ligada ao projeto, "Abrir Oportunidade de
  renovação" não cria outra: o bloco mostra o link da que existe; se a ligada já se encerrou
  (Ganho ou Perda), abrir cria uma nova;
- **E** quem não é admin não vê "Desfazer decisão".

**Cenário 7: entregáveis de encerramento**

- **Dado** um projeto da linha Projetos em Encerramento;
- **Quando** o GP do projeto ou o admin abre a Visão Geral;
- **Então** vê "Entregáveis de encerramento · N de 3", com o prazo: uma semana depois da data
  de fim;
- **E** os três entregáveis são:
  1. Apresentação dos resultados (OKRs) ao cliente;
  2. Value book do projeto;
  3. Case interno do projeto.

**Cenário 8: resultados dos OKRs confirmados pelo GP**

- **Dado** o entregável "Apresentação dos resultados (OKRs)";
- **Quando** o GP do projeto ou o admin confirma que os resultados estão atualizados na aba
  Objetivos;
- **Então** o entregável fica pronto, mostrando quem confirmou e quando;
- **E** a confirmação não exige lançamento novo, porque um resultado-chave pode não ter
  evoluído;
- **E** o entregável mostra o atalho para a aba Objetivos, para conferir antes de confirmar.

**Cenário 8a: projeto sem resultado-chave**

- **Dado** um projeto sem nenhum resultado-chave cadastrado;
- **Quando** o projeto foi criado antes de 24/11/2026, data em que o planejamento guiado
  (US-0039) entrou em produção;
- **Então** o GP pode confirmar o entregável mesmo sem OKR;
- **E** quando o projeto foi criado a partir de 24/11/2026, o entregável pede "Cadastre os
  resultados-chave do projeto", com o atalho para a aba Objetivos, e só libera a confirmação
  depois do cadastro.

**Cenário 9: value book e case pelo arquivo**

- **Dado** o entregável "Value book" ou "Case interno";
- **Quando** o GP do projeto ou o admin envia o arquivo pelo próprio entregável;
- **Então** o arquivo vai para a pasta do projeto (no OneDrive, quando a pasta está vinculada;
  senão, nos arquivos do Pulse, ADR-0019);
- **E** o entregável fica pronto, mostrando o nome do arquivo, quem enviou e quando;
- **E** o Pulse guarda qual arquivo é o value book e qual é o case do projeto, para o MCP e
  as pessoas acharem depois;
- **E** trocar o arquivo substitui o entregável, e o anterior continua na pasta.

**Cenário 10: prazo dos entregáveis**

- **Dado** um projeto em Encerramento com entregável faltando;
- **Então** o sino do card mostra "Entregáveis de encerramento até dd/mm/aaaa";
- **E** depois do prazo, a pendência aparece como atrasada.

**Cenário 11: concluir o projeto**

- **Dado** um projeto da linha Projetos com os três entregáveis prontos, ou um projeto de Governo,
  Fomento, contínuo ou interno (cenário 12a);
- **Quando** o GP do projeto ou o admin clica em "Concluir projeto";
- **Então** abre a confirmação com um calendário para escolher a data de conclusão, já
  preenchida com hoje, porque o GP pode ter esquecido de concluir no dia;
- **E** a data de conclusão não pode ser futura nem anterior ao início do projeto;
- **E** a data de conclusão é diferente da data de fim do projeto, que foi informada na
  abertura e não muda;
- **E** ao confirmar, o projeto vai para Concluído com a data escolhida;
- **E** aparece na coluna Concluído do ano no Portfólio;
- **E** daqui em diante só o admin edita o projeto.

**Cenário 12: concluir sem os entregáveis**

- **Dado** um projeto da linha Projetos com algum entregável faltando;
- **Então** "Concluir projeto" fica desabilitado, com o aviso do que falta.

**Cenário 12a: projeto fora da renovação e dos entregáveis**

- **Dado** um projeto cujo serviço está numa linha marcada Governo ou Fomento (até migrar para o
  portfólio dele), um projeto contínuo ou um projeto interno;
- **Então** o bloco de renovação e o de entregáveis não aparecem;
- **E** "Concluir projeto" fica habilitado, com o calendário do cenário 11.

**Cenário 13: sem arrasto para Concluído**

- **Dado** o quadro do Portfólio;
- **Quando** arrasto um card para Concluído;
- **Então** o card não muda de coluna e o aviso diz que se conclui no projeto, com os
  entregáveis.

**Cenário 14: reabrir projeto concluído**

- **Dado** um projeto concluído;
- **Quando** o admin escolhe "Reabrir projeto" e confirma;
- **Então** o projeto volta para Encerramento;
- **E** a data de conclusão é apagada;
- **E** os entregáveis e a decisão de renovação continuam como estavam, inclusive a confirmação
  dos OKRs: o GP só confirma de novo se quiser;
- **E** o GP pode corrigir o que faltou e concluir de novo;
- **E** quem não é admin não vê "Reabrir projeto".

## Decisões (Victor Couto, 24/11/2026)

- Quatro fases no cabeçalho, Planejamento → Entrega de Valor → Encerramento → Concluído.
  Apresentação dos resultados e case viram entregáveis. Concluir só no projeto, sem arrastar.
- O GP do projeto (ou o admin) abre a Oportunidade de renovação pelo projeto, sem ganhar acesso
  geral à Prospecção, e fica como responsável do card.
- A Oportunidade de renovação entra em Oportunidade qualificada, com a alavanca Expansão, que
  já existe na lista.
- Entregáveis: value book e case são arquivos enviados ao Pulse, para o MCP achar o artefato.
- Do protótipo (tela "Em Encerramento"): aviso 45 dias antes do fim, ou no início para projeto
  mais curto; vale para qualquer tipo de conta (Âncora, Ponte ou Satélite); prazo dos
  entregáveis uma semana depois da data de fim; depois de concluído, só o admin edita.
- Entregável de OKRs (refinamento, 24/11/2026): é a confirmação do GP de que os resultados
  estão atualizados, para todo projeto, sem exigir lançamento, porque o OKR pode não ter
  evoluído. Projeto criado antes da US-0039 (24/11/2026) confirma mesmo sem resultado-chave.
- Reabrir: botão "Reabrir projeto" só do admin; o projeto volta ao Encerramento.
- Data de conclusão: o GP escolhe num calendário ao concluir, com hoje sugerido. É diferente
  da data de fim do projeto.
- A renovação nasce em Oportunidade qualificada sem o BANT comprovado (US-0038), por ser
  cliente ativo. Quem edita a Prospecção é avisado no sino.
- Empresa e cliente: unificar o cadastro na empresa antes desta história (US-0045). A empresa
  da renovação é a ligada ao cliente do projeto.

## Decisões (Victor Couto, 02/12/2026)

- A decisão de renovação e os entregáveis valem só para a linha **Projetos**. Governo e Fomento
  ficam com os épicos próprios; os projetos dessas linhas que ainda estão no Portfólio de projetos
  concluem por "Concluir projeto", sem os entregáveis.
- Projeto de cliente em linha antiga (Serviços Gerais, Ventures), com chave antiga sem linha no
  catálogo ou sem serviço segue a linha Projetos: só Governo e Fomento ficam de fora, porque têm
  épico próprio.
- Governo terá portfólio próprio, num menu separado, com fluxo próprio: os projetos do Sebrae migram
  para lá, e os de Lei do Bem migram para o Fomento.
- Empresa com outra Oportunidade em andamento: a renovação abre mesmo assim, e o aviso ao comercial
  diz que já existe outra (cenário 4a).
- A decisão de renovação é única para o GP; o admin pode desfazer (cenário 6a).
- Data de conclusão entre o início do projeto e hoje; a confirmação dos OKRs continua depois de
  reabrir (cenários 11 e 14).

## Pontos em aberto

Nenhum. As hipóteses e as provocações de 24/11 foram decididas em 02/12/2026 (acima).

## Contexto técnico

- **Objetivo observável:**
  - projeto de cliente com decisão de renovação registrada antes do fim;
  - conclusão só com os três entregáveis;
  - value book e case achados como arquivos do projeto.
- **Termos do domínio:**
  - Oportunidade e Pipeline (nunca Lead, CRM ou Funil);
  - Oportunidade qualificada;
  - alavanca Expansão (`expansao`);
  - Ganho;
  - fase do portfólio (`projects.portfolio_stage`);
  - coluna Encerramento (derivada da data);
  - entregável de encerramento.
- **Comportamento atual:**
  - PROVADO: as fases gravadas são cinco (`PortfolioStage` em `src/types/portfolio.ts`).
  - PROVADO: a coluna Encerramento do quadro é derivada da data (`boardColumnOf` e
    `isInClosingWindow` em `src/lib/portfolioBoard.ts`, janela de 20 dias).
  - PROVADO: o stepper de cinco fases fica em `StageStepper`
    (`src/components/projects/detail/ProjectHeader.tsx`), ainda com as cinco fases em 02/12/2026;
    o quadro já tem quatro colunas desde a US-0035.
  - PROVADO: a linha do projeto sai do serviço gravado em `projects.service_line`, resolvido pelo
    catálogo (`servicoDoProjeto` em `src/lib/catalogo`, US-0048).
  - PROVADO: a Oportunidade (`prospects`) exige `company_id`; `contact_id` e `owner_id` são
    opcionais.
  - PROVADO: a conclusão é pelo arrasto para Concluído, com a data
    (`src/components/portfolio/PortfolioKanbanBoard.tsx`, diálogo "Concluir projeto?").
  - PROVADO: o projeto liga à Oportunidade de origem por `projects.prospect_id`.
  - PROVADO: o lançamento de resultado-chave grava em `key_result_history`
    (`src/hooks/useProjectOKRs.ts`); a confirmação do entregável não depende dele.
  - PROVADO: a US-0039 entrou em produção em 24/11/2026 (PR #105); o corte de "projeto
    antigo" usa a data de criação do projeto (`projects.created_at`).
  - PROVADO: o BANT só é exigido no `BEFORE UPDATE OF stage` de `prospects`
    (`20261124100000_bant_para_qualificar.sql`).
  - PROVADO: o GP não tem `prospeccao:editar` (`.harness/capability-matrix.md`).
- **Comportamento esperado:** cenários 1 a 14, com 4a, 6a e 12a.
- **Superfícies conhecidas:**
  - cabeçalho do projeto (stepper);
  - Visão Geral do projeto (blocos de renovação e de entregáveis);
  - quadro do Portfólio (arrasto, sino e coluna Concluído);
  - pendências (`src/lib/portfolioBoard.ts` e US-0037);
  - Prospecção (criação da Oportunidade e aviso no sino a quem tem `prospeccao:editar`);
  - empresa ligada ao cliente (`prospect_companies.client_id`), garantida pela US-0045;
  - aba Arquivos e pasta do OneDrive (ADR-0019);
  - MCP og-pulse-drive (`list_project_folder`, `list_project_okrs`), só para conferir que o
    arquivo é achável.
- **Restrições e padrões aplicáveis:**
  - Feature nova nasce com a capacidade que governa o acesso, no mesmo commit: valor em
    `capabilities`, linha na `capability-matrix.md` e RLS (ADR-0027, `boundaries.md`).
  - Criar a Oportunidade por quem não tem `prospeccao:editar` passa por caminho próprio e
    restrito ao projeto que a pessoa gere. Se for função `security definer`, precisa da
    guarda de tenant (ADR-0021).
  - Schema só por migration versionada, com horário depois da última aplicada em produção.
  - UI no Design System (`patterns/design-system.md`); pendências no formato da US-0037.
- **Riscos para investigar:**
  - GP criando Oportunidade sem acesso à Prospecção (autorização e tenant);
  - duplicidade se dois cliques ou duas pessoas decidirem a renovação ao mesmo tempo;
  - envio para o OneDrive falhando ou sem pasta vinculada;
  - projetos antigos nas fases Apresentação de Resultados e Aprendizado e Case;
  - reabrir: o que acontece com a data de conclusão e com receitas e indicadores do ano que
    contam projetos concluídos;
  - o atalho de BANT da renovação não pode virar caminho para qualificar outras
    Oportunidades sem BANT;
  - telas que leem `portfolio_stage` (timesheet, alocação, Meus Projetos, relatórios de
    receita) e o que passam a mostrar.
- **Provas esperadas:**
  - regra de quando aparece a renovação (45 dias, projeto curto, contínuo e interno fora);
  - Oportunidade criada uma vez só, com etapa, alavanca, responsável e origem certos;
  - GP sem Prospecção consegue abrir a renovação e não consegue mais nada no Pipeline;
  - entregável de OKRs pela confirmação do GP, e projeto novo sem resultado-chave bloqueado;
  - data de conclusão escolhida, separada da data de fim;
  - data de conclusão recusada no futuro e antes do início do projeto;
  - "Desfazer decisão" só do admin, com o bloco e a pendência de volta, e sem segunda
    Oportunidade ao abrir a renovação de novo;
  - projeto de Governo ou Fomento, contínuo ou interno sem os blocos de renovação e de
    entregáveis, concluído pelo calendário; projeto de linha antiga ou sem serviço com os dois
    blocos;
  - "Reabrir projeto" só do admin, de volta ao Encerramento;
  - aviso no sino de quem edita a Prospecção;
  - entregáveis de arquivo registrados;
  - "Concluir projeto" só com os três;
  - arrasto para Concluído recusado;
  - projeto concluído editável só pelo admin.
  - renovação em Oportunidade qualificada sem o BANT, e o BANT continua exigido em qualquer
    outra entrada nessa etapa, por mudança de etapa ou por Oportunidade criada já qualificada, menos
    a correção que volta de Ganho, Perda, Sem resposta ou Convertido, dispensada desde a US-0038.
- **Fora do escopo:** renovação e entregáveis das linhas Governo e Fomento, de projeto contínuo, de
  projeto interno e de produto interno (todos concluem pelo cenário 12a); visão do membro;
  matriz de permissões; gerar value book ou case; ferramenta nova no MCP.

## Implementação

> Preenchido ao implantar. Todo cenário aponta para a prova.

Branch `feat/us-0043-encerramento-com-renovacao`. Migrations `20261203110000_renovacao_do_projeto`,
`20261203111000_entregaveis_de_encerramento` e `20261203112000_concluir_e_reabrir_projeto` (rollbacks em
`supabase/rollback/`); ensaio em produção em `supabase/tests/us-0043-encerramento.sql` (r00 a r28, com r10b e r12b), rodado em 03/12/2026
dentro de BEGIN…ROLLBACK: os 31 casos passaram. Em produção nenhum GP de projeto da linha Projetos
está sem a Prospecção (o perfil Gerente nasce com ela); o preparo do ensaio cria esse GP dentro da
transação, com a exceção individual que nega `prospeccao:ler` e `prospeccao:editar`.
Testes: `src/test/encerramento.regras.test.ts` (regras), `src/test/encerramento.telas.test.tsx` (telas por
capacidade), `src/test/portfolio.kanban.test.tsx` (quadro) e `e2e/encerramento-com-renovacao.spec.ts`
(fluxo no Supabase falso) e `src/test/encerramento.situacao.test.tsx` (a página espera o catálogo antes de
decidir a linha).
Linha do projeto (decisão de 02/12/2026): `projeto_no_encerramento_com_renovacao` e
`segueALinhaProjetos` deixam fora só as linhas marcadas Governo e Fomento na coluna nova
`service_lines.portfolio` (`PORTFOLIOS_COM_EPICO_PROPRIO`), não pelo nome, que o admin renomeia; linha
antiga, chave antiga sem linha e projeto sem serviço seguem a linha Projetos. A migration marca as linhas
hoje chamadas Governo e Fomento (ensaio r28: 1 e 1 em produção); a escolha na tela do catálogo entra com
os épicos de Governo e Fomento. Ensaio r27: renomear a linha de Fomento não muda a regra.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1. Quatro fases no cabeçalho | regras: "cenário 1" (Encerramento pela data, fases antigas, planejamento, concluído e contínuo); telas: "cenário 1: o cabeçalho tem quatro fases"; e2e: fases e a atual no primeiro teste. Só a exibição muda: o dado gravado continua com as cinco fases |
| 2. Hora de decidir a renovação | regras: "cenários 2 e 3" (45 dias, só em Entrega de Valor ou Encerramento, contínuo e interno fora) e "segue a linha Projetos" (Serviços Gerais, sem linha e sem serviço entram; Governo e Fomento não); ensaio r24 (29 projetos de linha antiga ou sem linha: entram) e r25 (6 de Governo e Fomento: fora) e "pendências no sino" ("Decidir a renovação: o projeto termina em dd/mm/aaaa"); telas: Visão Geral "em Entrega de Valor, na janela dos 45 dias", "fora da janela", "fora da linha Projetos, contínuo ou interno"; e2e: pendência na Visão Geral |
| 3. Projeto curto | regras: "projeto curto (menos de 45 dias) mostra o bloco desde o início" |
| 4. Abrir a Oportunidade de renovação | telas: "abrir a Oportunidade pede confirmação e grava a decisão de renovação", "decidida, vira o aviso com a data e quem decidiu"; e2e: abre, vira o aviso e a pendência sai; ensaio r01 (GP sem `prospeccao:editar`), r07 (Oportunidade qualificada, Expansão, GP responsável, sem contato, empresa do cliente, ligada ao projeto), r08 (aviso a quem edita a Prospecção), r04 e r05 (o GP não lê nem qualifica o Pipeline), r10 (o BANT continua exigido para qualificar outra) e r10b (Oportunidade criada pela API já qualificada é recusada pelo BANT: gatilho `prospects_exige_bant_ao_nascer_qualificada`, BEFORE INSERT para `authenticated`; a renovação passa por nascer na função definer) |
| 4a. Empresa com outra Oportunidade em andamento | `avisar_renovacao_aberta` (20261203110000): a renovação abre e um segundo aviso aponta para a outra; ensaio r08 (`avisos_de_outra_em_andamento`, quando a empresa escolhida tem outra) |
| 5. Confirmar que encerra | telas: "confirmar que encerra pede confirmação e grava a decisão de encerrar"; e2e: "GP confirma que o projeto encerra" |
| 6. A renovação se decide uma vez | telas: "decidida … sem as opções", "quem não é GP nem admin vê o aviso da decisão, sem botões"; ensaio r02 (segunda decisão recusada), r09 (uma renovação só); índice único `project_renovacoes_uma_valendo` e trava do projeto |
| 6a. O admin desfaz a decisão | telas: "o admin vê Desfazer decisão, vermelho, com confirmação", Visão Geral "o admin vê Desfazer decisão; o GP não"; regras: "desfeita, volta"; ensaio r06 (GP recusado), r11 (admin desfaz), r12 (decidir de novo reaproveita a mesma Oportunidade, que continuou no Pipeline), r12b (com a ligada em Perda, decidir de novo cria uma nova) |
| 7. Entregáveis de encerramento | telas: "mostra N de 3, o prazo e os três entregáveis"; regras: "prazo uma semana depois da data de fim" |
| 8. Resultados confirmados pelo GP | telas: "confirmar os resultados não pede lançamento", "o atalho abre a aba Objetivos"; e2e; ensaio r15 |
| 8a. Projeto sem resultado-chave | regras: "cenário 8a" (corte de 24/11/2026 no fuso da empresa); telas: "pede o cadastro e não deixa confirmar", "projeto antigo … confirma mesmo assim"; `confirmar_resultados_do_projeto` recusa no banco |
| 9. Value book e case pelo arquivo | telas: "enviar o value book manda o arquivo pelo próprio entregável", "pronto, mostra o arquivo, quem enviou e quando, e oferece trocar"; e2e: os dois arquivos nos arquivos do Pulse; ensaio r16, r17 |
| 10. Prazo dos entregáveis | regras: "Entregáveis de encerramento até" o prazo e "atrasada depois do prazo" |
| 11. Concluir o projeto | telas: calendário em hoje entre o início e hoje, "conclui com a data escolhida, diferente da data de fim", data futura ou antes do início travam; regras: "cenário 11"; e2e: conclui e vai para Concluído; ensaio r18, r19, r20 |
| 12. Concluir sem os entregáveis | telas: "desabilitado com o aviso do que falta"; regras: "concluir só com os três"; e2e; ensaio r13 (pela função) e r14 (UPDATE direto do front em produção) |
| 12a. Fora da renovação e dos entregáveis | telas: "Governo ou Fomento: concluir não pede entregável", "contínuo e interno: sem entregáveis, concluir fica liberado", "linha antiga segue a linha Projetos: sem entregáveis, concluir fica travado", Visão Geral "fora da linha Projetos, contínuo ou interno, nada aparece" (Fomento); `encerramento.situacao.test.tsx`; ensaio r26 (o admin conclui um projeto de Fomento sem entregáveis) |
| 13. Sem arrasto para Concluído | quadro: "arrastar para Concluído não conclui e avisa que se conclui no projeto", "arrastar sobre um card de Concluído também não conclui" |
| 14. Reabrir projeto concluído | telas: "o admin vê Reabrir projeto; o GP não", "projeto arquivado não se reabre"; quadro: "projeto concluído não sai de Concluído pelo quadro"; regras: reaberto é Encerramento; e2e: "admin reabre"; ensaio r21 (GP recusado), r22, r23 (Encerramento, sem data, entregáveis e decisão mantidos) |
| Depois de concluído, só o admin edita | regra que já existia em `ProjectDetail` (`canEdit`), provada em `project-detail.pm-permissions.test.tsx`; e2e: aviso de projeto concluído e sem "Reabrir" para o GP |
| Capacidade (ADR-0027) | `projeto:reabrir` em 20261203110000, espelhando `projeto:gerir-qualquer`; linha na `capability-matrix.md`; `capability-access.test.ts` |
