import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHideValues } from '@/contexts/HideValuesContext';
import { useInsightsDaEmpresa, useMarcarProposta, usePropostaPendente } from '@/hooks/useInsightsDaEmpresa';
import { reaisCurtos } from '@/lib/prospecting/empresasReceita';
import { quandoFoiGerado } from '@/lib/prospecting/insights';
import { CONFIANCA_DO_TIME, ORIGEM_DO_TIME } from '@/lib/prospecting/funcionarios.constants';
import { ESTADO_DA_PROPOSTA, TEMA_DO_PORTE, TIPO_DE_PROPOSTA } from '@/lib/prospecting/insights.constants';
import type { PropostaDePorte, PropsDaPropostaDaIA, PropsDaSugestaoDaIA } from '@/types/insights';
import { AcaoDoTema, LinkDaFonte } from './PecasDosInsights';

const LIMITE_DA_FONTE = 300;

const rotuloDaConfianca = (valor: string) => CONFIANCA_DO_TIME.find((c) => c.valor === valor)?.rotulo.toLowerCase() ?? valor;

function faixaDaProposta(proposta: PropostaDePorte): string {
  const { tipo, de, ate } = proposta;
  const texto = tipo === TIPO_DE_PROPOSTA.FATURAMENTO ? reaisCurtos : (v: number) => v.toLocaleString('pt-BR');
  return de === ate ? texto(de) : `${texto(de)} a ${texto(ate)}`;
}

/** A proposta pronta: "Usar" preenche o formulário; ela só vale quando a pessoa salva. */
function PropostaDaIA(props: PropsDaPropostaDaIA) {
  const { companyId, proposta, preencher, onUsar } = props;
  const marcar = useMarcarProposta(companyId);
  useHideValues(); // re-renderiza quando o olho de ocultar valores muda
  const usar = () => {
    const { de, ate, confianca, fonte } = proposta;
    preencher({ de, ate, origem: ORIGEM_DO_TIME.ESTIMADO, confianca, fonte: fonte.slice(0, LIMITE_DA_FONTE) });
    onUsar(proposta.id);
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-accent-subtle px-3 py-2.5 text-[13px]">
      <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1.5">
        <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
        <span className="font-semibold tabular-nums">{faixaDaProposta(proposta)}</span>
        <span className="text-muted-foreground">· confiança {rotuloDaConfianca(proposta.confianca)} ·</span>
        <LinkDaFonte fonte={{ url: proposta.fonte }} />
      </span>
      <span className="ml-auto flex gap-1.5">
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2.5 text-xs" disabled={marcar.isPending} onClick={() => marcar.mutate({ id: proposta.id, estado: ESTADO_DA_PROPOSTA.RECUSADA })}>Descartar</Button>
        <Button type="button" size="sm" className="h-7 px-2.5 text-xs" onClick={usar}>Usar</Button>
      </span>
    </div>
  );
}

/** Sem proposta esperando: o "Gerar com IA" do porte e, se já houve, a data da última busca. */
function BuscarComIA({ companyId }: { companyId: string }) {
  const ultima = useInsightsDaEmpresa(companyId).versoesDo(TEMA_DO_PORTE)[0];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-dashed px-3 py-2 text-[13px]">
      <AcaoDoTema companyId={companyId} tema={TEMA_DO_PORTE} jaTem={false} />
      {ultima && <span className="ml-auto text-xs text-muted-foreground">{quandoFoiGerado(ultima.gerado_em)}</span>}
    </div>
  );
}

/**
 * A IA no modal de Informar (US-0057): pede a faixa de funcionários e de faturamento com fonte e,
 * pronta, mostra a do campo com "Usar" e "Descartar". O pedido gera as duas faixas de uma vez.
 */
export function SugestaoDaIA(props: PropsDaSugestaoDaIA) {
  const { companyId, tipo, preencher, onUsar, podeGerar } = props;
  const proposta = usePropostaPendente(companyId, tipo);
  if (proposta) return <PropostaDaIA companyId={companyId} proposta={proposta} preencher={preencher} onUsar={onUsar} />;
  return podeGerar ? <BuscarComIA companyId={companyId} /> : null;
}
