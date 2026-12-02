# US-0067 — Configuração inicial da conta nova, num diálogo sobre o Pulse

- **Status:** Desenvolvida, aguardando teste do Victor
- **Tipo:** história
- **Prontidão:** PRONTA (refino de 01/12/2026)
- **Épico:** Configurações do admin e conta nova (ADR-0058), 3 de 3
- **Pedida por / em:** Victor Couto, refino de 30/11/2026, sobre o protótipo
  https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F; passos revistos em 01/12/2026
- **Depende de:** US-0065, US-0066 e US-0072 (alíquota do mês)
- **Relacionadas:** ADR-0032 (tour e guia), ADR-0058
- **Ordem no épico:** 4ª de 5 (73 → 71 → 70 → 67 → 68)

## Descrição

**Como** dono que acabou de criar a conta,
**quero** responder poucas perguntas logo na primeira entrada,
**para** a empresa ficar quase pronta sem eu procurar cada parâmetro.

### Contexto

Depois do cadastro, o dono cai num produto vazio. O tour apresenta as telas e o guia acompanha os
primeiros dados (ADR-0032), mas ninguém pede os parâmetros da empresa. Esta história cria um diálogo
curto sobre o próprio Pulse, cujos passos gravam dado real.

### Escopo

- Inclui:
  - diálogo na primeira entrada do super-admin de uma conta nova, sobre o Pulse;
  - quatro passos:
    1. **Empresa:** CNPJ com os dados da Receita, fuso e logo (as mesmas regras da tela Empresa);
    2. **Alíquota do mês:** a primeira alíquota efetiva do Simples, gravada como na tela Impostos
       (`definir_aliquota_dos_orcamentos`);
    3. **Você no time:** o próprio cadastro (cargo e vínculo) e convites opcionais;
    4. **O que vocês vendem:** nome do serviço e forma de cobrança (escopo fechado, êxito, por hora,
       indicação, cortesia), sem sugestão automática; os serviços entram na linha "Geral", criada se a
       conta não tiver linha.
  - todo passo pode ser pulado, menos o da empresa;
  - fechar a qualquer momento, sem perder o que já foi gravado;
  - ao final, o resumo do que ficou pronto e do que falta, com caminho para as Configurações;
  - o tour da ADR-0032 abre depois que o diálogo fecha.
- Não inclui:
  - Tabela de preços e percentuais do Financeiro (ficam como pendências na Visão geral);
  - sugestão de serviço pelo CNAE (não existe tabela de correspondência; decidido em 01/12/2026);
  - mudar o conteúdo do tour ou do guia da ADR-0032.

## Critérios de aceite

**Cenário 1: abre uma vez, para o dono da conta nova**

- **Dado** o super-admin de uma conta recém-criada;
- **Quando** entra no Pulse pela primeira vez;
- **Então** o diálogo abre sobre o Pulse;
- **E** não abre para outras pessoas nem em contas que já existiam.

**Cenário 2: empresa pelo CNPJ**

- **Dado** o passo da empresa;
- **Quando** o dono busca o CNPJ;
- **Então** razão social, nome fantasia e endereço aparecem preenchidos;
- **E** "Confirmar" só ativa com os obrigatórios da tela Empresa, grava e avança.

**Cenário 3: cada passo grava**

- **Dado** qualquer passo concluído;
- **Então** o dado já aparece nas Configurações e conta para o mínimo, mesmo que o diálogo seja
  fechado depois.

**Cenário 4: pular**

- **Dado** os passos de alíquota, time e serviços;
- **Quando** o dono pula;
- **Então** o item correspondente (Impostos, Minha conta, Serviços) fica pendente na Visão geral.

**Cenário 5: serviço com forma de cobrança**

- **Dado** o passo "O que vocês vendem";
- **Quando** o dono informa um nome e escolhe ao menos uma forma de cobrança;
- **Então** o serviço é criado ativo, com o modelo de receita, na linha "Geral";
- **E** sem forma de cobrança o serviço não é adicionado.

**Cenário 6: resumo**

- **Dado** o último passo;
- **Quando** o dono conclui;
- **Então** vê o que ficou pronto e o que falta, com "Ir para o Pulse" e "Terminar nas configurações".

**Cenário 7: fechar e voltar**

- **Dado** o diálogo aberto;
- **Quando** o dono fecha;
- **Então** o diálogo não reabre sozinho;
- **E** as pendências continuam no avatar e na Visão geral;
- **E** o tour da ADR-0032 abre em seguida, se ainda não foi visto.

## Decisões (refino de 01/12/2026, Victor)

- Passo de regime sai (só Simples até 2027); entra a primeira alíquota do mês.
- Serviços: nome + forma de cobrança, sem sugestão pelo CNAE.
- Ordem: diálogo primeiro, tour depois.
- Protótipo aprovado antes do desenvolvimento.

## Decisões pendentes

- Nenhuma.

## Contexto técnico

- **Objetivo observável:** conta nova com empresa, alíquota, admin no time e serviços gravados na
  primeira entrada.
