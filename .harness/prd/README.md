# PRD — Pulse

Fonte de verdade do **que** o produto faz. As decisões de **como** ficam nos ADRs
(`../adr/`), as regras de negócio no glossário (`../domain-glossary.md`) e quem
acessa cada coisa na matriz de capacidades (`../capability-matrix.md`). Antes de
mudar comportamento, consulte as histórias aprovadas e os ADRs, para não passar
por cima de critério ou decisão já tomada.

Esta pasta segue o modelo do PRD do Origami Buds. O fluxo ainda não está
registrado em ADR no Pulse: vale propor um, como o ADR-0007 do Buds.

## Visão

O Pulse é a plataforma operacional da Origami e um produto para vender a outras empresas de
serviço: comercial, projetos, fomento, governo, pessoas, financeiro, contábil, estratégia, a área de cada
pessoa e configuração num lugar só (`../context.md`).

### Módulos e pipes (Victor Couto, 03/12/2026)

A lógica do sistema. Toda história, módulo melhorado ou módulo novo segue este mapa.

**Módulos de negócio** (o que a empresa vende e executa):

| Módulo | Para quê |
|---|---|
| **Comercial** | Vender: Prospecção, Pipeline, Oportunidade, orçamento, Ganho. Vende projetos e também fomento para clientes |
| **Projetos** | Executar os projetos vendidos: portfólio, planejamento, equipe, horas, custos, encerramento |
| **Fomento** | Buscar fomento para clientes (vendido no Comercial) e editais para a própria empresa, num pipe próprio |
| **Governo** | Buscar editais de governo, participar e executar os projetos ganhos |
**Áreas de suporte** (da empresa como um todo, não de cada módulo de negócio; Victor Couto,
03/12/2026):

| Área | Para quê |
|---|---|
| **Pessoas** | Gestão de pessoas da empresa |
| **Financeiro** | Gestão financeira da empresa |
| **Contábil** | Gestão contábil da empresa |
| **Estratégia** | OKRs da empresa e OKRs das linhas de serviço |

**E ainda:**

| Módulo | Para quê |
|---|---|
| **Minha área** | O que é da pessoa: lançar horas, bater ponto, pedir reembolso, agendar férias, ver o holerite |
| **Configuração do admin** | A conta: regras, perfis, catálogo, configurações |

**Análises:** cada módulo de negócio tem as suas (horas e resultado em Projetos, por exemplo); as
áreas de suporte olham a empresa inteira (folha e custo/hora em Pessoas, a análise financeira no
Financeiro), e uma área à parte mostra a empresa como um todo, cruzando os módulos.

**Para encaixar — produtos e projetos internos.** O que a empresa desenvolve para ela mesma
(produto interno, projeto interno) não é vendido no Comercial. Falta decidir em que módulo vive,
como as pessoas lançam horas nele e como o custo cai no centro de custo correto (ADR-0031, ADR-0035,
ADR-0049). Vai ser refinado no épico "Projetos e produtos internos" (épico 7 de 25/11, ordem 3 do
roadmap).

**Venda por módulo:** a arquitetura pensa em módulos, porque a venda será assim (a conta liga o que
contratou). Por ora o Pulse segue só com o uso da Origami: a contratação por módulo não entra no
roadmap agora.

| Pipe | Módulos | Caminho |
|---|---|---|
| **Projetos** | Comercial → Projetos | A Oportunidade é vendida no Comercial e executada em Projetos |
| **Fomento para clientes** | Comercial → Fomento | A Oportunidade de fomento é vendida no Comercial e gerida no Fomento |
| **Fomento da própria empresa** | Fomento | Pipe específico dentro do Fomento, para os editais da própria empresa |
| **Governo** | Governo | Do edital à execução, tudo dentro do Governo; não passa pelo Comercial |

Consequências para o backlog:

- toda história declara o **módulo** e, quando faz parte de um, o **pipe** (template);
- passagem entre módulos (Comercial → Projetos, Comercial → Fomento) é história própria, com o que
  vai de um módulo ao outro;
- o edital de governo não é Oportunidade do Pipeline comercial: tem pipeline próprio no Governo;
- o que vale só para a Origami entra como configuração da conta, porque o produto também é vendido.

## Regras do fluxo

1. Toda mudança de interação com o usuário nasce como **história pequena e
   testável** em `stories/`, no formato do `template.md`.
2. **A pasta é o status.** Cada história fica na pasta do seu status
   (`stories/README.md`); mudar o status = `git mv` + linha **Status** do
   cabeçalho, no mesmo commit.
3. Desenvolvimento só começa com a história **Pronta para desenvolver**, ou
   seja, aprovada pelo tech lead ou PO.
4. Uma história só fica **Pronto** quando todos os cenários têm prova (teste
   automatizado ou evidência registrada) e o CI está verde.
5. Mudar o comportamento de uma história pronta exige história nova, que cita
   e substitui a anterior (a antiga vai para **Arquivada**). Nunca se reescreve
   uma história pronta.
6. Toda história declara o **módulo** e, quando houver, o **pipe** do mapa da
   Visão (Victor Couto, 03/12/2026). História que não cabe no mapa volta para
   refino antes de virar código.

### Status (= pasta)

| Pasta | Status | Significado |
|---|---|---|
| `1-a-fazer/` | A fazer | Registrada, sem refinamento iniciado, ou adiada |
| `2-em-refinamento/` | Em refinamento | Em discussão, com decisões pendentes |
| `3-pronta-para-desenvolver/` | Pronta para desenvolver | Aprovada, ainda não iniciada |
| `4-em-desenvolvimento/` | Em desenvolvimento | Em código, ou com prova pendente |
| `5-pronto/` | Pronto | Cenários provados e CI verde; aguarda implantação |
| `9-arquivadas/` | Arquivada | Substituída ou descartada (motivo na história) |

## Perfis

Os perfis do Pulse são capacidades, não papéis (ADR-0027). As histórias citam a
capacidade que governa a ação.

- **Pessoa do comercial:** tem `prospeccao:ler` para ver e `prospeccao:editar`
  para classificar e abrir oportunidade.
- **GP ou admin:** tem `financeiro:ler` para ver custo, margem e despesas do
  projeto. O custo de mão de obra por pessoa é só do admin ou do GP do próprio
  projeto.

## Roadmap (Victor Couto, 02/12/2026)

A ordem de desenvolvimento. Substitui a ordem do roadmap de 25/11
(`refino-fluxo-comercial-a-projeto.md`), que segue valendo como detalhe dos épicos 4, 5, 6 e 7. Cada
épico é refinado até as histórias ficarem PRONTAS antes de virar código, um refino por vez.

