/**
 * Conteúdo da Central de Ajuda.
 *
 * Cada tópico responde três coisas, na ordem em que a pessoa pergunta: o que a tela é, como
 * ela usa, e como pedir o mesmo pelo MCP no chat.
 *
 * Duas regras que este arquivo respeita:
 *
 * 1. **O tópico é governado pela mesma capacidade da rota** (ADR-0027). Ajuda de tela que a
 *    pessoa não abre é ruído, e pior, sugere acesso que ela não tem. `requiresCapability`
 *    aqui é sempre igual ao `requireCapability` da rota em `App.tsx`.
 * 2. **Só existe o que existe.** Onde não há ferramenta de MCP, o tópico diz isso em vez de
 *    prometer. As ferramentas listadas foram conferidas em `apps/mcp-drive/src/index.ts`,
 *    `apps/mcp-activities/src/index.ts` e `apps/mcp-prospeccao/src/index.ts`.
 */
import type { CapabilityRequirement } from '@/lib/access/capabilities';

export type McpServer = 'drive' | 'activities' | 'prospeccao';

export interface HelpMcp {
  /** Qual servidor atende. `null` quando ainda não há ferramenta para o assunto. */
  server: McpServer | null;
  /** Nomes exatos das ferramentas, como o cliente de MCP as expõe. */
  tools?: string[];
  /** Frase que a pessoa pode digitar no chat. Escrita como se falasse, não como comando. */
  example?: string;
  /** Quando não há ferramenta, o que dizer no lugar. */
  note?: string;
}

export interface HelpTopic {
  id: string;
  title: string;
  /** Rota da tela, quando o tópico tem uma. */
  route?: string;
  /** Mesma capacidade da rota. Ausente = todo mundo autenticado vê o tópico. */
  requiresCapability?: CapabilityRequirement;
  /** O que a tela é, em uma ou duas frases. */
  what: string;
  /** Como a pessoa interage. Passos, não features. */
  how: string[];
  mcp: HelpMcp;
}

export interface HelpGroup {
  id: string;
  label: string;
  topics: HelpTopic[];
}

const SEM_MCP_MARCACAO: HelpMcp = {
  server: null,
  note:
    'Marcar ponto não passa pelo chat, e é decisão: a marcação é registro de jornada com efeito trabalhista, feita no momento em que acontece. Pedir a um modelo para marcar por você descolaria o registro do fato.',
};

