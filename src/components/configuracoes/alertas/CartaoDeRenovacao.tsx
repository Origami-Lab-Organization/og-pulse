import { useFormContext, useWatch } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';
import { LinhaDeAjuste } from '@/components/configuracoes/LinhaDeAjuste';
import { DIAS_MAXIMOS_DA_RENOVACAO, DIAS_MINIMOS_DA_RENOVACAO, diasDigitados, OPCOES_DO_SERVICO } from '@/lib/renovacao';
import {
  ModoDoServico,
  type CampoDeDiasProps,
  type FormularioDeAlertas,
  type LinhaDaRenovacaoProps,
  type ServicoDaRenovacaoProps,
} from '@/types/alertas';

/**
 * Prazo da renovação em Configurações › Alertas (US-0098): por linha de serviço, ligada ou não, com os
 * dias antes do fim; dentro dela, cada serviço segue a linha, tem prazo próprio ou fica desligado.
 */

const MUDAR = { shouldDirty: true };

export function CampoDeDias(props: CampoDeDiasProps) {
  const { valor, rotulo, disabled, onChange } = props;
  return (
    <label className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
      <Input
        type="number"
        inputMode="numeric"
        min={DIAS_MINIMOS_DA_RENOVACAO}
        max={DIAS_MAXIMOS_DA_RENOVACAO}
        step={1}
        className="h-[34px] w-[76px] text-right font-mono text-[13px]"
        aria-label={rotulo}
        disabled={disabled}
        value={valor}
        onChange={(e) => onChange(diasDigitados(e.target.value))}
        onBlur={() => valor < DIAS_MINIMOS_DA_RENOVACAO && onChange(DIAS_MINIMOS_DA_RENOVACAO)}
      />
      dias
    </label>
  );
}

function ServicoDaRenovacao(props: ServicoDaRenovacaoProps) {
  const { linha, indice } = props;
  const { control, setValue } = useFormContext<FormularioDeAlertas>();
  const linhaLigada = useWatch({ control, name: `renovacao.${linha}.ligada` });
  const servico = useWatch({ control, name: `renovacao.${linha}.servicos.${indice}` });
  const campo = `renovacao.${linha}.servicos.${indice}` as const;
  const desligado = servico.modo === ModoDoServico.DESLIGADO || (servico.modo === ModoDoServico.LINHA && !linhaLigada);
  return (
    <LinhaDeAjuste rotulo={servico.nome} desligado={desligado} recuado>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {servico.modo === ModoDoServico.PROPRIO && (
          <CampoDeDias valor={servico.dias} rotulo={`Dias antes do fim: ${servico.nome}`} onChange={(v) => setValue(`${campo}.dias`, v, MUDAR)} />
        )}
        <ControleSegmentado
          valor={servico.modo}
          opcoes={OPCOES_DO_SERVICO}
          onChange={(v) => setValue(`${campo}.modo`, v as ModoDoServico, MUDAR)}
          rotuloAcessivel={`Renovação: ${servico.nome}`}
        />
      </div>
    </LinhaDeAjuste>
  );
}

function LinhaDaRenovacao(props: LinhaDaRenovacaoProps) {
  const { indice } = props;
  const { control, setValue } = useFormContext<FormularioDeAlertas>();
  const linha = useWatch({ control, name: `renovacao.${indice}` });
  return (
    <>
      <LinhaDeAjuste rotulo={linha.nome} desligado={!linha.ligada}>
        <div className="flex items-center gap-3">
          <CampoDeDias
            valor={linha.dias}
            rotulo={`Dias antes do fim: ${linha.nome}`}
            disabled={!linha.ligada}
            onChange={(v) => setValue(`renovacao.${indice}.dias`, v, MUDAR)}
          />
          <Switch
            checked={linha.ligada}
            onCheckedChange={(v) => setValue(`renovacao.${indice}.ligada`, v, MUDAR)}
            aria-label={`Renovação de ${linha.nome} ligada`}
          />
        </div>
      </LinhaDeAjuste>
      {linha.servicos.map((s, j) => (
        <ServicoDaRenovacao key={s.servicoId} linha={indice} indice={j} />
      ))}
    </>
  );
}

export function CartaoDeRenovacao() {
  const { control } = useFormContext<FormularioDeAlertas>();
  const linhas = useWatch({ control, name: 'renovacao' }) ?? [];
  return (
    <CartaoDeConfiguracao titulo="Prazo da renovação" semRecuo>
      {linhas.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhuma linha de serviço</p>
      ) : (
        linhas.map((l, i) => <LinhaDaRenovacao key={l.linhaId} indice={i} />)
      )}
    </CartaoDeConfiguracao>
  );
}