| Ordem | Épico | O que entra | Situação |
|---|---|---|---|
| 1 | Correções | US-0083: a grade do timesheet para de se redesenhar sozinha; US-0085: custos, parcelas, horas e exclusão do projeto só por quem pode | Pronto: US-0083 no ar (Lucas, #162) e Cenário 3 provado (#163); US-0085 no ar (#165) |
| 2 | Portfólio de projetos | US-0043 (encerramento com renovação), US-0086 (visão do membro), US-0087 (telas seguem as capacidades), US-0088 (cancelado conta até o cancelamento) e US-0089 (Portfólio para todos, valores só com o financeiro) | Em desenvolvimento: as cinco refinadas e aprovadas (02 e 03/12/2026) |
| 3 | Do Pipeline ao fim do projeto | Épico 4 (Do Pipeline ao projeto), épico 5 (Portfólio de Projetos, menos o 5.4, que é a US-0043 da ordem 2, e menos o Portfólio de Governo, que vai para a ordem 5) e épico 7 (projetos e produtos internos), do roadmap de 25/11 | Histórias a escrever |
| 4 | Fomento | Pipeline de Fomento, que nasce no Pipeline comercial com gestão própria, e o portfólio de Fomento (épico 6 de 25/11), para onde migram os projetos de Lei do Bem | A refinar |
| 5 | Governo | Menu próprio, com pipeline de editais e portfólio de Governo com fluxo próprio, para onde migram os projetos do Sebrae | A refinar |
| 6 | Meu espaço sem Kanban, Agenda e E-mails | Saem as páginas Meu Kanban, Agenda e E-mails do Meu espaço | A refinar |
| 7 | Projetos sem agenda e e-mail | Saem as abas de agenda e de e-mail dos projetos | A refinar |
| 8 | Férias lançadas pelo sistema | Já aberto (25/11) | A refinar |
| 9 | Solicitação de reembolso | O reembolso volta ao produto | A refinar |
| 10 | Minha área | Reembolso, timesheet e bater ponto num lugar só da pessoa | A refinar |

Fora da ordem por enquanto: US-0082 (perfil Administrativo) e US-0084 (painel do admin separado de
"Minha conta", que conversa com a Minha área), as próximas levas do padrão de botões, a TD-0034
(pacote do app por tela) e as US-0027, US-0029, US-0030 e US-0032 (Custos do projeto), em
`4-em-desenvolvimento/` até o Victor conferir na tela os cenários pendentes.

## Épicos e histórias

### Empresas da Receita (aberto em 2026-11-15)

A tela Comercial > Empresas deixa de listar só as contas que já estão na
Prospecção. Ela passa a consultar uma base própria, montada pelo Victor numa VPS,
com os dados abertos da Receita, a RAIS e a dívida ativa da PGFN. O time comercial
filtra essa base, avalia cada empresa e abre oportunidade para as que valem a
conversa. A oportunidade nasce em **A abordar** no Pipeline.

- **Protótipo:** `prototipos/empresas-da-receita.html` (abre direto no navegador).
  Versão publicada, privada até ser compartilhada:
  https://claude.ai/artifact/9y8hstXtxwHzkYwGx32wdw
- **Amostra do protótipo:** 70 matrizes ativas reais da base, lidas em 2026-11-15.

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0001](stories/5-pronto/US-0001-tecnica-pulse-le-a-base-da-receita.md) | O Pulse lê a base da Receita com segurança e rapidez | Técnica | Pronto | Pronta com ressalvas |
| [US-0002](stories/5-pronto/US-0002-comercial-ver-empresas-da-base-da-receita.md) | Ver as empresas da base da Receita na tela Empresas | Pessoa do comercial | Pronto | Pronta |
| [US-0003](stories/5-pronto/US-0003-comercial-filtrar-empresas.md) | Filtrar as empresas pelo que importa para a Origami | Pessoa do comercial | Pronto | Pronta |
| [US-0004](stories/5-pronto/US-0004-comercial-recolher-os-filtros.md) | Recolher os filtros para ver mais da lista | Pessoa do comercial | Pronto | Pronta |
| [US-0005](stories/5-pronto/US-0005-comercial-buscar-empresa.md) | Buscar empresa por nome, CNPJ ou cidade | Pessoa do comercial | Pronto | Pronta |
| [US-0006](stories/5-pronto/US-0006-comercial-faturamento-estimado.md) | Ver o faturamento estimado de cada empresa | Pessoa do comercial | Pronto | Pronta |
| [US-0007](stories/5-pronto/US-0007-comercial-ficha-da-empresa.md) | Avaliar a empresa pela ficha antes de decidir | Pessoa do comercial | Pronto | Pronta |
| [US-0008](stories/5-pronto/US-0008-comercial-colocar-para-abordar.md) | Mover empresas para abordar | Pessoa do comercial | Pronto | Pronta |
| [US-0009](stories/9-arquivadas/US-0009-comercial-abrir-oportunidades-em-lote.md) | Abrir oportunidades em lote | Pessoa do comercial | Arquivada (na US-0008) | — |
| [US-0010](stories/5-pronto/US-0010-comercial-nao-agora-e-descartar.md) | Descartar a empresa ou marcar "Não agora" | Pessoa do comercial | Pronto | Pronta com ressalvas |
| [US-0011](stories/9-arquivadas/US-0011-comercial-abas-da-classificacao.md) | Acompanhar a classificação pelas abas e desfazer | Pessoa do comercial | Arquivada (tela sem abas) | — |
| [US-0012](stories/9-arquivadas/US-0012-comercial-classificar-pelo-teclado.md) | Classificar pelo teclado | Pessoa do comercial | Arquivada (não essencial agora) | — |
| [US-0013](stories/9-arquivadas/US-0013-comercial-salvar-filtro-para-o-time.md) | Salvar um filtro para o time | Pessoa do comercial | Arquivada (não é mais necessária) | — |
| [US-0014](stories/5-pronto/US-0014-comercial-fit-com-funcionarios-e-divida.md) | Fit por serviço que separa as contas: tamanho real, dívida, distância e faturamento | Pessoa do comercial | Pronto | Pronta |
| [US-0015](stories/5-pronto/US-0015-comercial-distancia-de-formiga.md) | Filtrar e ordenar pela distância de Formiga | Pessoa do comercial | Pronto | Pronta |
| [US-0016](stories/9-arquivadas/US-0016-comercial-tipo-de-conta.md) | Classificar a conta como Âncora, Ponte ou Satélite | Pessoa do comercial | Arquivada (na US-0008) | — |
| [US-0017](stories/5-pronto/US-0017-comercial-anel-e-tier-saem.md) | Anel e Tier saem da Prospecção | Pessoa do comercial | Pronto | Pronta |
| [US-0018](stories/5-pronto/US-0018-comercial-refinar-faturamento-estimado.md) | Refinar o faturamento estimado | Pessoa do comercial | Pronto | Pronta com ressalvas |
| [US-0019](stories/5-pronto/US-0019-comercial-marca-de-relacionamento.md) | Ver a relação da Origami com cada empresa | Pessoa do comercial | Pronto | Pronta com ressalvas |
| [US-0020](stories/5-pronto/US-0020-comercial-estudo-da-conta.md) | Estudar a conta antes de abordar | Pessoa do comercial | Pronto | Pronta com ressalvas |
| [US-0021](stories/5-pronto/US-0021-comercial-metricas-do-novo-fluxo.md) | Ajustar as Métricas ao novo fluxo de abordagem | Pessoa do comercial | Pronto | Pronta com ressalvas |
| [US-0022](stories/5-pronto/US-0022-comercial-bant-da-oportunidade.md) | Qualificar a oportunidade pelo BANT, do começo ao fim | Pessoa do comercial | Pronto | Pronta com ressalvas |
| [US-0023](stories/5-pronto/US-0023-comercial-etapa-qualificacao.md) | Qualificar a empresa antes de abordar | Pessoa do comercial | Pronto | Pronta |
| [US-0024](stories/5-pronto/US-0024-comercial-ia-propoe-bant-pelo-mcp.md) | IA propõe evidências de BANT pela assinatura do Claude | Pessoa do comercial | Pronto | Pronta |
| [US-0044](stories/5-pronto/US-0044-comercial-studio-vira-dev-de-software.md) | "Studio de Produto" passa a se chamar "Dev. de Software" | Pessoa da Origami | Pronto | Pronta |
| [US-0038](stories/5-pronto/US-0038-comercial-bant-comprovado-para-qualificar.md) | Só o BANT comprovado qualifica a oportunidade | Pessoa do comercial | Pronto | Pronta |
| [US-0040](stories/5-pronto/US-0040-comercial-distancia-por-faixa-livre.md) | Distância de Formiga escolhida pela pessoa | Pessoa do comercial | Pronto | Pronta |
| [US-0041](stories/5-pronto/US-0041-comercial-tirar-atividades-da-lista.md) | Tirar atividades da lista (ex.: holdings) | Pessoa do comercial | Pronto | Pronta |
| [US-0042](stories/5-pronto/US-0042-comercial-filtros-em-qualificacao.md) | Filtros na aba "Em qualificação" para decidir quem analisar primeiro | Pessoa do comercial | Pronto | Pronta |