- **Comportamento atual:** PROVADO — `register-tenant` pede nome e CNPJ no cadastro
  (`supabase/functions/register-tenant/index.ts`); PROVADO — consulta de CNPJ pela BrasilAPI
  (`.harness/integrations/brasilapi-cnpj.md`, `CnpjLookupField`); PROVADO — tour e guia em
  `src/components/onboarding/` com estado em `localStorage`; PROVADO — super-admin em
  `tenants.super_admin_user_id` (US-0066); PROVADO — serviço só fica ativo com modelo de receita
  (`20261125110000_servico_ativo_so_com_modelo.sql`), formas em `service_revenue_models.formas`.
- **Quando abre:** super-admin, conta criada depois do deploy (marca de "configuração inicial vista"
  por conta no banco, não no navegador), sem marca gravada. Falha na leitura do estado vira "já visto"
  (ADR-0032).
- **Reuso:** `empresaService`, `useDefinirAliquota`, `useMeuCadastroNoTime`, serviços e modelos de
  receita existentes.
- **Restrições:** sem texto explicativo na tela; acessibilidade de diálogo (foco preso, Esc fecha);
  complexidade ≤ 7 por função; props em `src/types`.
- **Provas esperadas:** cenários 1 a 7 com uma conta de teste criada e removida.
- **Fora do escopo:** preços e percentuais; conteúdo do tour.

## Decisões tomadas no desenvolvimento

- **Conta nova voltava a não nascer.** No ensaio, criar a conta de teste falhou: o seed de atividades
  internas da US-0066 (20261201170000) grava sem `cost_center_id`, obrigatório desde 20260921120000, e o
  INSERT da conta inteira caía. Desde 01/12/2026 o cadastro (`register-tenant`) não conseguia criar conta.
  A migration desta história corrige o seed: Administrativo, Atestado médico e Férias no centro
  Administrativo; Comercial e Marketing no Comercial (os centros padrão da conta nova).
- **Linha "Geral":** a conta nova já nasce com a linha "Serviços Prestados" (padrão do produto). Os
  serviços do diálogo vão para a linha "Geral", criada quando a conta não tem uma com esse nome.
- **Centro de custo do serviço** (obrigatório): "Operação", onde a hora de projeto cai; sem ele, o
  primeiro centro ativo.
- **Formas de cobrança** com os nomes do protótipo (Escopo fechado, Êxito, Por hora, Indicação,
  Cortesia); escolher mais de uma cria um modelo de receita com a composição, como no catálogo.
- **Você no time:** cargo, vínculo e o valor mensal do vínculo (salário, pró-labore, contrato PJ ou
  bolsa), porque o item "Seu cadastro no time" da Visão geral só fica pronto com os três. Grava pelo
  cadastro de sempre, sem versão do funcionário (ver o achado sobre `employee_versions` na US-0070).
- **Convites:** o cadastro de pessoa exige CPF, admissão e valores; o passo tem "Convidar pessoas", que
  abre o cadastro em outra aba, sem fechar o diálogo.
- **Serviço grava ao adicionar;** a lixeira apaga. "Concluir" com nome e forma preenchidos adiciona o
  serviço antes de ir ao resumo.
- **Clique fora não fecha** (só Esc, X ou os botões do resumo), para não perder o diálogo sem querer.
- **Resumo:** os itens obrigatórios da Visão geral, em "Pronto" e "Falta", e "X de Y".

## Implementação

Branch `feat/us-0067-configuracao-inicial`. Migration `20261202130000_configuracao_inicial` (aplicada em
produção em 02/12/2026; rollback em `supabase/rollback/20261202130000_configuracao_inicial_rollback.sql`).

- **Banco:** `tenants.configuracao_inicial_vista_em` (as 3 contas existentes marcadas na migration); RPC
  `marcar_configuracao_inicial_vista(p_tenant_id)` (definer, `assert_tenant_access` e só o super-admin);
  `seed_tenant_activity_types` com centro de custo.
- **Front:** `ConfiguracaoInicial` no `AppLayout`, antes do `GuidedTour`; `useConfiguracaoInicial`
  (abre para o super-admin sem a marca; leitura com falha vira "vista"); `useTour` espera o diálogo
  (`pendente`). Passos em `src/components/configuracoes/inicial/`: Empresa (o `FormularioDaEmpresa`,
  extraído da tela Empresa, e o logo), Alíquota do mês (`useDefinirAliquota`), Você no time,
  O que vocês vendem (`configuracaoInicialService.criarServico` → `catalogoService.salvarServico`) e o
  resumo (`useConfiguracaoMinima`). "Terminar nas configurações" vai para `/configuracoes`.
- **Provas** (ensaio em produção numa transação desfeita, com uma conta de teste criada como o
  `register-tenant` cria — usuário, conta, dono e uma segunda pessoa — e desfeita no fim):
  - C1: as 3 contas existentes marcadas; a conta nova sem marca, com o dono como super-admin.
  - C2/C3: empresa, alíquota (11,2 no Financeiro vigente) e cadastro (cargo, Sócio, pró-labore) gravados
    pelo dono.
  - C5: serviço sem modelo nasce inativo; com a forma, ativo; a lixeira apaga (modelos em cascata).
  - C7: o dono marca; outra pessoa da conta e o admin de outra conta → 42501.
  - Seed corrigido: as 5 atividades padrão com centro (Administrativo ou Comercial).
  - C4 e C6 e o tour depois do diálogo: conferir na tela (as pendências vêm da Visão geral).
