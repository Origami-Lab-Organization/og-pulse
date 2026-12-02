# US-0078 — Feriados e folgas no calendário do ano

- **Status:** Em desenvolvimento (implementada em 02/12/2026; aguarda o teste local do Victor)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Prioridade:** 9 na pasta de desenvolvimento
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Aprovada por / em:** Victor Couto, 02/12/2026, sobre o protótipo
  https://claude.ai/artifact/2Xx8NVxzp5c3xLhcKHRhGS#artboard-FeriadosCalendario
- **Relacionadas:** US-0066 (feriados nacionais automáticos, mudar data e desligar), US-0069 (telas
  de configuração no padrão; a tabela de feriados por ano), ADR-0058 (Configurações em página própria)

## Descrição

**Como** admin da conta,
**quero** ver o ano inteiro num calendário, com os feriados, as folgas e os dias úteis, e agir direto
no dia,
**para** montar o calendário da equipe olhando o ano, e não uma lista de datas soltas.

### Contexto

Hoje Configurações › Feriados e folgas (`/configuracoes/feriados`) é uma tabela por ano: data, dia,
nome, tipo e ações. Ela responde "quais são os feriados", mas não "como fica o ano": onde caem as
emendas, quantos dias úteis sobram, que sexta vale uma folga. Para trocar o dia de um nacional, o
admin acha a linha, abre o diálogo e digita a data; para criar uma folga, abre o formulário vazio e
digita a data de novo.

A mudança é o calendário, com os 12 meses do ano em grade. Cada dia mostra o que é pela cor; clicar
num dia abre o que se pode fazer nele. A tabela saiu: o calendário é a única visão (decisão do
Victor, 02/12/2026, depois do primeiro teste).

### Escopo