#### Ordem de implementação proposta

| Ordem | Fatia | Histórias |
|---|---|---|
| 1 | Acesso à base e lista | US-0001, US-0002 |
| 2 | Encontrar empresas | US-0003, US-0004, US-0005, US-0006, US-0015 |
| 3 | Decidir e abordar | US-0007, US-0008, US-0019, US-0020 |
| 4 | Triagem completa | US-0010, US-0017 |
| Depois | — | US-0014, US-0018 |

#### Decisões do Victor Couto (2026-11-15 e 2026-11-16)

- A nova tela substitui a aba Empresas do Comercial.
- Empresa classificada pelo time vira oportunidade em **A abordar**.
- O botão se chama **Abrir oportunidade**.
- O faturamento estimado fica na tabela, como coluna.
- A idade da empresa é um filtro próprio.
- Os filtros ficam à direita e podem ser recolhidos.
- O recorte da base (só matrizes ativas, médias e grandes) não é filtro: aparece
  numa frase na linha do total.
- As funções da tela atual vão para a aba "Na Prospecção" da nova tela: contas da
  Prospecção com filtro de abordagem, anel, tier e responsável, "Importar CNPJs" e o
  link do gatilho.
- "Não agora" volta para "A classificar" em 90 dias.
- O descarte vale para o time inteiro, e qualquer pessoa com `prospeccao:editar`
  pode desfazer.
- O botão rápido abre a oportunidade com quem clicou e a alavanca nova "Base da Receita".
- Conta da Prospecção sem oportunidade em andamento volta para "A classificar",
  menos quando a última perda foi "Pediu para parar".
- Motivos do descarte: Sem fit, Já é cliente ou parceiro, Concorrente, Dados
  inválidos e Outro motivo, com texto obrigatório.
- Desfazer a oportunidade aberta vale até a primeira atividade, tarefa ou contato.
- A lista aparece em até 2 segundos depois de mudar um filtro.
- Receita por funcionário de cada setor vem do IBGE, com fonte citada e aprovação do
  Victor; a faixa é de 40% para cada lado e o valor gravado é o do meio.
- O último filtro fica guardado no navegador.
- CNPJ completo na busca ignora os filtros.
- A busca procura nome, CNPJ e cidade na mesma caixa; CNPJ de filial leva à matriz; a
  busca segue a ordenação da tabela e usa índice de texto na VPS (17/11, US-0005).
- O painel de filtros começa recolhido na primeira visita e a tela lembra a escolha; no
  celular e no tablet ele abre por cima da lista, com "Ver N empresas" (17/11, US-0004).
- Faturamento estimado: um valor só ("≈ R$ 723 mi") com a base; pela RAIS × receita por
  pessoa do ramo (IBGE: pesquisas anuais 2024 e, sem pesquisa, Contas Nacionais 2021 × 1,62);
  sem RAIS, modelo de empresas parecidas quando passa do piso, senão "acima de R$ 4,8 mi";
  selo de Lucro Real só pela RAIS; a ficha, o "Calculado" e a sugestão do tipo ficam na
  US-0007, US-0008 e US-0016 (17/11).
- Fluxo de abordagem (18/11): selecionar na lista → mover para abordar com o tipo de conta
  (US-0008, que absorve a US-0009 e a US-0016) → ver a relação da Origami com a empresa
  (US-0019) → estudar a conta, com pessoas, influência e desk research por IA (US-0020, ADR
  novo revisando o 0042). Alavanca é o canal de chegada: definida ao abordar.
- Qualificação e BANT (19/11): fluxo Selecionar → **Qualificação** (etapa nova da oportunidade,
  antes de A abordar, numa aba "Em qualificação" da tela Empresas; o Pipeline começa em A
  abordar; US-0023) → A abordar → … → Oportunidade qualificada → Ganho ou Perda. O
  BANT acompanha o mesmo cartão: letras em quatro estados (não sei, indício, confirmado, não
  atende), nota de 0 a 100 e meta por etapa; só a entrada em "Oportunidade qualificada" exige
  nota 75 e nenhum "Não atende" (US-0022). O desk research com IA propõe indícios, e a pessoa
  aceita.
- IA na qualificação (19/11, ADR-0054): a IA propõe evidências de BANT com fonte e a pessoa
  aceita ou recusa. Fase 1 pela assinatura do Claude, via MCP (US-0024); fase 2 dentro do
  Pulse, com chave de API, quando o volume justificar.
- Filtros da tela Empresas (18/11, revisão da US-0004): só o ícone, com selo da quantidade de
  filtros ativos, abre os filtros numa gaveta por cima da lista em qualquer tela; o painel ao
  lado da lista saiu.
- Relação com a Origami (18/11, US-0019): coluna própria com filtro; ordem Cliente ativo
  (projeto em planejamento, andamento ou pausado) → Sendo abordada → Já foi cliente →
  Abordada sem sucesso (Perda nos últimos 12 meses); "Pediu para parar" só avisa; a ficha
  mostra o histórico resumido.
- Tela Empresas sem abas (18/11): é só um filtro da base; a empresa movida para abordar vai
  direto para A abordar no Pipeline de Oportunidades, já com o tipo de conta (obrigatório).
  A lista de contas sai; a ficha completa da empresa abre de dentro da oportunidade. A US-0011
  foi arquivada. "Importar CNPJs" fica, para empresa fora da base (uso raro). O "Ver contas"
  das Métricas sai; as Métricas são revistas na US-0021.
- Distância de Formiga: coluna própria, sede do município do IBGE (Localidades 2022), linha
  reta (18/11, US-0015).
- ~~Todas as abas mostram contagem, menos "A classificar".~~ Superada em 18/11: a tela não tem abas.
- Anel e Tier saem. No lugar deles entram a distância de Formiga (em linha reta, por
  cidade, com coordenadas do IBGE, filtro de 50 a 500 km) e o tipo de conta Âncora, Ponte
  ou Satélite (sugerido pelo faturamento estimado e confirmado pela pessoa, guardado na
  empresa). O filtro de faturamento passa a usar as faixas do tipo de conta.
