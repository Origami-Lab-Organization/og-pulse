/** Dados da empresa da conta (US-0066, parte 2). Regras em `src/lib/configuracoes/empresa.ts`. */

export interface DadosDaEmpresa {
  cnpj: string;
  razao_social: string;
  nome_fantasia: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  fuso_horario: FusoHorario;
  logo_url: string | null;
}

export type CampoDaEmpresa = Exclude<keyof DadosDaEmpresa, 'fuso_horario' | 'logo_url'>;

export enum FusoHorario {
  BRASILIA = 'America/Sao_Paulo',
  NORONHA = 'America/Noronha',
  MANAUS = 'America/Manaus',
  RIO_BRANCO = 'America/Rio_Branco',
}

export interface CampoDeTextoDaEmpresaProps {
  campo: CampoDaEmpresa;
  rotulo: string;
  dados: DadosDaEmpresa;
  onChange: (campo: CampoDaEmpresa, valor: string) => void;
  obrigatorio?: boolean;
  className?: string;
  inputMode?: 'numeric' | 'text';
  formatar?: (valor: string) => string;
  /** Obrigatório vazio num cadastro já começado: borda de aviso. */
  falta?: boolean;
}

export interface FormularioDaEmpresaProps {
  dados: DadosDaEmpresa;
  setDados: import('react').Dispatch<import('react').SetStateAction<DadosDaEmpresa>>;
  daReceita: boolean;
  setDaReceita: (daReceita: boolean) => void;
}

/** O logo no cartão da prévia: clicar abre o modal de envio. */
export interface LogoDaEmpresaProps {
  logoUrl: string | null;
  nome: string;
  onEditar: () => void;
}

export interface LogoDaEmpresaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logoUrl: string | null;
  nome: string;
}

/** A prévia ao lado do formulário: como a empresa aparece, com o que ainda falta. */
export interface PreviaDaEmpresaProps {
  dados: DadosDaEmpresa;
  onEditarLogo: () => void;
}

/** Um pedaço do endereço na prévia; `falta` marca o obrigatório vazio. */
export interface PedacoDoEndereco {
  texto: string;
  falta: boolean;
}

/** Cadastro de quem está na tela, sem valores: só o que diz se está completo (US-0066). */
export interface MeuCadastroNoTime {
  employeeId: string;
  cargo: string | null;
  vinculo: string | null;
  valorPreenchido: boolean;
}

export interface PedacoDoEnderecoProps {
  pedaco: PedacoDoEndereco;
}

export interface EnderecoDaPreviaProps {
  linhas: PedacoDoEndereco[][];
}

export interface StatusDoCadastroProps {
  cadastro: MeuCadastroNoTime;
}

/** O que o modal do logo vai gravar ao salvar: um arquivo novo, ou tirar o atual. */
export interface LogoEscolhido {
  arquivo: File;
  url: string;
}

export interface QuadroDoLogoProps {
  url: string | null;
  nome: string;
}

export interface AreaDeEnvioDoLogoProps {
  erro: string | null;
  onArquivo: (arquivo: File) => void;
}

/** Um dado da prévia: rótulo com ícone em cima, valor embaixo. */
export interface DadoDaPreviaProps {
  icone: import('lucide-react').LucideIcon;
  rotulo: string;
  children: import('react').ReactNode;
}