- Inclui: o calendário (12 meses, 4 colunas no desktop, menos no celular), única visão da tela;
  seletor de ano na barra da lista; total "N feriados · N folgas · N dias
  úteis" à direita; legenda dos quatro tipos; tooltip com o nome no mouse e no foco; Popover com as
  ações do dia; navegação por teclado; título do formulário pela ação ("Nova folga", "Novo feriado
  da cidade") com a data preenchida; Remover com AlertDialog e botão vermelho.
- Não inclui: arrastar e soltar; trocar o dia de um nacional para outro ano; distinguir folga de
  feriado da cidade no dado (ver Decisões); mudança no banco; a visão Lista (saiu, ver Decisões).

## Critérios de aceite

**Cenário 1: abre no calendário do ano**

- **Dado** que o admin entra em Configurações › Feriados e folgas;
- **Quando** a tela carrega;
- **Então** vê os 12 meses do ano corrente em grade (4 por linha no desktop, 1 no celular), sem
  controle de visão na barra;
- **E** a barra mostra à direita "N feriados · N folgas · N dias úteis" e o "+ Feriado ou folga";
- **E** acima dos meses há a legenda: Feriado nacional, Feriado com o dia trocado, Folga ou feriado
  da cidade, Desligado; fim de semana aparece apagado e hoje com contorno.

**Cenário 2: troca de ano**

- **Dado** o calendário aberto;
- **Quando** o admin escolhe o ano seguinte na barra;
- **Então** o calendário e o total passam a ser daquele ano (fevereiro com 29 dias no bissexto).

**Cenário 3: só o calendário**

- **Dado** que o admin entra em Feriados e folgas, inclusive por um endereço antigo com
  `?visao=lista`;
- **Quando** a tela carrega;
- **Então** vê o calendário do ano, sem o controle "Calendário | Lista" e sem a tabela;
- **E** tudo o que a Lista fazia continua pelo calendário: criar (pelo "+ Feriado ou folga" e pelo
  clique no dia), trocar o dia do nacional, desligar e ligar, editar e remover.

**Cenário 4: tooltip com o nome**

- **Dado** um dia com feriado ou folga;
- **Quando** o admin passa o mouse nele, ou chega nele pelo teclado;
- **Então** um tooltip mostra o nome (e "era dd/mm" ou "desligado", quando for o caso).

**Cenário 5: clique num feriado nacional**

- **Dado** um feriado nacional, como o Tiradentes;
- **Quando** o admin clica nele;
- **Então** abre um Popover com o nome, o selo "Nacional", a data e as ações "Trocar o dia" e
  "Desligar" (ou "Ligar", se desligado);
- **E** "Trocar o dia" abre o diálogo de data presa ao ano do feriado, e salvar grava só a data;
- **E** "Desligar"/"Ligar" grava só o ligado, sem apagar o feriado.

**Cenário 6: clique num dia útil**

- **Dado** um dia útil sem feriado;
- **Quando** o admin clica nele;
- **Então** o Popover oferece "Criar folga" e "Criar feriado da cidade";
- **E** "Criar folga" abre o formulário "Nova folga", pontual, com a data do dia preenchida;
- **E** "Criar feriado da cidade" abre "Novo feriado da cidade", fixo, com o dia e o mês do dia.

**Cenário 7: clique numa folga ou feriado da cidade**

- **Dado** uma folga ou feriado da cidade;
- **Quando** o admin clica nele;
- **Então** o Popover oferece "Editar" e "Remover";
- **E** "Remover" pede confirmação num AlertDialog com o botão vermelho; só ao confirmar o registro é
  apagado.

**Cenário 8: feriado com o dia trocado**

- **Dado** um nacional com a data trocada pela conta (ex.: Corpus Christi de 27/05 para 28/05);
- **Quando** o calendário é mostrado;
- **Então** o dia novo aparece marcado com o tracejado, e o nome acessível, o tooltip e o Popover
  dizem "era 27/05".

**Cenário 9: teclado**

- **Dado** o foco num dia do calendário (um só dia por vez entra no Tab);
- **Quando** o admin usa as setas;
- **Então** o foco anda um dia para os lados e uma semana para cima e para baixo, passando de um mês
  ao outro, sem sair do ano;
- **E** Enter abre as ações do dia, com o foco na primeira; Esc fecha e devolve o foco ao dia.

## Decisões (Victor Couto, 02/12/2026)

- **Só o calendário, sem a Lista** (Victor, 02/12/2026, depois do primeiro teste: "deixar só
  visualização em calendário e não em lista"). Saem a visão Lista, o controle "Calendário | Lista" e
  o parâmetro `?visao=`; o endereço antigo com `?visao=lista` é ignorado e abre o calendário.
- O seletor de ano fica na `BarraDaLista`; à direita, o total e as ações da página
  (`comAcoesDaPagina`).
- Cores só com tokens do tema: nacional (cor da marca, cheio); dia trocado (marca clara, tracejado,
  "era dd/mm"); folga ou feriado da cidade (azul claro, `info`); desligado (riscado e neutro); fim de
  semana apagado; hoje com contorno. A legenda curta não conta como texto explicativo.
- "Inverter" é trocar o dia, e só dentro do mesmo ano (o "mudar data do nacional" que já existe).
- Não tem arrastar e soltar.
- Remover pede confirmação com AlertDialog e botão vermelho (`variant="destructive"`), nunca verde.

Decisões de implementação, dentro do que foi aprovado:

- **Folga × feriado da cidade, sem migration.** O dado não distingue os dois: são avulsos da conta
  (`company_holidays` sem `feriado_nacional`), sem coluna de tipo ou categoria. Criar essa coluna não
  é indispensável para a tela, então **não houve migration**: os dois aparecem com a mesma cor de
  "avulso" e as mesmas ações. O que muda é o título do formulário pela ação ("Nova folga" / "Novo
  feriado da cidade") e o tipo de partida: a folga é pontual (aquele dia), o feriado da cidade é fixo
  (repete todo ano no mesmo dia e mês). O admin pode mudar o tipo no formulário.
- **Total da barra:** "feriados" conta os nacionais ligados no ano; "folgas" conta os avulsos do ano
  (folgas e feriados da cidade, pelo motivo acima). Nacional desligado não entra.
- **Dias úteis:** a regra que o front já usa (`countWorkingDays`, em `src/lib/workingDays.ts`):
  segunda a sexta do ano menos os feriados ligados (nacionais e avulsos) que caem nesses dias.
- **Fim de semana sem feriado:** o Popover oferece só "Criar feriado da cidade" (folga em sábado ou
  domingo não muda nada).
- **Dois registros no mesmo dia:** aparece o nacional ligado; depois o avulso; o desligado por
  último.
- ~~Visão na URL (`?visao=lista`)~~ — saiu com a Lista; o ano continua só na tela.
- **Nacional desligado também tem "Trocar o dia"**, além de "Ligar", como tinha a Lista.

## Pontos em aberto

### Hipóteses para validar

- Abrir a folga como pontual e o feriado da cidade como fixo é o que o admin espera na maioria dos
  casos (ex.: emenda numa sexta × aniversário da cidade).

### Provocações para produto

- Se um dia folga e feriado da cidade precisarem de cores ou totais diferentes, será preciso guardar
  a categoria no dado (migration em `company_holidays`) — impacto possível: legenda com cinco tipos e
  total "N feriados · N feriados da cidade · N folgas".

## Contexto técnico

- **Objetivo observável:** a tela abre com os 12 meses do ano; o clique e o teclado levam às ações do
  dia sem passar pela tabela.
- **Termos do domínio:** feriado nacional (`feriado_nacional` preenchido, criado pelo Pulse; muda a
  data dentro do ano e liga/desliga, não se apaga — trigger `trg_company_holidays_guarda_nacional`);
  avulso (folga ou feriado da cidade; fixo, móvel ou pontual, livre); dia trocado (nacional fora da
  data original — `dataOriginalSeMovido`).
- **Comportamento atual:** PROVADO — tabela por ano em `HolidaysSettingsForm`; `holidayService`
  lê ligados e nacionais desligados (`getDaConfiguracao`) e ajusta o nacional (`ajustarNacional`).
- **Comportamento esperado:** os cenários acima.
- **Superfícies conhecidas:** `src/components/settings/HolidaysSettingsForm.tsx`,
  `src/components/settings/feriados/*`, `HolidayFormDialog`, `DeleteHolidayDialog`,
  `MudarDataDoFeriadoDialog` (sem mudança), `src/lib/configuracoes/calendarioDoAno.ts`,
  `src/types/feriadosCalendario.ts`.
- **Restrições e padrões aplicáveis:** só tokens do tema; sem texto explicativo na tela; botões
  (primário verde para criar e salvar; destrutivo com confirmação e vermelho); complexidade ≤ 7;
  enums em vez de string literal; props em `src/types` — fonte: `.harness/boundaries.md`,
  `.harness/patterns/design-system.md`.
- **Riscos para investigar:** nenhum no banco (sem migration, sem mudança de RLS). A capacidade que
  governa a tela continua `configuracao:editar` (rota existente).
- **Provas esperadas:** unitários da montagem do calendário, ações e dias úteis; integração da
  tela; ponta a ponta com o Supabase falso.
- **Fora do escopo:** arrastar e soltar; categoria de avulso no banco.

## Implementação

**Banco:** nenhuma migration (ver Decisões: folga × feriado da cidade).

**Front:**

- `src/components/settings/HolidaysSettingsForm.tsx`: barra com o ano e o total; o calendário; liga
  as ações do dia aos diálogos;
- `src/components/settings/feriados/CalendarioDoAno.tsx`: legenda, 12 meses, foco itinerante
  (setas), Popover das ações (Esc fecha e devolve o foco ao dia);
- `src/components/settings/feriados/MesDoCalendario.tsx`, `BotaoDoDia.tsx`, `AcoesDoDia.tsx`,
  `estiloDoDia.ts`: grade com `role="grid"`, cada dia um `<button>` com nome acessível completo e
  tooltip, ações por tipo, cores por tokens;
- ~~`src/components/settings/feriados/ListaDeFeriados.tsx`~~: removida com a Lista (02/12/2026),
  com o que só ela usava (`ListaDeFeriadosProps`, `LinhaDoFeriadoProps`, `AcoesDoNacionalProps`,
  `HOLIDAY_TYPE_LABELS`, `VisaoDosFeriados`, `lerVisao`, `parametrosDaVisao`);
- `src/components/settings/HolidayFormDialog.tsx`: título e valores de partida (`titulo`, `inicial`);
  reabre sempre com os valores certos;
- `src/components/settings/DeleteHolidayDialog.tsx`: "Remover {nome}?" com o botão vermelho;
- `src/lib/configuracoes/calendarioDoAno.ts`: montagem do ano, tipo e nome de cada dia, ações,
  totais e dias úteis, vizinho pelas setas;
- `src/types/feriadosCalendario.ts`: enums `TipoDoDia`, `AcaoDoDia` e props.

**Testes:**

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | `src/test/feriados.calendario.integracao.test.tsx › abre no calendário do ano › os 12 meses em grade, legenda e o total do ano na barra`; `e2e/feriados-calendario.spec.ts › abre no calendário do ano: 12 meses, 4 por linha no desktop…`; `src/test/feriados.calendario.logica.test.ts › montagem do calendário do ano` e `dias úteis e totais do ano` |
| 2 | `feriados.calendario.integracao.test.tsx › trocar de ano refaz o calendário`; `feriados.calendario.logica.test.ts › ano bissexto…` |
| 3 | `feriados.calendario.integracao.test.tsx › só o calendário › não há o controle "Calendário \| Lista" nem a tabela` e `o endereço antigo com ?visao=lista abre o calendário`; `configuracoes.telas-padrao › Feriados › só o calendário…`; `e2e/feriados-calendario.spec.ts › só o calendário: sem o "Calendário \| Lista"…`. O que a Lista fazia, agora pelo calendário: `configuracoes.rotina › cenário 6: feriado nacional no calendário` (Trocar o dia preso ao ano, Desligar/Ligar, editar, remover e criar avulso), `configuracoes.telas-padrao › Feriados` (um ano por vez; ações do dia) e `configuracoes.releitura › na tela, o nacional movido mostra a data de antes` ("era dd/mm" no nome do dia e no Popover) |
| 4 | `feriados.calendario.integracao.test.tsx › o foco num feriado mostra o tooltip com o nome`; `e2e › teclado: tooltip no foco…`; `logica › tooltip: nome, "era dd/mm" e "desligado"` |
| 5 | `integracao › clique num nacional: Trocar o dia e Desligar`, `Trocar o dia abre a data presa ao ano e grava só a data`, `Desligar grava só o ligado; o desligado oferece Ligar`; `e2e › clique no Tiradentes → Trocar o dia, dentro do ano, grava só a data` |
| 6 | `integracao › clique num dia útil: Criar folga abre o formulário com a data preenchida e grava a folga`, `Criar feriado da cidade abre o formulário fixo…`; `e2e › clique num dia útil → Criar folga…`; `logica › criar a partir do dia…` |
| 7 | `integracao › clique numa folga: Editar e Remover; Remover pede confirmação com o botão vermelho`, `Editar abre o formulário da folga`; `logica › folga ou feriado da cidade: Editar e Remover` |
| 8 | `integracao › o feriado movido mostra "era dd/mm"`; `logica › nacional com o dia trocado guarda "era dd/mm"…` e `nome completo do dia…` |
| 9 | `integracao › setas andam entre os dias e entre os meses; Esc fecha as ações e devolve o foco ao dia`; `e2e › teclado: tooltip no foco, setas entre os dias, Enter abre as ações e Esc fecha`; `logica › teclado` |

Números em 02/12/2026: unitários 26, integração 15, ponta a ponta 4 (Playwright, porta 8091). Suíte
inteira do Vitest só com as 15 falhas antigas do `main`; `npm run test:e2e` com 14/14.

- **Commits / PR:** branch `feat/us-0078-feriados-calendario` (sobre `feat/us-0075-perfis-pessoas`);
  PR a abrir pelo fluxo do time.
- **Implantada em:** —