- A lista da base navega até as 10 mil primeiras de cada ordem; depois, os filtros
  (medido com a base real, ADR-0053).
- **A base fica na VPS; o Supabase não guarda nada dela** (plano gratuito). A tela lê
  pela Edge Function `empresas-receita`, que conecta no Postgres da VPS por SSL, com um
  usuário só de leitura (ADR-0053).
- O tipo de conta é obrigatório ao abrir a oportunidade; sem sugestão, o botão rápido
  abre a ficha para a pessoa escolher.
- O Tier atual é convertido em tipo de conta onde der.
- As opções de filtro não mostram contagem; só o total da lista aparece.
- Ao abrir a oportunidade, o faturamento calculado entra na empresa com a base nova
  "Calculado", que o time pode substituir.
- A tela abre com o último filtro usado; no primeiro acesso, com "Indústria de
  transformação".
- (17/11) Saem do recorte órgãos públicos, condomínios, igrejas, partidos e candidatos.
  Associações e produtor rural ficam e podem ser tirados pelo filtro de natureza.
- (17/11) Atividade segue a CNAE do IBGE em três níveis (setor, ramo, CNAE), para todos os
  tipos de atividade. Olha o CNAE principal, e a caixa "Incluir atividade secundária"
  amplia.
- (17/11) Funcionários vai de "até 19" a "500 ou mais", com a opção "Sem informação na
  RAIS".
- (17/11) Os filtros de faturamento e de distância entram na US-0006 e na US-0015.

#### Decisões pendentes do épico

1. **Nota de fit:** passa a considerar funcionários e dívida ativa. Ver US-0014.
2. **Preparar a VPS** (SSL, regras de acesso, porta, usuários) e publicar a função.
   Ver US-0001 e `../integrations/base-receita-vps.md`.
3. **Tabela de receita por funcionário por setor:** levantar no IBGE e aprovar.
   Ver US-0006.
4. **Limite de empresas por lote.** Ver US-0009.
5. ~~**Tabela de conversão do Tier**~~ — decidido em 23/11/2026: pelo faturamento, não pelo
   número do Tier. Ver US-0017.
6. **Tipo de conta no lote.** Ver US-0009.

#### A base mapeada (2026-11-15)

Banco PostgreSQL `cnpj`, lido por um usuário só de leitura (`pulse_leitura`) através
de túnel SSH. Não há chaves estrangeiras declaradas; tudo liga por `cnpj_basico`.

| Tabela | Linhas (estimadas) | O que traz |
|---|---|---|
| `estabelecimentos` | 16,9 milhões | CNAE principal e secundários, situação, matriz ou filial, endereço, e-mail e telefone |
| `empresas` | 14,9 milhões | razão social, natureza jurídica, capital social, porte |
| `socios` | 8,2 milhões | sócios e representantes, qualificação, entrada, faixa etária, CPF mascarado |
| `rais_estabelecimentos` | 13,5 milhões | funcionários por unidade, RAIS 2025 |
| `empresas_funcionarios_total` | 591 mil | funcionários somados por empresa |
| `pgfn_resumo` | 447 mil | dívida ativa da União por tipo, inscrições, datas |
| `cnaes`, `municipios`, `naturezas_juridicas` | — | tabelas de apoio |
| `vw_cnpj` | view | estabelecimento com os dados da empresa |

O que a base tem e não tem, e por que importa:

- **Só porte "Demais".** Nenhuma ME ou EPP: são as médias e grandes do país.
- **Sem regime tributário.** O sinal da Lei do Bem (Lucro Real) continua vindo da
  consulta da Receita que o Pulse já faz (ADR-0041).
- **Sem faturamento.** A Receita não informa; o capital social não serve como
  substituto (glossário).
- **Volume:** 3.174.425 matrizes ativas; 57.378 delas na indústria de
  transformação, 5.098 na extrativa e 27.289 em tecnologia; 9.474 indústrias têm
  50 funcionários ou mais.
- **Desempenho:** uma contagem sobre a base inteira levou de 30 a 45 segundos.
  Os índices existentes cobrem CNAE principal, UF com município e situação, e
  `cnpj_basico`; não há índice para idade, natureza jurídica isolada nem busca por
  nome.

### Custos do projeto (aberto em 2026-11-23)

A análise do projeto Projeto Fator S | UFLA (Paraíso), em 23/11/2026, mostrou que a
Visão Geral, a aba Despesas e a seção Mão de Obra calculam o custo do projeto cada
uma à sua maneira, e os números não batem. O número correto é o KPI "Custo
realizado" da aba Despesas (R$ 4.755,27 no Paraíso). As correções valem para todos
os projetos, porque o defeito está no cálculo das telas, não nos dados lançados.

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0025](stories/5-pronto/US-0025-projetos-custo-do-projeto-igual-em-todas-as-abas.md) | O custo do projeto é o mesmo em todas as abas | GP ou admin | Pronto | Pronta |
| [US-0026](stories/5-pronto/US-0026-projetos-grafico-de-custos-mostra-todos-os-meses.md) | O gráfico de custos mostra todos os meses do projeto | GP ou admin | Pronto | Pronta |
| [US-0027](stories/5-pronto/US-0027-projetos-mao-de-obra-mostra-horas-lancadas.md) | A seção Mão de Obra mostra as horas lançadas | GP ou admin | Pronto | Pronta com ressalvas |
| [US-0028](stories/5-pronto/US-0028-projetos-grafico-planejado-x-realizado-so-com-totais.md) | O gráfico Planejado × Realizado mostra só os totais | GP ou admin | Pronto | Pronta com ressalvas |
| [US-0029](stories/5-pronto/US-0029-projetos-total-dos-custos-lancados.md) | Ver o total dos custos lançados | GP ou admin | Pronto | Pronta |
| [US-0030](stories/5-pronto/US-0030-projetos-lancamento-so-dentro-do-periodo.md) | Lançar horas e custos só dentro do período do projeto | GP ou admin | Pronto | Pronta |
| [US-0031](stories/5-pronto/US-0031-projetos-forecast-usa-todos-os-meses.md) | O forecast e a curva da aba Financeiro usam todos os meses do projeto | GP ou admin | Pronto | Pronta |
| [US-0032](stories/5-pronto/US-0032-projetos-card-de-forecast-claro.md) | O card de forecast diz o que significa | GP ou admin | Pronto | Pronta |
| [US-0033](stories/5-pronto/US-0033-projetos-pl-realizado.md) | Ver o P&L realizado ao lado do projetado | GP ou admin | Pronto | Pronta |

#### Ordem de implementação proposta

| Ordem | Fatia | Histórias |
|---|---|---|
| 1 | Um número só de custo | US-0025 |
| 2 | Números certos na aba Despesas | US-0026, US-0027 |
| 3 | Leitura mais clara | US-0028, US-0029 |
| 4 | Lançar só no período | US-0030 |
| 5 | Financeiro do projeto | US-0031, US-0032, US-0033 |

#### Decisões do Victor Couto (2026-11-23)

