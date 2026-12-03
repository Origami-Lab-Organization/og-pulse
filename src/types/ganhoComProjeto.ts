/** Contratos do Ganho que cria o projeto (US-0093, 03/12/2026). */

/** Uma parcela do orçamento aceito, com as datas sugeridas (`parcelas_do_ganho`). */
export interface ParcelaDoGanho {
  numero: number;
  valor: number;
  /** YYYY-MM-DD */
  vencimento: string;
  /** Data de emissão da NF, YYYY-MM-DD. */
  emissao: string;
}

/** As datas que a pessoa confirma, uma por parcela, na ordem. */
export interface DatasDaParcela {
  vencimento: string;
  emissao: string;
}

/** Quem pode ser o GP do projeto (`gestores_de_projeto`). */
export interface GestorDeProjeto {
  id: string;
  nome: string;
}

/** O que o diálogo junta para criar o projeto. */
export interface DecisoesDoProjeto {
  gpId: string | null;
  datas: DatasDaParcela[];
  cnpj: string;
  /** Sem confirmar, o projeto nasce com a pendência do CNPJ de faturamento. */
  cnpjConfirmado: boolean;
}

/** O Ganho novo com o projeto, num passo só (`registrar_ganho_com_projeto`). */
export interface EntradaDoGanhoComProjeto extends DecisoesDoProjeto {
  prospectId: string;
  wonOn: string;
  budgetId: string | null;
  serviceId: string | null;
}

/** O projeto do Ganho já registrado sem projeto (`criar_projeto_do_ganho`). */
export interface EntradaDoProjetoDoGanho extends DecisoesDoProjeto {
  prospectId: string;
}

/** O estado do projeto no diálogo do Ganho: as decisões da pessoa e o que veio do banco. */
export interface EstadoDoProjetoDoGanho {
  decisoes: DecisoesDoProjeto;
  mudar: (parte: Partial<DecisoesDoProjeto>) => void;
  parcelas: ParcelaDoGanho[];
  gestores: GestorDeProjeto[];
  carregando: boolean;
  erro: unknown;
  /** GP, as datas de todas as parcelas e o CNPJ em ordem. */
  pronto: boolean;
}

export interface PropsDosCamposDoProjeto {
  projeto: EstadoDoProjetoDoGanho;
}

export interface PropsDoSeletorDeGp {
  gestores: GestorDeProjeto[];
  valor: string | null;
  onMudar: (gpId: string) => void;
}

export interface PropsDasParcelasDoGanho {
  parcelas: ParcelaDoGanho[];
  datas: DatasDaParcela[];
  onMudar: (datas: DatasDaParcela[]) => void;
}

export interface PropsDoCnpjDoGanho {
  cnpj: string;
  confirmado: boolean;
  onMudar: (cnpj: string, confirmado: boolean) => void;
}

export interface PropsDoProjetoDoGanhoDialog {
  prospect: import('@/types/prospect').ProspectWithCompany | null;
  /** O orçamento aceito no Ganho. */
  budgetId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** O CNPJ de faturamento no projeto (US-0093): pendente até alguém informar. */
export interface CnpjDeFaturamentoDoProjeto {
  nasceu_do_ganho?: boolean | null;
  cnpj_de_faturamento?: string | null;
  cnpj_de_faturamento_confirmado_em?: string | null;
}

export interface PropsDoCnpjDoProjeto {
  projectId: string;
  projeto: CnpjDeFaturamentoDoProjeto;
  /** Quem gere o projeto; o banco também deixa o financeiro e o comercial informarem. */
  podeGerir: boolean;
}

export interface PropsDoInformarCnpjDialog {
  projectId: string;
  cnpjAtual: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** O "Criar projeto" do Ganho sem projeto, na ficha da Oportunidade. */
export interface PropsDoCriarProjeto {
  prospect: import('@/types/prospect').ProspectWithCompany;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** O projeto dentro do diálogo do Ganho novo. */
export interface PropsDoProjetoNoGanho {
  visivel: boolean;
  projeto: EstadoDoProjetoDoGanho;
}
