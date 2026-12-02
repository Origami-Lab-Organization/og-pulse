import type { RegimeTributario } from '@/types/regimeTributario';
import type { CapabilityRequirement } from '@/lib/access/capabilities';

/** Contratos do mínimo para a conta funcionar (US-0065). Regras em `src/lib/configuracoes/minimoParaFuncionar.ts`. */

export type ItemConfiguracaoId =
  | 'cadastro'
  | 'empresa'
  | 'perfis'
  | 'excecoes'
  | 'servicos'
  | 'precos'
  | 'financeiro'
  | 'encargos'
  | 'impostos'
  | 'centros'
  | 'feriados'
  | 'atividades'
  | 'lembretes'
  | 'integracoes';

export interface ItemConfiguracao {
  id: ItemConfiguracaoId;
  titulo: string;
  url: string;
  obrigatorio: boolean;
  capacidade: CapabilityRequirement;
}

/** Contagens do tenant. Só números e sim/não: nenhuma delas carrega valor financeiro. */
export interface ContagensDeConfiguracao {
  perfis: number;
  excecoes: number;
  /** Serviços ativos com centro de custo. */
  servicosCompletos: number;
  /** Todos os serviços, completos ou não: mais que os completos = em andamento. */
  servicosCadastrados: number;
  /** Linhas ativas da tabela de preços com valor/hora acima de zero. */
  precosComValor: number;
  /** Linhas ativas da tabela de preços, com ou sem valor. */
  precosCadastrados: number;
  /** Versões do Financeiro já vigentes. */
  financeiroVigente: number;
  /** Regime escolhido em Encargos; nulo deixa o item pendente (US-0066). */
  regimeTributario: RegimeTributario | null;
  /** Alíquota de impostos dos orçamentos informada (acima de zero) na versão vigente (US-0072). Só sim/não. */
  impostosInformados: boolean;
  centrosAtivos: number;
  /** Feriados ativos que valem no ano corrente (fixos ou do ano). */
  feriadosDoAno: number;
  atividadesAtivas: number;
  contaAzulConectada: boolean;
  /** Campos obrigatórios da empresa ainda vazios (US-0066). */
  empresaFaltando: number;
  /** Quantos campos obrigatórios a empresa tem, para o resumo. */
  empresaObrigatorios: number;
  /** Cadastro de quem está na tela: cargo, vínculo e valor mensal (US-0066). */
  cadastroCompleto: boolean;
  /** Já tem vínculo, mas falta cargo ou valor. */
  cadastroComecado: boolean;
}

/** Coluna do kanban da Visão geral (US-0065). */
export const EtapaDoItem = {
  A_CONFIGURAR: 'a-configurar',
  EM_ANDAMENTO: 'em-andamento',
  PRONTO: 'pronto',
} as const;
export type EtapaDoItem = (typeof EtapaDoItem)[keyof typeof EtapaDoItem];

export interface EstadoDoItem {
  item: ItemConfiguracao;
  pronto: boolean;
  /** Começado sem chegar ao pronto = em andamento. */
  etapa: EtapaDoItem;
  /** Já nasce pronto com a conta (perfis, centros, feriados, atividades, lembretes). */
  padrao: boolean;
  resumo: string;
}

export interface EstadoDaConfiguracao {
  itens: EstadoDoItem[];
  obrigatorios: number;
  prontos: number;
  pendentes: EstadoDoItem[];
  opcionais: EstadoDoItem[];
  contaPronta: boolean;
}


export interface ColunaDoKanban {
  etapa: EtapaDoItem;
  titulo: string;
  itens: EstadoDoItem[];
}

export interface CartaoDoItemProps {
  estado: EstadoDoItem;
}

export interface ColunaDoKanbanProps {
  coluna: ColunaDoKanban;
}

export interface KanbanDaConfiguracaoProps {
  estado: EstadoDaConfiguracao;
}

/** Painel da conta (US-0068): só busca com a conta pronta. */
export interface VisaoDoPainelProps {
  habilitado: boolean;
}

export interface AlternarVisaoProps {
  estado: EstadoDaConfiguracao;
  verItens: boolean;
  onAlternar: () => void;
}

export interface ConteudoDaVisaoGeralProps {
  estado: EstadoDaConfiguracao | undefined;
  isLoading: boolean;
  isError: boolean;
  mostraPainel: boolean;
}