- O tooltip do gráfico mensal mantém a quebra MO / Outros sob cada total (US-0028).
- O total da lista de Custos é sempre geral, não acompanha o filtro de tipo (US-0029).
- Lançamento fora do período aparece num mês extra do gráfico e entra no total
  (US-0026).
- Não se lança em projeto concluído, e lançamentos só valem entre a data de início e a
  data de fim do projeto (US-0030). O admin pode lançar, editar e apagar em projeto
  concluído; para o custo vale a data do custo, não a de pagamento; em projeto concluído
  a regra vale também para editar e apagar; projeto sem data de fim só tem o limite do
  início.
- (aba Financeiro) Forecast acima da meta com plano abaixo: card verde, com aviso escrito
  (US-0032). No mês atual, o forecast conta o realizado até hoje mais o que ainda falta do
  planejado do mês; depois da data de fim, o que não foi lançado não conta mais (US-0031).
  No P&L realizado, a receita é a recebida, e Projetado /
  Realizado ficam num seletor como o da rosca (US-0033).

#### Decisões pendentes do épico

Nenhuma. O clique na barra (US-0028) não existia: o atalho para as seções está na rosca e continua lá.

### Portfólio de projetos (aberto em 2026-11-23)

Redesenho da tela Projetos › Portfólio: indicadores com período e metas, quadro por fase com
cards compactos, sino de pendências, modo planejamento, encerramento com renovação, visão do
membro e permissões por capacidade. Protótipo: `prototipos/portfolio-de-projetos.html`
(publicado em https://claude.ai/artifact/TAaDNbHEnW1nASwtTaGPPk).

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0034](stories/5-pronto/US-0034-projetos-indicadores-do-portfolio-com-periodo.md) | Indicadores do portfólio com o período e as metas | GP ou admin | Pronto | Pronta |
| [US-0035](stories/5-pronto/US-0035-projetos-quadro-do-portfolio-por-fase.md) | Quadro do portfólio por fase, sem rolagem longa | GP ou admin | Pronto | Pronta |
| [US-0036](stories/5-pronto/US-0036-projetos-metas-e-margem-do-portfolio.md) | Metas de receita e margem bruta do portfólio | Admin | Pronto | Pronta |
| [US-0037](stories/5-pronto/US-0037-projetos-sino-de-pendencias-no-card.md) | Sino de pendências no card e pendências na Visão Geral | GP | Pronto | Pronta |
| [US-0039](stories/5-pronto/US-0039-projetos-planejamento-guiado-por-checklist.md) | Planejar o projeto guiado por um checklist que acompanha o preenchimento | GP ou admin | Pronto | Pronta |
| [US-0043](stories/5-pronto/US-0043-projetos-encerramento-com-renovacao.md) | Encerrar o projeto decidindo a renovação e entregando os resultados | GP ou admin | Pronto | Pronta |
| [US-0086](stories/5-pronto/US-0086-projetos-visao-do-membro.md) | Visão do membro: o projeto sem dado financeiro | Membro da equipe | Pronto | Pronta |
| [US-0087](stories/5-pronto/US-0087-projetos-telas-seguem-as-capacidades.md) | As telas do projeto seguem as capacidades do banco | Todos | Pronto | Pronta |
| [US-0088](stories/5-pronto/US-0088-projetos-cancelado-conta-ate-o-cancelamento.md) | Projeto cancelado conta nos números até o cancelamento | Dono da conta | Pronto | Pronta |
| [US-0089](stories/5-pronto/US-0089-projetos-valores-do-portfolio-so-com-financeiro.md) | Portfólio para todos, com valores só para quem lê o financeiro | Pessoa da equipe | Pronto | Pronta |
| [US-0090](stories/5-pronto/US-0090-projetos-cancelado-nos-avisos-e-no-filtro-de-cliente.md) | Projeto cancelado nos avisos de parcela e no filtro de cliente das Análises | Pessoa do financeiro | Pronto | Pronta |
| [US-0045](stories/5-pronto/US-0045-comercial-empresa-e-cliente-num-cadastro-so.md) | A empresa é o cadastro do cliente (pré-requisito da US-0043; épico 2 abaixo) | Pessoa do comercial ou GP | Pronto | Pronta |

O modo planejamento foi aprovado pelo Victor em 23/11/2026 (protótipo versão 8) e virou a
US-0039. O encerramento com renovação virou a US-0043 em 24/11/2026; pelo roadmap de 02/12 ela é
refinada com o Portfólio (ordem 2), antes do restante do refino "Do Pipeline ao fim do projeto"
(abaixo), de que era a história 5.4, e está pronta para desenvolver. A US-0045, pré-requisito dela, saiu da espera em
25/11/2026: foi reescrita e está pronta para desenvolver, com o épico 2. As telas de visão do
membro e permissões viraram a US-0086 e a US-0087 em 02/12/2026; as brechas de escrita achadas no
comparativo viraram a US-0085, em Correções.

### Do Pipeline ao fim do projeto (aberto em 2026-11-25)

Refino do fluxo inteiro, da qualificação da empresa ao encerramento e à renovação: catálogo de
2027 e formas de receita, empresa e cliente, orçamento composto, Ganho amarrado ao orçamento,
portfólio de Projetos e Governo, portfólio de Fomento e projetos internos. Decisões e roadmap em
[`refino-fluxo-comercial-a-projeto.md`](refino-fluxo-comercial-a-projeto.md). A ordem dos épicos
segue o roadmap de 02/12 (acima). Pela decisão do Victor Couto de 02/12/2026, a US-0043 (5.4) sobe
para o Portfólio, o Portfólio de Governo passa para o épico Governo (portfólio e menu próprios) e os
projetos de Lei do Bem migram para o Fomento.

**Épico 1 — Catálogo e formas de receita**

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0046](stories/5-pronto/US-0046-catalogo-2027-linhas-servicos-e-formas-de-receita.md) | Catálogo 2027: linhas, serviços e formas de receita | Admin | Pronto | Pronta com ressalvas |
| [US-0047](stories/5-pronto/US-0047-fit-por-servico-segue-o-catalogo.md) | Fit por serviço segue o catálogo | Pessoa do comercial | Pronto | Pronta com ressalvas |
| [US-0048](stories/5-pronto/US-0048-filtro-por-linha-e-servico.md) | Filtrar e ver projetos por linha e por serviço | Admin, GP ou comercial | Pronto | Pronta com ressalvas |

**Épico 2 — Empresa e cliente**