export const HELP_GROUPS: HelpGroup[] = [
  {
    id: 'meu-dia',
    label: 'Meu dia',
    topics: [
      {
        id: 'timesheet',
        title: 'Timesheet — apontar as próprias horas',
        route: '/my-timesheet',
        what:
          'Onde você registra as horas trabalhadas por projeto e atividade, e submete o período para aprovação.',
        how: [
          'Escolha a semana no seletor de período.',
          'Lance as horas na linha do projeto e da atividade correspondente. Só aparecem os projetos em que você está alocado.',
          'Confira o total do período antes de submeter — depois de submetido, a correção passa por quem aprova.',
          'Submeta. O período fica travado para edição e vai para a fila de aprovação.',
        ],
        mcp: {
          server: 'drive',
          tools: ['log_project_hours', 'list_logged_hours'],
          example: 'Lança 6 horas de ontem no projeto Cobrança Automática, revisão do relatório.',
          note:
            'Lançar de novo na mesma data corrige o valor, não duplica. O banco só aceita hora em projeto onde você está alocado, e recusa período já travado — as mesmas regras da tela. Submeter o período segue na tela, porque é o ato que fecha o mês.',
        },
      },
      {
        id: 'outlook',
        title: 'E-mails e Agenda — o seu Outlook no Pulse',
        route: '/meus-emails',
        what:
          'A sua caixa de entrada e a sua agenda do Microsoft 365, lidas com a sua própria conta. Ninguém mais vê o que está ali, a não ser o e-mail que você salvar num projeto.',
        how: [
          'Abra E-mails ou Agenda, em Meu Espaço no menu, e clique em "Conectar conta Microsoft". A autorização fica guardada neste navegador.',
          'Em E-mails: Prioritários e Outros como no Outlook, busca em toda a caixa, anexos e resposta a convite de reunião.',
          'Na Agenda: calendário do mês, novo compromisso com convidados, Teams e repetição, e o vínculo da reunião a um rito do projeto.',
          'Se a Microsoft pedir aprovação de um administrador, fale com quem cuida do Microsoft 365 da empresa.',
        ],
        mcp: {
          server: null,
          note: 'Não há ferramenta de MCP para e-mail e agenda: o acesso é com a sua conta Microsoft, dentro do Pulse.',
        },
      },
      {
        id: 'notas-e-sino',
        title: 'Notas e notificações — no topo de qualquer tela',
        requiresCapability: 'nota:usar',
        what:
          'No canto de cima, o sino mostra as notificações que você ainda não leu, e o caderno abre as suas notas. As notas são suas e podem ser compartilhadas com pessoas ou com a empresa.',
        how: [
          'Sino: abra a notificação para ir direto à tela dela; "Marcar todas como lidas" limpa o contador.',
          'Notas: "Nova nota", escreva e salve. Fixe no topo as que você mais usa.',
          'Para compartilhar, escolha pessoas ou abra para a empresa inteira. Quem recebe lê, mas só você edita, e quem recebe é avisado no sino.',
          'Depois de salvar, anexe arquivos de até 10 MB.',
        ],
        mcp: {
          server: null,
          note: 'Ainda não há ferramenta de MCP para notas e notificações; elas ficam no Pulse.',
        },
      },
      {
        id: 'ponto',
        title: 'Meu Ponto — marcação de jornada',
        route: '/jornada',
        what:
          'Registro de entrada, intervalo e saída, com resumo diário e banco de horas. É separado do timesheet: ponto é jornada, timesheet é alocação de esforço em projeto.',
        how: [
          'Marque entrada, intervalo e saída no dia corrente.',
          'Confira o resumo diário e o saldo de banco de horas.',
          'Divergência em dia fechado vira pedido de ajuste, com justificativa, e vai para aprovação.',
        ],
        mcp: SEM_MCP_MARCACAO,
      },
    ],
  },
  {
    id: 'comercial',
    label: 'Comercial',
    topics: [
      {
        id: 'prospeccao',
        title: 'Oportunidades: do primeiro contato à venda',
        route: '/comercial/oportunidades',
        requiresCapability: 'prospeccao:ler',
        what:
          'O quadro comercial de ponta a ponta: do primeiro toque ao fechamento. Cada card é uma oportunidade de negócio de uma empresa, com os contatos dela dentro, e termina em Ganho (vendemos) ou Perda (com o motivo).',
        how: [
          'O quadro mostra o Pipeline em colunas. Cada card leva a empresa no título e, abaixo, o serviço e o nome da Oportunidade, quando houver. O card avisa em vermelho quando uma tarefa da oportunidade venceu — é o único aviso de prazo. O botão Filtros recorta por empresa, contato, responsável, alavanca e canal.',
          'Uma empresa pode ter mais de uma oportunidade. O balão amarelo no card avisa que a mesma empresa tem outra oportunidade em andamento, de Em cadência em diante: alinhe com quem conduz antes de um novo toque.',
          'Na ficha da oportunidade, em Contatos, inclua as pessoas da empresa e marque o papel de cada uma: decisor, influenciador, usuário, bloqueador ou campeão. Os dados de cada pessoa se editam em Contatos.',
          'Para registrar uma atividade, escreva o que aconteceu na caixa do rodapé da ficha e clique em Registrar — o botão só habilita com texto. Marcar com quem foi e anexar são opcionais. O sistema conta o toque e agenda a próxima data pela cadência.',
          'Esgotada a cadência (quatro toques sem resposta), a oportunidade continua em Em cadência, sem próxima data: registrar a perda é decisão sua, com o motivo "Sem resposta / sem contato". O card só avança por evento verificável: "Respondeu" entra pelo registro, não pelo arraste.',
          'Fechou negócio? Arraste o card para Ganho (de Reunião feita em diante) e informe a data e o valor vendido. Dá para registrar sem valor — o card fica sinalizado até alguém preencher.',
          'Perdeu? Arraste para Perda e escolha o motivo: sem resposta, proposta recusada por preço ou escopo, concorrente, entre outros. As colunas Ganho e Perda mostram os últimos 30 dias; "Ver todos" traz o resto. Arrastar de volta para o quadro reabre a oportunidade.',
        ],
        mcp: {
          server: 'prospeccao',
          tools: [
            'search_companies',
            'get_company',
            'create_company',
            'update_company',
            'list_contacts',
            'my_agenda',
            'get_contact',
            'create_contact',
            'update_contact',
            'register_activity',
            'move_contact_stage',
            'mark_contact_won',
            'undo_contact_win',
            'discard_contact',
            'reopen_contact',
            'check_company_duplicates',
            'create_contact_with_company',
            'list_prospecting_options',
            'list_prospect_tasks',
            'create_prospect_task',
            'update_prospect_task',
            'get_prospecting_metrics',
          ],
          example:
            'Cadastra a empresa Acme, CNPJ 11.222.333/0001-81, e a Maria Souza como contato dela, diretora de operações. Depois registra que mandei um e-mail de apresentação hoje.',
          note:
            'Ganho, Perda e a data da reunião passam pelo chat com as mesmas regras da tela, que moram no banco: Ganho só de Reunião feita em diante, e a perda sempre com motivo. As métricas saem com o mesmo cálculo da aba Métricas. Excluir contato, apagar atividade e anexar arquivo continuam só na tela.',
        },
      },
      {
        id: 'orcamentos',
        title: 'Orçamentos — montar e versionar',
        route: '/budgets/new',
        requiresCapability: 'orcamento:ler',
        what:
          'Composição do orçamento por cargo, material, assinatura e fornecedor, com margem calculada e versionamento.',
        how: [
          'Escolha o cliente e o tipo de serviço; o catálogo preenche os cargos disponíveis.',
          'Informe horas por cargo e por mês. A margem é recalculada a cada mudança.',
          'Margem abaixo do mínimo bloqueia o salvamento e pede aprovação de quem tem alçada.',
          'Salvar cria uma versão nova em vez de sobrescrever — o histórico da negociação fica inteiro.',
        ],
        mcp: {
          server: null,
          note:
            'Não há ferramenta de MCP para orçamento. O que o orçamento decide (preço, margem, alçada) é compromisso comercial, e o modelo não tem como confirmar a intenção de quem negocia. Consulte pelas Oportunidades e monte na tela.',
        },
      },
      {
        id: 'clientes',
        title: 'Clientes',
        route: '/comercial/empresas?aba=clientes',
        requiresCapability: ['cliente:ler', 'prospeccao:ler'],
        what: 'A carteira: as empresas com Ganho ou projeto, na aba Clientes de Empresas.',
        how: [
          'A empresa vira cliente sozinha quando a Oportunidade chega a Ganho; não há cadastro de cliente.',
          'Abra o cliente para ver os projetos e as oportunidades ligadas a ele.',
          'Nome, CNPJ e site vêm da empresa; quem pode editar empresas e oportunidades edita.',
          'Cliente pediu extensão ou contrato novo? Na página da empresa, "Nova Oportunidade" oferece "Do zero", que passa pela Qualificação, e "Já qualificada": escolha o serviço e confirme Budget e Timing com o que sabemos e a fonte. Authority e Need vêm do relacionamento, e a Oportunidade entra direto em Oportunidade qualificada, mesmo que a empresa já tenha outra em andamento.',
          'No projeto de cliente em andamento, o GP abre a extensão pelo botão "Nova Oportunidade" do projeto. Ela já vem com o nome "Extensão — projeto", o serviço do projeto e o GP como responsável, e aparece na Visão Geral do projeto até terminar em Ganho ou Perda.',
        ],
        mcp: {
          server: null,
          note:
            'Sem ferramenta própria. O nome do cliente aparece na lista de projetos pelo MCP, em `list_projects`.',
        },
      },
      {
        id: 'servicos',
        title: 'Serviços e catálogo',
        route: '/configuracoes/servicos',
        requiresCapability: 'catalogo:editar',
        what:
          'A árvore de serviços e atividades que alimenta orçamento e apontamento. Mexer aqui muda o que aparece para todo mundo.',
        how: [
          'Crie a linha de serviço primeiro, depois os itens dentro dela.',
          'Marque se o item é serviço ou atividade: é o que define onde ele aparece no apontamento.',
          'Item em uso não é excluído, é desativado — para não quebrar orçamento e histórico.',
        ],
        mcp: {
          server: null,
          note: 'Sem ferramenta de MCP. É cadastro-base do tenant e muda o que todos veem.',
        },
      },
    ],
  },
  {
    id: 'projetos',
    label: 'Projetos',
    topics: [
      {
        id: 'portfolio',
        title: 'Portfólio — os projetos por fase',
        route: '/projetos/portfolio',
        requiresCapability: 'projeto:ler',
        what:
          'Os projetos com cliente, gerente, período e etapa. É a porta de entrada para a tela do projeto. Quem vê o portfólio inteiro vê todos os projetos da empresa; os demais, os projetos de que fazem parte. Valores, metas e pendências aparecem para quem lê o financeiro.',
        how: [
          'Filtre por etapa, cliente ou gerente para achar o projeto.',
          'Abra o projeto para chegar em equipe, atividades, financeiro, arquivos e OKRs.',
          'A etapa do portfólio é o que governa o que a tela do projeto mostra.',
        ],
        mcp: {
          server: 'drive',
          tools: ['list_projects', 'find_project'],
          example: 'Quais projetos estão na etapa de entrega de valor?',
        },
      },
      {
        id: 'produtos',
        title: 'Produtos — o que a casa constrói para si',
        route: '/projetos/produtos',
        requiresCapability: 'produto:ler',
        what:
          'Os produtos internos, como o Pulse e o Harness: quanto já investimos em horas, quem é o responsável, quem trabalha neles agora, o próximo marco do roadmap e a última release.',
        how: [
          'Cada produto é um projeto do tipo "Produto interno": sem cliente, não faturável, com as horas no centro Projeto Interno.',
          'Use "Novo produto" para cadastrar. O responsável é o gerente do projeto, e a equipe vem das alocações.',
          'O clique no produto abre o projeto: roadmap, atividades, releases e arquivos ficam lá, como em qualquer projeto.',
          'O custo das horas só aparece para quem vê o financeiro; as horas aparecem para todos que abrem a tela.',
        ],
        mcp: {
          server: null,
          note: 'Ainda não há ferramenta de MCP para a visão de produtos; o projeto de cada produto é lido pelas ferramentas de projeto.',
        },
      },
      {
        id: 'atividades',
        title: 'Atividades do projeto — o kanban',
        route: '/projetos/portfolio',
        requiresCapability: 'projeto:ler',
        what:
          'O quadro de cards do projeto, com colunas de Product Backlog a Done, sprint, pontos, responsável e bloqueio.',
        how: [
          'Crie o card na coluna de backlog e descreva a user story e os critérios de aceitação.',
          'Associe o card à sprint quando ele entrar no ciclo.',
          'Avance o card uma coluna por vez. Card bloqueado não avança, e a coluna recusa entrada acima do limite de trabalho em andamento.',
          'Bloqueio exige motivo. É o que aparece no status da sprint como impedimento.',
        ],
        mcp: {
          server: 'activities',
          tools: [
            'list_project_cards',
            'get_card_details',
            'create_card',
            'update_card',
            'move_card',
            'block_card',
            'unblock_card',
            'archive_card',
            'get_sprint_status',
            'list_sprints',
            'assign_card_to_sprint',
          ],
          example:
            'Cria um card no projeto Cobrança Automática para ajustar o relatório de horas, com 3 pontos, e joga na sprint atual.',
          note:
            'Só para LER o quadro, o og-pulse-drive também resolve, com list_project_activities — útil se você instalou apenas ele. Criar, mover e bloquear exigem o og-pulse-activities.',
        },
      },
      {
        id: 'arquivos',
        title: 'Arquivos do projeto — pasta no OneDrive',
        route: '/projetos/portfolio',
        requiresCapability: 'arquivo-projeto:ler',
        what:
          'A pasta do projeto no OneDrive, vinculada ao registro do projeto no Pulse. O Pulse guarda o vínculo; o arquivo mora no OneDrive.',
        how: [
          'Abra a aba de arquivos na tela do projeto para navegar na pasta.',
          'Projeto sem pasta vinculada precisa da pasta criada antes do primeiro arquivo.',
          'O acesso ao arquivo é o seu acesso no OneDrive — o Pulse não amplia nem reduz isso.',
        ],
        mcp: {
          server: 'drive',
          tools: [
            'microsoft_login',
            'microsoft_status',
            'list_project_folder',
            'create_project_folder',
            'upload_to_project',
          ],
          example:
            'Sobe o arquivo ~/Downloads/ata-kickoff.docx na pasta Execução do projeto Cobrança Automática.',
        },
      },
      {
        id: 'emails-projeto',
        title: 'E-mails do projeto — decisões registradas',
        route: '/meus-emails',
        requiresCapability: 'email-projeto:ler',
        what:
          'Aconteceu uma decisão importante e ela está num e-mail? Salve no projeto para ter rastreabilidade. O Pulse guarda uma cópia do e-mail, então quem não recebeu a mensagem também consegue ler.',
        how: [
          'Abra o e-mail em E-mails e use "Salvar no projeto". Escolha o projeto e, se quiser, escreva em uma frase o que foi decidido.',
          'Com o projeto ligado a uma pasta do OneDrive, os anexos podem ir junto: ficam em E-mails, dentro da pasta do projeto.',
          'Na tela do projeto, a aba E-mails lista o que foi salvo. Quem salvou e o gerente do projeto podem editar o resumo ou remover o e-mail.',
          'A cópia não muda depois de salva. Se precisar corrigir, remova e salve de novo.',
        ],
        mcp: {
          server: null,
          note: 'Ainda não há ferramenta de MCP para e-mails do projeto: salvar e consultar acontece no Pulse.',
        },
      },
      {
        id: 'reunioes-projeto',
        title: 'Reuniões do projeto — a gravação do Teams vira texto',
        route: '/projetos/portfolio',
        requiresCapability: 'transcricao:ler',
        what:
          'O que foi dito numa reunião some da memória em poucos dias. Aqui a transcrição do Teams chega sozinha no projeto, com quem falou e quando, e dá para buscar depois.',
        how: [
          'Na Agenda, ao criar a reunião do Teams, escolha o projeto (rito ou não) e deixe ligado "Gravar e transcrever automaticamente".',
          'Reunião que você já organizou: abra na Agenda e use "Vincular a um projeto". Só quem organizou consegue trazer a transcrição.',
          'Uns 10 a 20 minutos depois de a reunião acabar, a transcrição aparece na aba Reuniões do projeto e você recebe um aviso no sino. Com pressa, use "Buscar transcrições agora" na aba.',
          'Abra a reunião e clique em "Copiar para a IA": a transcrição vai junto com as instruções para notas organizadas por assunto, com decisões e próximos passos. Cole na IA que você usa e traga as notas para "Resumo e notas", ou importe o arquivo .md/.txt. Fica registrado quem trouxe e quando.',
          'Use os filtros para achar o que falta: "Sem resumo" mostra as reuniões transcritas que ainda não têm resumo; "Pendentes", as que estão por acontecer ou esperando a transcrição.',
          'A busca procura no título, no que foi dito e no resumo. Dentro da reunião, dá para buscar no texto e baixar em .txt.',
        ],
        mcp: {
          server: null,
          note: 'Ainda não há ferramenta de MCP para reuniões: pedir e ler a transcrição acontece no Pulse.',
        },
      },
      {
        id: 'alocacoes',
        title: 'Alocações — quem está em quê',
        route: '/projetos/alocacoes',
        requiresCapability: 'alocacao:ler',
        what:
          'Horas planejadas por pessoa e por mês, com a carga total contra a capacidade. É planejamento, não apontamento.',
        how: [
          'Escolha o ano e filtre por gerente ou projeto.',
          'Expanda a pessoa para ver a quebra por projeto.',
          'Editar a célula do mês muda o planejado. Mês fechado e alocação interna dependem de alçada específica.',
          'O semáforo compara planejado com capacidade: é ele que mostra sobrecarga antes de ela acontecer.',
        ],
        mcp: {
          server: 'drive',
          tools: ['list_project_team'],
          example: 'Quem está alocado no projeto Cobrança Automática e quantas horas cada um tem?',
        },
      },
      {
        id: 'financeiro-projeto',
        title: 'Financeiro do projeto',
        route: '/analises/financeiro',
        requiresCapability: 'financeiro:ler',
        what:
          'Receita, custo, comissão e margem do projeto. É dado sensível: a barreira está no banco, não na tela.',
        how: [
          'Abra a aba financeira do projeto ou a análise financeira consolidada.',
          'Custo lançado em período fechado só é corrigido por quem tem alçada para reabrir.',
          'A margem vem da hora lançada, não da planejada — divergência aqui costuma ser apontamento faltando.',
        ],
        mcp: {
          server: null,
          note:
            'De propósito nenhuma ferramenta de MCP devolve valor de contrato, custo ou margem. As listas de projeto pelo MCP dizem isso explicitamente na própria descrição. Consulte financeiro na tela, autenticado.',
        },
      },
      {
        id: 'okrs',
        title: 'OKRs e estratégia',
        route: '/estrategia',
        requiresCapability: 'iniciativa:editar',
        what:
          'Objetivos, resultados-chave, iniciativas e check-ins, no ciclo vigente. Também existem OKRs por projeto.',
        how: [
          'Escolha o ciclo. Objetivo sem ciclo não entra no acompanhamento.',
          'Registre o check-in no resultado-chave: é o check-in que move o progresso, não a edição da meta.',
          'Iniciativa é o trabalho que persegue o resultado — ligue uma à outra para o quadro fazer sentido.',
        ],
        mcp: {
          server: 'drive',
          tools: ['list_project_okrs'],
          example: 'Como está o progresso dos OKRs do projeto Cobrança Automática?',
        },
      },
    ],
  },
  {
    id: 'pessoas',
    label: 'Pessoas',
    topics: [
      {
        id: 'funcionarios',
        title: 'Funcionários — ficha completa',
        route: '/employees',
        requiresCapability: 'pessoa:ler-ficha-completa',
        what:
          'Cadastro das pessoas com dados pessoais, contrato, custo, benefícios e ferramentas.',
        how: [
          'Busque a pessoa e abra a ficha.',
          'Mudança com efeito financeiro cria uma versão com data de vigência, em vez de sobrescrever o histórico.',
          'O perfil de acesso aparece na ficha, mas é alterado em Configurações → Perfis de Acesso.',
        ],
        mcp: {
          server: null,
          note:
            'Sem ferramenta de MCP. Dado pessoal e remuneração não passam por um contexto de modelo — é a mesma razão pela qual as ferramentas de projeto não devolvem custo.',
        },
      },
      {
        id: 'meu-time',
        title: 'Meu Time — apontamento de terceiros',
        route: '/analises/meu-time',
        requiresCapability: 'timesheet-terceiro:ler',
        what:
          'O acompanhamento do apontamento da equipe: quem lançou, quem está atrasado e qual o ritmo.',
        how: [
          'Filtre pelo período e pelo seu time.',
          'A lente de aderência mostra quem tem lançamento faltando.',
          'Corrigir apontamento de outra pessoa exige a capacidade de editar timesheet de terceiro.',
        ],
        mcp: {
          server: 'drive',
          tools: ['list_logged_hours', 'log_project_hours'],
          example: 'Quem do meu time não lançou hora nesta semana?',
          note:
            'Corrigir apontamento de outra pessoa pelo chat exige a capacidade de editar timesheet de terceiro — sem ela o banco recusa, como recusa na tela.',
        },
      },
      {
        id: 'ferias',
        title: 'Férias',
        route: '/rh/ferias',
        requiresCapability: 'ferias:gerir',
        what: 'Solicitações de férias, saldo por pessoa e aprovação.',
        how: [
          'A pessoa solicita pela própria área; a aprovação acontece aqui.',
          'O aprovador é quem está designado para aquela pessoa, não qualquer gerente.',
          'O saldo considera o período aquisitivo — não é contagem simples de dias.',
        ],
        mcp: { server: null, note: 'Sem ferramenta de MCP. Aprovação é ato de gestão com efeito trabalhista.' },
      },
      {
        id: 'recrutamento',
        title: 'Vagas e candidaturas',
        route: '/rh/vagas',
        requiresCapability: ['vaga:editar', 'candidatura:ler'],
        what:
          'Vagas publicadas, candidaturas recebidas e currículos. A página pública de candidatura sai daqui.',
        how: [
          'Publique a vaga para gerar o link público de candidatura.',
          'A candidatura chega na lista e notifica quem responde por recrutamento.',
          'O currículo é lido dentro do seu tenant — nunca de outro.',
        ],
        mcp: { server: null, note: 'Sem ferramenta de MCP. Currículo é dado pessoal de terceiro que nem é usuário do sistema.' },
      },
      {
        id: 'desligamentos',
        title: 'Desligamentos',
        route: '/rh/desligamentos',
        requiresCapability: 'desligamento:executar',
        what: 'Processo de desligamento, com documentos e verbas.',
        how: [
          'Abra o desligamento a partir da ficha da pessoa.',
          'Os documentos e as verbas ficam ligados ao desligamento, não à ficha.',
          'A pessoa desligada sai das listas ativas e passa a aparecer em funcionários desligados.',
        ],
        mcp: { server: null, note: 'Sem ferramenta de MCP.' },
      },
    ],
  },
  {
    id: 'configuracao',
    label: 'Configuração',
    topics: [
      {
        id: 'perfis',
        title: 'Perfis de Acesso — quem vê o quê',
        route: '/configuracoes/perfis',
        requiresCapability: 'configuracao:editar',
        what:
          'Os perfis do tenant e as capacidades que cada um concede. Ligar uma capacidade aqui muda o acesso no banco, não só na tela — passou a ser configuração, não deploy.',
        how: [
          'Abra o perfil no card para ver e alterar o que ele pode.',
          'A aba Pessoas move alguém de perfil. Cada pessoa tem exatamente um perfil.',
          'Acumulação de função tem dois caminhos: criar um perfil composto, ou dar uma exceção pontual na aba Exceções. Se a mesma exceção aparece em três pessoas, o que falta é um perfil.',
          'Ninguém altera o próprio acesso, nem sendo admin. E o banco recusa deixar o tenant sem alguém capaz de gerir perfis.',
        ],
        mcp: {
          server: null,
          note:
            'Sem ferramenta de MCP, por desenho. Conceder acesso é a última coisa que se delega a um modelo — e o banco recusaria de todo modo, porque a escrita de perfil exige admin e nega auto-alteração.',
        },
      },
      {
        id: 'admin',
        title: 'Configurações — parâmetros da empresa',
        route: '/configuracoes/precos',
        requiresCapability: 'configuracao:editar',
        what:
          'Custo da Hora por cargo, encargos e perfil de folha, configurações financeiras, feriados, centros de custo, tipos de atividade e lembretes.',
        how: [
          'Cada item do menu Configurações é um parâmetro que o resto do sistema consome — mudança aqui reflete em orçamento, custo e folha.',
          'Feriado cadastrado entra no cálculo de capacidade e de dias úteis.',
          'Lembrete de timesheet dispara para quem tem apontamento faltando.',
        ],
        mcp: { server: null, note: 'Sem ferramenta de MCP. É parâmetro-base do tenant.' },
      },
    ],
  },
];
