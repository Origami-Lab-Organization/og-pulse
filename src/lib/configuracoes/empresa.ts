import { formatCEP, formatCNPJ, unformatCNPJ } from '@/lib/masks';
import type { ReceitaSnapshot } from '@/types/receita';
import {
  FusoHorario,
  type CampoDaEmpresa,
  type DadosDaEmpresa,
  type MeuCadastroNoTime,
  type PedacoDoEndereco,
} from '@/types/empresa';

/**
 * Regras da tela Empresa (US-0066, parte 2). O item "Empresa" da Visão geral só fica pronto com
 * estes campos salvos; complemento, logo e fuso são opcionais (fuso nasce Brasília).
 */
export const CAMPOS_OBRIGATORIOS_DA_EMPRESA: readonly CampoDaEmpresa[] = [
  'cnpj',
  'razao_social',
  'nome_fantasia',
  'cep',
  'logradouro',
  'numero',
  'bairro',
  'cidade',
  'uf',
];

export const FUSOS: readonly { valor: FusoHorario; rotulo: string }[] = [
  { valor: FusoHorario.BRASILIA, rotulo: 'Brasília (GMT−3)' },
  { valor: FusoHorario.NORONHA, rotulo: 'Fernando de Noronha (GMT−2)' },
  { valor: FusoHorario.MANAUS, rotulo: 'Manaus (GMT−4)' },
  { valor: FusoHorario.RIO_BRANCO, rotulo: 'Rio Branco (GMT−5)' },
];

export const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ',
  'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;

export const EMPRESA_VAZIA: DadosDaEmpresa = {
  cnpj: '',
  razao_social: '',
  nome_fantasia: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
  fuso_horario: FusoHorario.BRASILIA,
  logo_url: null,
};

export function camposQueFaltam(dados: DadosDaEmpresa): CampoDaEmpresa[] {
  return CAMPOS_OBRIGATORIOS_DA_EMPRESA.filter((campo) => !dados[campo].trim());
}

/** A Receita escreve em maiúsculas; a tela guarda como veio, só formata CNPJ e CEP. */
export function empresaDaReceita(atual: DadosDaEmpresa, receita: ReceitaSnapshot): DadosDaEmpresa {
  const e = receita.detalhes.endereco;
  return {
    ...atual,
    cnpj: formatCNPJ(receita.cnpj),
    razao_social: receita.razaoSocial,
    nome_fantasia: receita.nomeFantasia ?? atual.nome_fantasia,
    cep: e.cep ? formatCEP(e.cep) : atual.cep,
    logradouro: e.logradouro ?? atual.logradouro,
    numero: e.numero ?? atual.numero,
    complemento: e.complemento ?? atual.complemento,
    bairro: e.bairro ?? atual.bairro,
    cidade: e.municipio ?? atual.cidade,
    uf: (e.uf ?? atual.uf).toUpperCase(),
  };
}

/** Nome que o Pulse mostra para a conta: o fantasia, ou a razão social quando não há fantasia. */
export function nomeDeExibicao(dados: DadosDaEmpresa): string {
  return dados.nome_fantasia.trim() || dados.razao_social.trim();
}

export const TIPOS_DO_LOGO = ['image/png', 'image/jpeg', 'image/webp'] as const;
const LIMITE_DO_LOGO = 2 * 1024 * 1024;

/** O mesmo limite do bucket `tenant-logos`: a tela avisa antes de o envio falhar. */
export function erroDoLogo(arquivo: File): string | null {
  if (!(TIPOS_DO_LOGO as readonly string[]).includes(arquivo.type)) return 'Use PNG, JPG ou WebP';
  if (arquivo.size > LIMITE_DO_LOGO) return 'Imagem acima de 2 MB';
  return null;
}

/** Letra do quadrado do logo enquanto não há imagem. */
export function inicialDaEmpresa(nome: string): string {
  return nome.trim().charAt(0).toUpperCase();
}

export function rotuloDoFuso(fuso: FusoHorario): string {
  return FUSOS.find((f) => f.valor === fuso)?.rotulo ?? fuso;
}

function pedaco(valor: string, rotulo: string): PedacoDoEndereco {
  const texto = valor.trim();
  return texto ? { texto, falta: false } : { texto: rotulo, falta: true };
}

const SEPARADOR = (texto: string): PedacoDoEndereco => ({ texto, falta: false });

/** O endereço em três linhas, como numa etiqueta; o obrigatório vazio vem marcado. */
export function linhasDoEndereco(dados: DadosDaEmpresa): PedacoDoEndereco[][] {
  const complemento = dados.complemento.trim();
  const primeira = [pedaco(dados.logradouro, 'Logradouro'), SEPARADOR(', '), pedaco(dados.numero, 'nº')];
  if (complemento) primeira.push(SEPARADOR(' · '), SEPARADOR(complemento));
  return [
    primeira,
    [pedaco(dados.bairro, 'Bairro'), SEPARADOR(' · '), pedaco(dados.cidade, 'Cidade'), SEPARADOR('/'), pedaco(dados.uf, 'UF')],
    [pedaco(dados.cep, 'CEP')],
  ];
}

/** CNPJ se compara pelos dígitos: com ou sem máscara é o mesmo CNPJ. */
function mesmoValor(a: DadosDaEmpresa, b: DadosDaEmpresa, campo: keyof DadosDaEmpresa): boolean {
  if (campo === 'cnpj') return unformatCNPJ(a.cnpj) === unformatCNPJ(b.cnpj);
  return a[campo] === b[campo];
}

export function mesmosDados(a: DadosDaEmpresa, b: DadosDaEmpresa): boolean {
  return (Object.keys(a) as (keyof DadosDaEmpresa)[]).every((k) => mesmoValor(a, b, k));
}

/** O que falta no cadastro de quem está na tela, na ordem da ficha. */
export function faltasNoCadastro(cadastro: MeuCadastroNoTime): string[] {
  const faltas: string[] = [];
  if (!cadastro.cargo?.trim()) faltas.push('cargo');
  if (!cadastro.vinculo) faltas.push('vínculo');
  if (!cadastro.valorPreenchido) faltas.push('valor mensal');
  return faltas;
}

export function cadastroCompleto(cadastro: MeuCadastroNoTime): boolean {
  return faltasNoCadastro(cadastro).length === 0;
}