Um cadastro só, a empresa; cliente é a empresa com Ganho ou com projeto; uma tela só, Empresas;
matriz e filiais na mesma ficha; regularização caso a caso (Victor Couto, 25/11/2026).

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0045](stories/5-pronto/US-0045-comercial-empresa-e-cliente-num-cadastro-so.md) | A empresa é o cadastro do cliente | Pessoa do comercial ou GP | Pronto | Pronta |
| [US-0049](stories/5-pronto/US-0049-comercial-uma-tela-so-para-empresas-e-clientes.md) | Uma tela só para empresas e clientes | Comercial, GP ou admin | Pronto | Pronta |
| [US-0050](stories/5-pronto/US-0050-comercial-matriz-e-filiais-na-mesma-ficha.md) | Matriz e filiais na mesma ficha | Pessoa do comercial | Pronto | Pronta |
| [US-0051](stories/5-pronto/US-0051-comercial-marcas-parceiro-e-cliente-antes-do-pulse.md) | Marcas Parceiro e Cliente antes do Pulse | Admin ou comercial | Pronto | Pronta |
| [US-0052](stories/5-pronto/US-0052-comercial-regularizar-os-clientes-caso-a-caso.md) | Regularizar os clientes atuais, caso a caso | Admin | Pronto | Pronta |
| [US-0053](stories/5-pronto/US-0053-comercial-pagina-da-empresa.md) | Página da empresa | Comercial, GP ou admin | Pronto | Pronta |
| [US-0054](stories/5-pronto/US-0054-comercial-funcionarios-alem-da-rais.md) | Funcionários além da RAIS: RAIS improvável e faixa do LinkedIn | Pessoa do comercial | Pronto | Pronta |
| [US-0056](stories/5-pronto/US-0056-comercial-faturamento-estimado-em-faixa.md) | Faturamento estimado em faixa | Pessoa do comercial | Pronto | Pronta |
| [US-0057](stories/5-pronto/US-0057-comercial-insights-de-ia-no-estudo-da-conta.md) | Insights de IA no Estudo da conta | Admin | Pronto | Pronta |

**Épico 3 — Orçamento composto**

O orçamento nasce na Oportunidade qualificada, com o serviço e o modelo de receita do catálogo, anda
por Rascunho, Enviado, Aceito, Recusado e Vencido, e combina formas de receita (uma história por
forma). Decisões no refino e em 29/11/2026 (de-para Ativo → Aceito e Proposta → Enviado; Vencido
sozinho na validade).

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0058](stories/5-pronto/US-0058-comercial-orcamento-da-oportunidade-com-estados.md) | Orçamento da Oportunidade qualificada, com serviço e estados | Pessoa do comercial | Pronto | Pronta |
| [US-0059](stories/5-pronto/US-0059-comercial-orcamento-escopo-fixo-e-cortesia.md) | Orçamento com escopo fixo em parcelas e cortesia | Pessoa do comercial | Pronto | Pronta |
| [US-0060](stories/5-pronto/US-0060-comercial-orcamento-percentual-receita-cheia-e-ponderada.md) | Orçamento com percentual: receita cheia e ponderada | Pessoa do comercial | Pronto | Pronta |
| [US-0061](stories/5-pronto/US-0061-comercial-orcamento-cobranca-por-hora-com-teto-e-piso.md) | Orçamento com cobrança por hora: tarifa, teto e piso | Pessoa do comercial | Pronto | Pronta |
| [US-0062](stories/5-pronto/US-0062-comercial-orcamento-comissao-por-indicacao.md) | Orçamento com comissão por indicação | Pessoa do comercial | Pronto | Pronta |
| [US-0063](stories/5-pronto/US-0063-comercial-custos-do-orcamento-revistos.md) | Custos do orçamento revistos | Pessoa do comercial | Pronto | Pronta |
| [US-0064](stories/5-pronto/US-0064-projetos-aditivo-do-orcamento.md) | Aditivo do orçamento, registrado pelo GP | GP | Pronto | Pronta |
| [US-0076](stories/5-pronto/US-0076-comercial-orcamento-por-hora-pelo-custo-da-hora.md) | Orçamento por hora calculado pelo Custo da Hora | Pessoa do comercial | Pronto | Pronta |

**Épico 4 — Do Pipeline ao projeto** (pipe Projetos: Comercial → Projetos; refino aberto em
03/12/2026)

Levantamento do que já existe (03/12/2026): 4.1 não existe (só o orçamento guarda o serviço); 4.2
parcial (o projeto herda título, cliente, valor, prazo e custos, mas o Ganho ainda aceita sem
orçamento ou com Rascunho, não há etapa Proposta nem CNPJ de faturamento, e o projeto não herda
serviço, modelo, tarifa, teto e piso). Ordem proposta: 4.1, 4.2 em duas histórias (Ganho só com
Aceito e a etapa Proposta; CNPJ de faturamento e herança completa), depois o épico 5 (5.2, 5.1,
5.3).

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0091](stories/5-pronto/US-0091-comercial-servico-na-oportunidade-ao-qualificar.md) | O serviço é escolhido na Oportunidade, ao qualificar | Pessoa do comercial | Pronto | Pronta |
| [US-0092](stories/5-pronto/US-0092-comercial-proposta-e-ganho-pelo-orcamento.md) | Etapa Proposta e Ganho só com o orçamento aceito | Pessoa do comercial | Pronto | Pronta |
| [US-0093](stories/5-pronto/US-0093-comercial-ganho-cria-o-projeto-com-tudo-herdado.md) | O Ganho cria o projeto, com o CNPJ de faturamento e tudo herdado do orçamento | Pessoa do comercial | Pronto | Pronta |
| [US-0094](stories/5-pronto/US-0094-projetos-ativos-regularizados-e-linha-de-base.md) | Ativos do Portfólio de Projetos regularizados, com a linha de base de quem não tem orçamento (5.2) | GP ou admin | Pronto | Pronta |
| [US-0095](stories/5-pronto/US-0095-projetos-situacao-unica-e-cancelados.md) | Situação única do projeto: a fase manda, e Cancelado é marca com aba própria (5.1) | GP ou admin | Pronto | Pronta |
| [US-0096](stories/3-pronta-para-desenvolver/01-US-0096-projetos-teto-de-horas-no-projeto.md) | Teto de horas no projeto: aviso a 90%, o combinado ao bater o teto e o consumo do mês (5.3) | GP e quem lança horas | Pronta para desenvolver | Pronta |
| [US-0097](stories/5-pronto/US-0097-projetos-horas-nao-lancadas-do-cancelado.md) | Horas não lançadas do projeto cancelado contam até a data do cancelamento | GP ou admin | Pronto | Pronta |
| [US-0098](stories/5-pronto/US-0098-configuracoes-alertas-de-renovacao.md) | Alertas de renovação configurados pelo admin | Admin | Pronto | Pronta |
| [US-0099](stories/9-arquivadas/US-0099-comercial-ganho-sem-projeto-no-chat.md) | O chat avisa do Ganho sem projeto e diz como criar | Comercial | Arquivada (todo Ganho gera projeto) | Pronta |
| [US-0100](stories/5-pronto/US-0100-comercial-oportunidades-no-lugar-de-prospeccao.md) | Oportunidades no lugar de Prospecção, e o título pela empresa | Comercial | Pronto | PR #203 |
| [US-0101](stories/4-em-desenvolvimento/01-US-0101-comercial-nova-oportunidade-do-cliente.md) | Nova Oportunidade de quem já é cliente, já qualificada | Comercial | Em desenvolvimento | Testada na 8080; PR aberto |

### Férias lançadas pelo sistema (aberto em 2026-11-25, a refinar)

Pedido do Victor Couto (25/11/2026): férias deixam de ser lançadas à mão como atividade e passam a
ser uma funcionalidade do sistema, com custo no centro de custo **Férias**, separado de
**Ausências** (folga, licença e atestado). Ainda sem histórias: o épico entra no backlog para
refinar.

**O que já existe**
- Pedido e aprovação de férias com saldo por aniversário de admissão
  ([ADR-0003 vacation](../adr/0003-vacation-accrual-and-multi-manager-approval.md)):
  `/minhas-ferias` para a pessoa e `/rh/ferias` para quem tem `ferias:gerir`.
