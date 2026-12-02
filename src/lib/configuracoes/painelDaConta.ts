import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { SENIORITY_OPTIONS } from '@/types/roleRate';
import { ContaAzulConnectionStatus } from '@/types/contaAzul';
import {
  AvisoAutomatico,
  SituacaoDaIntegracao,
  TipoDePendencia,
  type IntegracoesDaConta,
  type LinhaDeIntegracao,
  type LinhaDePendencia,
  type PendenciaDoMes,
} from '@/types/painelDaConta';

/**
 * Textos do painel da conta (US-0068). O banco devolve dado cru (tipo, contagem, data); aqui ele
 * vira a frase curta da linha e o botão que leva à tela que resolve. Nenhum valor financeiro passa
 * por aqui.
 */

const DIA_MS = 86_400_000;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` sozinho é dia local; com hora, é instante. */
function paraData(iso: string): Date {
  if (!DATA_ISO.test(iso)) return new Date(iso);
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
}

function inicioDoDia(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Dias inteiros entre a data e `hoje` (dia da conta). */
export function diasDesde(iso: string, hoje: string): number {
  return Math.round((inicioDoDia(paraData(hoje)) - inicioDoDia(paraData(iso))) / DIA_MS);
}

export function dataCurta(iso: string): string {
  return format(paraData(iso), 'dd/MM');
}

export function dataCompleta(iso: string): string {
  return format(paraData(iso), 'dd/MM/yyyy');
}

/** "hoje 05:00", "ontem 17:05" ou "28/11 09:30". */
export function quandoFoi(iso: string, hoje: string): string {
  const hora = format(paraData(iso), 'HH:mm');
  const dias = diasDesde(iso, hoje);
  if (dias === 0) return `hoje ${hora}`;
  if (dias === 1) return `ontem ${hora}`;
  return `${dataCurta(iso)} ${hora}`;
}

export function haQuantosDias(iso: string, hoje: string): string {
  const dias = diasDesde(iso, hoje);
  if (dias <= 0) return 'hoje';
  return dias === 1 ? 'há 1 dia' : `há ${dias} dias`;
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

function mesPorExtenso(iso: string): string {
  return format(paraData(iso), 'MMMM', { locale: ptBR });
}

function rotuloDaSenioridade(valor: string): string {
  return SENIORITY_OPTIONS.find((s) => s.value === valor)?.label ?? valor;
}

function detalheDosPrecos(p: PendenciaDoMes): string | null {
  const nomes = (p.papeis ?? []).map((x) => `${x.papel} ${rotuloDaSenioridade(x.senioridade).toLowerCase()}`);
  const resto = (p.quantidade ?? 0) - nomes.length;
  if (!nomes.length) return null;
  return resto > 0 ? `${nomes.join(', ')} e mais ${resto}` : nomes.join(', ');
}

function tituloDasExcecoes(p: PendenciaDoMes, hoje: string): string {
  const q = p.quantidade ?? 0;
  const dias = p.vence_em ? diasDesde(hoje, p.vence_em) : 0;
  const quando = dias <= 0 ? 'hoje' : `em ${plural(dias, 'dia', 'dias')}`;
  return `${plural(q, 'exceção de acesso vence', 'exceções de acesso vencem')} ${quando}`;
}

type MontaLinha = (p: PendenciaDoMes, hoje: string) => Omit<LinhaDePendencia, 'chave'>;

const LINHAS: Record<TipoDePendencia, MontaLinha> = {
  [TipoDePendencia.DAS]: (p) => ({
    titulo: `DAS de ${mesPorExtenso(p.apuracao!)} não lançado`,
    detalhe: p.vencimento ? `vence em ${dataCurta(p.vencimento)}` : null,
    acao: 'Lançar DAS',
    url: '/financeiro/impostos',
    capacidade: 'financeiro:editar',
  }),
  [TipoDePendencia.ALIQUOTA]: (p) => ({
    titulo: 'Alíquota de impostos sem atualização',
    detalhe: p.atualizada_em ? `desde ${dataCompleta(p.atualizada_em)}` : null,
    acao: 'Atualizar alíquota',
    url: '/configuracoes/impostos',
    capacidade: 'configuracao:editar',
  }),
  [TipoDePendencia.FERIADOS]: (p) => ({
    titulo: `Feriados de ${p.ano} para revisar`,
    detalhe: `${plural(p.nacionais ?? 0, 'nacional', 'nacionais')}, ${p.locais ?? 0} da cidade`,
    acao: 'Ver feriados',
    url: '/configuracoes/feriados',
    capacidade: 'configuracao:editar',
  }),
  [TipoDePendencia.PRECOS]: (p) => ({
    titulo: plural(p.quantidade ?? 0, 'papel sem valor por hora', 'papéis sem valor por hora'),
    detalhe: detalheDosPrecos(p),
    acao: 'Tabela de preços',
    url: '/configuracoes/precos',
    capacidade: 'configuracao:editar',
  }),
  [TipoDePendencia.PONTO]: (p) => ({
    titulo: `Ponto de ${mesPorExtenso(p.mes!)} sem fechamento`,
    detalhe: null,
    acao: 'Fechar o ponto',
    url: '/jornada/relatorios',
    capacidade: 'ponto:ler-relatorio',
  }),
  [TipoDePendencia.EXCECOES]: (p, hoje) => ({
    titulo: tituloDasExcecoes(p, hoje),
    detalhe: [p.pessoa, p.capacidade].filter(Boolean).join(', ') || null,
    acao: (p.quantidade ?? 0) > 1 ? 'Ver exceções' : 'Ver exceção',
    url: '/configuracoes/excecoes',
    capacidade: 'configuracao:editar',
  }),
};

export function linhasDePendencia(pendencias: readonly PendenciaDoMes[], hoje: string): LinhaDePendencia[] {
  return pendencias
    .filter((p) => p.tipo in LINHAS)
    .map((p) => ({ chave: p.tipo, ...LINHAS[p.tipo](p, hoje) }));
}

export const ROTULO_DO_AVISO: Record<AvisoAutomatico, string> = {
  [AvisoAutomatico.NF]: 'NF a emitir',
  [AvisoAutomatico.PAGAMENTO]: 'Pagamento previsto',
  [AvisoAutomatico.PONTO]: 'Ponto',
  [AvisoAutomatico.TIMESHEET]: 'Lembrete de timesheet',
  [AvisoAutomatico.RETOMAR]: 'Empresa para retomar',
  [AvisoAutomatico.ACOMPANHADA]: 'Mudança em empresa acompanhada',
};

/** Domínios de capacidade sensível na ordem em que mais pesam. */
const AREAS_SENSIVEIS: ReadonlyArray<[string, string]> = [
  ['folha', 'Folha'],
  ['financeiro', 'Financeiro'],
  ['pessoas', 'Dados pessoais'],
  ['comercial', 'Orçamentos'],
  ['conciliacao', 'Conciliação'],
  ['ponto', 'Ponto'],
  ['recrutamento', 'Recrutamento'],
  ['projeto', 'Projetos'],
  ['integracoes', 'Integrações'],
  ['plataforma', 'Plataforma'],
];

/** "Folha e financeiro", "Folha, financeiro e mais 4"; nulo sem nenhum. */
export function resumoDasAreasSensiveis(dominios: readonly string[]): string | null {
  const nomes = AREAS_SENSIVEIS.filter(([d]) => dominios.includes(d)).map(([, nome], i) => (i ? nome.toLowerCase() : nome));
  if (!nomes.length) return null;
  if (nomes.length <= 2) return nomes.join(' e ');
  return `${nomes.slice(0, 2).join(', ')} e mais ${nomes.length - 2}`;
}

export const ROTULO_DA_SITUACAO: Record<SituacaoDaIntegracao, string> = {
  [SituacaoDaIntegracao.CONECTADA]: 'Conectado',
  [SituacaoDaIntegracao.COM_ERRO]: 'Com erro',
  [SituacaoDaIntegracao.RECONECTAR]: 'Reconectar',
  [SituacaoDaIntegracao.DESLIGADA]: 'Não conectado',
};

function linhaDoContaAzul(c: IntegracoesDaConta['conta_azul'], hoje: string): LinhaDeIntegracao {
  const nome = 'Conta Azul';
  if (!c) return { nome, detalhe: null, situacao: SituacaoDaIntegracao.DESLIGADA };
  if (c.status === ContaAzulConnectionStatus.Reconnect) return { nome, detalhe: c.erro, situacao: SituacaoDaIntegracao.RECONECTAR };
  if (c.erro) return { nome, detalhe: c.erro, situacao: SituacaoDaIntegracao.COM_ERRO };
  const detalhe = c.sincronizou_em ? `sincronizou ${quandoFoi(c.sincronizou_em, hoje)}` : null;
  return { nome, detalhe, situacao: SituacaoDaIntegracao.CONECTADA };
}

function linhaDoOneDrive(o: IntegracoesDaConta['onedrive']): LinhaDeIntegracao {
  const nome = 'OneDrive';
  if (!o) return { nome, detalhe: null, situacao: SituacaoDaIntegracao.DESLIGADA };
  const pasta = o.pasta.split('/').filter(Boolean).pop() ?? o.pasta;
  return { nome, detalhe: `pasta ${pasta}`, situacao: SituacaoDaIntegracao.CONECTADA };
}

function linhaDoTeams(t: IntegracoesDaConta['teams'], hoje: string): LinhaDeIntegracao {
  const nome = 'Transcrição do Teams';
  if (!t) return { nome, detalhe: null, situacao: SituacaoDaIntegracao.DESLIGADA };
  const quando = t.verificou_em ? dataCurta(t.verificou_em) : null;
  if (t.erro) {
    const detalhe = quando ? `falhou em ${quando}, ${t.erro}` : t.erro;
    return { nome, detalhe, situacao: SituacaoDaIntegracao.COM_ERRO };
  }
  const detalhe = t.verificou_em ? `verificou ${quandoFoi(t.verificou_em, hoje)}` : null;
  return { nome, detalhe, situacao: SituacaoDaIntegracao.CONECTADA };
}

export function linhasDeIntegracao(integracoes: IntegracoesDaConta, hoje: string): LinhaDeIntegracao[] {
  return [
    linhaDoContaAzul(integracoes.conta_azul, hoje),
    linhaDoOneDrive(integracoes.onedrive),
    linhaDoTeams(integracoes.teams, hoje),
  ];
}