- A férias aprovada só tira os dias da cobrança de horas não lançadas e da auditoria de horas.
  Ela não gera lançamento nem custo em centro nenhum.
- Há um terceiro caminho, fora do módulo de férias: "Lançar ausência" em `/jornada/aprovacoes`
  (`RegisterAbsenceDialog` → Edge Function `register-absence-period`) com tipo **Férias**, que
  grava o período no ponto da pessoa. É lançamento direto de admin (`pessoa:editar`), sem saldo
  nem aprovação em cascata, e respeita o fechamento de período (`time_tracking_period_locks`).
- Até a funcionalidade existir, férias são lançadas na atividade **Férias** (centro Férias). A
  antiga atividade "Folga/Férias" foi desativada em 25/11/2026 e deu lugar a **Folga** (centro
  Ausências) e **Férias**; os lançamentos antigos ficaram como estavam.

**Para refinar**
- A férias aprovada vira lançamento sozinha, dia a dia, no centro Férias? Com quantas horas por
  dia (jornada da pessoa)?
- O lançamento automático nasce do pedido aprovado, do período lançado no ponto, ou os dois
  precisam ser conciliados para os mesmos dias não contarem duas vezes?
- Como fica o lançamento quando a férias é cancelada ou alterada depois de aprovada?
- O que acontece com horas já lançadas pela pessoa nos dias de férias?
- A atividade manual "Férias" continua existindo ou some quando a funcionalidade entrar?
- Os 35 lançamentos antigos de "Folga/Férias" ficam como estão ou são separados?
- O custo de férias entra no custo dos projetos em que a pessoa está alocada ou fica só no
  centro Férias?

### Fomento (aberto em 2026-12-02, a refinar)

Pedido do Victor Couto (02/12/2026): o fomento nasce no Pipeline comercial, mas tem um fluxo de
gestão diferente do de projetos. Quando a Origami busca fomento para ela mesma, há um card de gestão
no Fomento e um card de execução no Portfólio de projetos, ligados.

Base já decidida no refino de 25/11 ([`refino-fluxo-comercial-a-projeto.md`](refino-fluxo-comercial-a-projeto.md),
épico 6): portfólio de Fomento com dois quadros (Lei do Bem e Acesso a Capital); Lei do Bem com um
card por ano-base **ou** renovando no mesmo card (o item 6.2 e a decisão da terceira rodada se
contradizem; ver "Para refinar"), aberto com aprovação do GP, benefício potencial e utilizado pela NF e FORMP&D;
Acesso a Capital com pleito, liberação em parcelas e taxa de sucesso; indicação a parceiro; fomento
da Origami ligado ao projeto de Dev. de Software (opção A: dois cards ligados).

Mapa de módulos (Victor Couto, 03/12/2026): o fomento para clientes é vendido no Comercial e gerido
no Fomento (pipe Comercial → Fomento); os editais para a própria empresa têm um pipe específico
dentro do Fomento.

Direção do Victor Couto (05/12/2026), em [`refino-esteira-de-fomento.md`](refino-esteira-de-fomento.md)
e no protótipo [`prototipos/esteira-de-fomento.html`](prototipos/esteira-de-fomento.html): o menu
Fomento tem **Editais** (a busca, do Radar ao Resultado, com pleitos próprios e de clientes) e
**Portfólio** (uma tela só, com um quadro de Lei do Bem por ano-base e um de Acesso a Capital por
pleito). Passagem no Ganho; um card por pleito; card por ano-base a aprovar. Uma tela por quadro
foi tentada e descartada. O fomento interno é executado num projeto do Portfólio de projetos,
ligado ao card do pleito (D4). As 12 histórias do épico, em três fatias, estão na seção 6 da
proposta; as três fatias foram aprovadas em 05/12/2026 e as histórias são refinadas uma por vez,
a partir da 1.1 (as do Comercial, US-0100 e US-0101, já fecharam). As decisões D5 a D12 seguem
abertas.

**Para refinar**
- Lei do Bem: um card por ano-base (item 6.2 de 25/11) ou o mesmo card renovado a cada ano, com os
  valores e o percentual do novo ano (decisão da terceira rodada de 25/11)?
- Em que etapa do Pipeline a Oportunidade de fomento sai para o quadro de Fomento (Ganho? antes?) e
  o que ela leva (orçamento, taxa de sucesso, parceiro)?
- Quais etapas tem a gestão de cada quadro, e quem move o card?
- No fomento da própria Origami: o card de execução nasce junto com o de gestão? O que um mostra do
  outro (prazos, parcelas liberadas, horas)?
- Como a receita do fomento (taxa de sucesso, parcelas) entra no financeiro e no P&L?

### Governo (aberto em 2026-12-02, a refinar)

Linha Governo do catálogo 2027 (Workshop Sebrae, Dev. de Software), cliente Sebrae. O refino de
25/11 deixou o pipeline de editais fora daquele roadmap, "em construção".

Decisão do Victor Couto (02/12/2026): Governo tem portfólio próprio, num menu separado, com fluxo
próprio. Os projetos do Sebrae migram do Portfólio de projetos para lá, e os projetos de Lei do Bem
migram para o Fomento.

**Para refinar**
- ~~O edital é uma Oportunidade do Pipeline atual ou um pipeline próprio?~~ Pipeline próprio, dentro
  do Governo; não passa pelo Comercial (Victor Couto, 03/12/2026, mapa de módulos). Quais etapas?
- O que o edital guarda (órgão, número, prazos de submissão, documentos, resultado)?
- Ganho em edital abre projeto no portfólio de Governo: quais fases tem esse portfólio, e o que
  muda em relação ao de projetos (entregáveis, renovação, P&L)?
- A migração dos projetos do Sebrae (para Governo) e de Lei do Bem (para Fomento): quais projetos,
  e o que acontece com o histórico (horas, custos, parcelas) que já está neles?

### Meu espaço sem Kanban, Agenda e E-mails (aberto em 2026-12-02, a refinar)

Decisão do Victor Couto (02/12/2026): o Pulse não terá funcionalidades de agenda e e-mail. Saem do
Meu espaço as páginas Meu Kanban (`/my-kanban`), Agenda (`/minha-agenda`) e E-mails
(`/meus-emails`). Revisa a ADR-0050 (Meu Kanban configurável e lembretes) e a ADR-0047 (e-mail salvo
no projeto).

**Para refinar**
- Os lembretes do Meu Kanban (ADR-0050) somem junto ou vão para outro lugar?
- Endereços antigos redirecionam para onde (timesheet)?
- Dados já gravados (cards, e-mails salvos): ficam guardados sem tela, ou saem do banco?

### Projetos sem agenda e e-mail (aberto em 2026-12-02, a refinar)

Mesma decisão: saem do projeto as abas de agenda e de e-mail. Revisa a ADR-0011 (ritos do projeto
ligados ao calendário) e a ADR-0047.

**Para refinar**
- Os ritos do projeto (ADR-0011) saem inteiros ou ficam sem o calendário?
- A integração com o OneDrive (arquivos do projeto, ADR-0019) continua? (não é agenda nem e-mail)

### Solicitação de reembolso (aberto em 2026-12-02, a refinar)

O reembolso volta ao produto. Ele foi removido em 01/07/2026 pela ADR-0007 (tela, relatórios de
custo e backend). Volta com ADR nova que revisa a 0007.

**Para refinar**
- Quem solicita, quem aprova (gestor do projeto? DP? admin?) e quem paga?
- O reembolso vira custo do projeto e entra nos relatórios, como antes da ADR-0007?
- Comprovante obrigatório? Categorias e limites?
- Liga com a conciliação do Conta Azul (contas a pagar)?

### Minha área (aberto em 2026-12-02, a refinar)

Um lugar só da pessoa com reembolso, timesheet e bater ponto. Substitui o Meu espaço enxuto.
Conversa com a US-0084 (separar "Minha conta" do painel do admin).

**Para refinar**
- Minha área e "Minha conta" são a mesma coisa ou duas?
- O bater ponto (jornada) entra para todos ou só para quem tem ponto ligado?
- O que a pessoa vê de cara: a semana do timesheet, o ponto do dia, os reembolsos pendentes?

### Configurações do admin e conta nova (aberto em 2026-11-30)

Refino do Victor Couto em 30/11/2026, sobre o protótipo
https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F. Decisão de arquitetura na ADR-0058.

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0065](stories/5-pronto/US-0065-configuracoes-pagina-propria-e-minimo-para-funcionar.md) | Configurações em página própria, com o mínimo para a conta funcionar | Admin | Pronto | Pronta |
| [US-0066](stories/5-pronto/US-0066-configuracoes-regras-da-conta.md) | Regras da conta: super-admin, dados da empresa e padrões da conta nova | Dono da conta | Pronto | Pronta |
| [US-0067](stories/5-pronto/US-0067-configuracoes-configuracao-inicial-da-conta-nova.md) | Configuração inicial da conta nova, num diálogo sobre o Pulse | Dono da conta | Pronto | Pronta |
| [US-0068](stories/5-pronto/US-0068-configuracoes-painel-do-admin.md) | Painel da conta para o admin e o super-admin | Admin | Pronto | Pronta |
| [US-0069](stories/5-pronto/US-0069-configuracoes-telas-no-padrao.md) | Telas de configuração no mesmo padrão, como no protótipo | Admin | Pronto | Pronta |
| [US-0070](stories/5-pronto/US-0070-configuracoes-encargos-com-vigencia.md) | Encargos com vigência | Admin | Pronto | Pronta |
| [US-0071](stories/5-pronto/US-0071-timesheet-jornada-como-regra.md) | Jornada como regra do timesheet e alerta de envio fora do esperado | Gestor | Pronto | Pronta |
| [US-0072](stories/5-pronto/US-0072-tributacao-aliquota-do-simples-por-mes.md) | Alíquota do Simples por mês | Admin | Pronto | Pronta |
| [US-0073](stories/5-pronto/US-0073-configuracoes-alertas-configuraveis.md) | Alertas configuráveis | Admin | Pronto | Pronta |
| [US-0075](stories/5-pronto/US-0075-configuracoes-perfis-quem-tem-cada-perfil.md) | Perfis de acesso: ver e trocar quem tem cada perfil | Admin | Pronto | Pronta |
| [US-0078](stories/5-pronto/US-0078-configuracoes-feriados-no-calendario.md) | Feriados e folgas no calendário do ano | Admin | Pronto | Pronta |
| [US-0079](stories/5-pronto/US-0079-configuracoes-atividades-padrao-e-da-empresa.md) | Atividades internas padrão do Pulse e personalizadas da conta | Admin | Pronto | Pronta |
| [US-0082](stories/1-a-fazer/US-0082-configuracoes-perfil-administrativo.md) | Perfil Administrativo: folha, impostos e recebimentos da conta | Dono da conta | A fazer | Precisa de refino |
| [US-0084](stories/1-a-fazer/US-0084-configuracoes-painel-do-admin-separado-de-minha-conta.md) | Painel do admin separado de "Minha conta" | Todos | A fazer | Precisa de refino |

**Decisões do Victor (30/11/2026)**
- Configurações sai do menu lateral; entra pelo avatar; página própria com menu igual ao do Pulse.
- Visão geral é a página inicial, em kanban (A configurar, Em andamento, Pronto); com a conta pronta,
  vira o painel de uso do admin (US-0068).
- Obrigatórios: Minha conta (o admin no time), Empresa, Perfis, Serviços, Tabela de preços,
  Financeiro, Encargos, Centros de custo, Feriados, Atividades, Lembretes. Opcionais: Exceções e
  Integrações.
- Super-admin = quem criou a conta, acesso total travado, só ele transfere.
- Feriados nacionais automáticos; os da cidade o admin cadastra.
- Regime tributário escolhido pelo admin.

**Decisões pendentes do épico**
- Super-admin da Origami: Victor Couto (decidido em 30/11/2026). Outras contas: nome informado por conta (US-0066).
- Impostos por regime: Simples 6%, Presumido 11,33%, Real 14,25% (decidido em 01/12/2026, US-0066).
- Ordem entre o tour e o diálogo da configuração inicial: diálogo primeiro (decidido em 01/12/2026, US-0067).
- Ordem de desenvolvimento do fechamento do épico: US-0073 → US-0071 → US-0070 → US-0067 → US-0068 (01/12/2026).

### Padrão de botões (aberto em 2026-12-02)

Padrão aprovado pelo Victor Couto em 02/12/2026, para o sistema todo, sobre o quadro
https://claude.ai/artifact/2Xx8NVxzp5c3xLhcKHRhGS#artboard-PadraoBotoes. A regra está em
`../patterns/botoes.md`. A primeira leva traz as peças base e corrige os riscos; as próximas, por
área, trocam tamanhos, posições e rótulos.

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0080](stories/5-pronto/US-0080-padrao-de-botoes-pecas-base-e-riscos.md) | Padrão de botões: peças base e o fim das exclusões sem confirmação | Todos | Pronto | Pronta |
| [US-0081](stories/5-pronto/US-0081-seletor-de-ano-unico.md) | Seletor de ano único: só a lista, do primeiro ano com dado até o atual + 3, em todas as telas | Todos | Pronto | Pronta |

### Correções (aberto em 2026-12-02)

Bugs de produção, um por história, fora dos épicos de produto.

| ID | História | Persona | Status | Prontidão |
|---|---|---|---|---|
| [US-0074](stories/5-pronto/US-0074-pessoas-versoes-do-funcionario-nao-gravam.md) | Toda mudança na ficha do funcionário volta a gravar o marco financeiro | Admin ou DP | Pronto | Pronta |
| [US-0077](stories/5-pronto/US-0077-db-migrations-do-baseline-sem-efeito.md) | O banco de produção passa a ter tudo o que as migrations do baseline registraram | Admin, DP ou pessoa que lança horas | Pronto | Pronta |
| [US-0083](stories/5-pronto/US-0083-timesheet-grade-redesenha-sem-parar.md) | A grade do timesheet para de se redesenhar sozinha e a aba não passa de 400 MB | Quem lança horas e o gestor | Pronto (#162 e #163) | Pronta |
| US-0085 | Custos, parcelas, horas e exclusão do projeto só por quem pode | Dono da conta | Pronto (PR #165; o link entra com o arquivo) | Pronta |
