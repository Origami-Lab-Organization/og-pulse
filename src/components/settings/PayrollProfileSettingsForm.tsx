import { useMemo, useState } from 'react';
import { usePayrollProfile, usePayrollProfileVersions, useSalvarVersaoDeEncargos } from '@/hooks/usePayrollProfile';
import { useRegimeTributario } from '@/hooks/useRegimeTributario';
import { rotuloDoRegime } from '@/lib/configuracoes/regimeTributario';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { VersoesDosEncargos } from '@/components/settings/VersoesDosEncargos';
import { baseDosEncargos } from '@/lib/configuracoes/encargosDaVigencia';
import { todayLocalDateString } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { CampoPercentualProps, LinhaDeEncargo } from '@/types/configuracaoTelas';
import type { PayrollProfile } from '@/types/payrollProfile';

/**
 * Encargos e folha (US-0069, US-0070): uma tabela só — cada encargo numa linha, com o percentual da
 * CLT e do pró-labore e se incide no 13º e nas férias. Salvar grava uma versão com "Vale a partir
 * de" (ADR-0036); a mesma data corrige a versão do dia. Ao lado, as versões com a data de início.
 *
 * O formulário parte da versão vigente NA data escolhida, não da de hoje: é ela que é gravada e é
 * contra ela que os campos alterados são marcados. Trocar a data troca a base e mantém só o que a
 * pessoa digitou (cada campo alterado segue marcado, contra a versão da nova data). Salvar ou
 * descartar volta a data para hoje.
 */

const ENCARGOS: LinhaDeEncargo[] = [
  { rotulo: 'INSS patronal', clt: 'inssPatronalRate', prolabore: 'inssPatronalProlaboreRate', no13: 'applyInssOn13th', nasFerias: 'applyInssOnVacation' },
  { rotulo: 'RAT', clt: 'ratRate', no13: 'applyRatOn13th', nasFerias: 'applyRatOnVacation' },
  { rotulo: 'Terceiros', clt: 'terceirosRate', no13: 'applyTerceirosOn13th', nasFerias: 'applyTerceirosOnVacation' },
  { rotulo: 'FGTS', clt: 'fgtsRateClt', prolabore: 'fgtsProlaboreRate', no13: 'applyFgtsOn13th', nasFerias: 'applyFgtsOnVacation' },
  { rotulo: 'Outros', clt: 'outrosRate', no13: 'applyOutrosOn13th', nasFerias: 'applyOutrosOnVacation' },
];

/** "8,0" ou "8.0" → 8. A tela mostra com vírgula (releitura); o banco guarda fração. */
function numeroDoCampo(valor: string): number {
  return parseFloat(valor.replace(',', '.'));
}

const pct = (v: number) => (v * 100).toFixed(1).replace('.', ',');
const fracao = (v: string) => numeroDoCampo(v) / 100 || 0;

function doPerfil(profile: PayrollProfile) {
  return {
    fgtsRateClt: pct(profile.fgtsRateClt),
    fgtsRateApprentice: pct(profile.fgtsRateApprentice),
    inssPatronalRate: pct(profile.inssPatronalRate),
    ratRate: pct(profile.ratRate),
    terceirosRate: pct(profile.terceirosRate),
    outrosRate: pct(profile.outrosRate),
    inssPatronalProlaboreRate: pct(profile.inssPatronalProlaboreRate),
    fgtsProlaboreRate: pct(profile.fgtsProlaboreRate),
    applyFgtsOn13th: profile.applyFgtsOn13th,
    applyInssOn13th: profile.applyInssOn13th,
    applyRatOn13th: profile.applyRatOn13th,
    applyTerceirosOn13th: profile.applyTerceirosOn13th,
    applyOutrosOn13th: profile.applyOutrosOn13th,
    applyFgtsOnVacation: profile.applyFgtsOnVacation,
    applyInssOnVacation: profile.applyInssOnVacation,
    applyRatOnVacation: profile.applyRatOnVacation,
    applyTerceirosOnVacation: profile.applyTerceirosOnVacation,
    applyOutrosOnVacation: profile.applyOutrosOnVacation,
  };
}

type FormularioDeEncargos = ReturnType<typeof doPerfil>;

function paraValores(f: FormularioDeEncargos) {
  return {
    ...f,
    fgtsRateClt: fracao(f.fgtsRateClt),
    fgtsRateApprentice: fracao(f.fgtsRateApprentice),
    inssPatronalRate: fracao(f.inssPatronalRate),
    ratRate: fracao(f.ratRate),
    terceirosRate: fracao(f.terceirosRate),
    outrosRate: fracao(f.outrosRate),
    inssPatronalProlaboreRate: fracao(f.inssPatronalProlaboreRate),
    fgtsProlaboreRate: fracao(f.fgtsProlaboreRate),
  };
}

function PilulaDoRegime() {
  const { data: regime } = useRegimeTributario();
  const rotulo = rotuloDoRegime(regime ?? null);
  if (!rotulo) return null;
  return <span className="rounded-full bg-success-subtle px-2.5 py-0.5 text-xs font-semibold text-success-emphasis">{rotulo}</span>;
}

function CampoPercentual(props: CampoPercentualProps) {
  const { id, rotulo, valor, onChange, mudou } = props;
  return (
    <div className="relative ml-auto w-28">
      <Input
        id={id}
        aria-label={rotulo}
        value={valor}
        onChange={(e) => onChange(id, e.target.value)}
        inputMode="decimal"
        className={cn('h-8 pr-7 text-right font-mono tabular-nums', mudou && 'border-warning-emphasis bg-warning-subtle/40')}
      />
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
    </div>
  );
}

export function PayrollProfileSettingsForm() {
  const { data: profile, isLoading } = usePayrollProfile();
  const { data: versoes = [] } = usePayrollProfileVersions();
  const salvarVersao = useSalvarVersaoDeEncargos();

  const [vigencia, setVigencia] = useState(todayLocalDateString());
  const [edicoes, setEdicoes] = useState<Partial<FormularioDeEncargos>>({});

  const base = baseDosEncargos(versoes, vigencia, profile);
  const salvo = useMemo(() => (base ? doPerfil(base) : null), [base]);
  const formData = salvo && { ...salvo, ...edicoes };

  const mudou = (campo: keyof FormularioDeEncargos) => !!salvo && campo in edicoes && edicoes[campo] !== salvo[campo];
  const sujo = (Object.keys(edicoes) as (keyof FormularioDeEncargos)[]).some(mudou);
  const somar = (campos: (keyof FormularioDeEncargos)[]) =>
    campos
      .reduce((total, campo) => total + (numeroDoCampo(String(formData?.[campo] ?? '')) || 0), 0)
      .toFixed(1)
      .replace('.', ',');
  const totalClt = somar(['inssPatronalRate', 'ratRate', 'terceirosRate', 'fgtsRateClt', 'outrosRate']);
  const totalProlabore = somar(['inssPatronalProlaboreRate', 'fgtsProlaboreRate']);

  const handleRateChange = (field: string, value: string) => {
    if (value === '' || /^\d*[.,]?\d{0,2}$/.test(value)) setEdicoes((atuais) => ({ ...atuais, [field]: value }));
  };

  const handleCheckboxChange = (field: string, checked: boolean) => {
    setEdicoes((atuais) => ({ ...atuais, [field]: checked }));
  };

  // Sem alteração a vigência some da barra; a tela volta a mostrar os encargos de hoje.
  const voltarParaHoje = () => {
    setEdicoes({});
    setVigencia(todayLocalDateString());
  };

  const salvar = async () => {
    if (!formData) return;
    await salvarVersao.mutateAsync({ effectiveFrom: vigencia, valores: paraValores(formData) });
    voltarParaHoje();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    salvar().catch(() => undefined);
  };

  if (isLoading || !formData) {
    return <Skeleton className="h-80 w-full rounded-lg" />;
  }

  return (
    <form onSubmit={handleSubmit}>
      <BarraDeSalvar
        sujo={sujo}
        salvando={salvarVersao.isPending}
        bloqueado={!vigencia}
        onSalvar={() => salvar().catch(() => undefined)}
        onDescartar={voltarParaHoje}
        rotuloSalvar="Salvar nova versão"
        vigencia={
          <label className="flex items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
            Vale a partir de
            <Input type="date" className="h-8 w-40 font-mono" value={vigencia} onChange={(e) => setVigencia(e.target.value)} />
          </label>
        }
      />
      <div className="flex flex-wrap items-start gap-4">
      <CartaoDeConfiguracao
        className="flex-[999_1_560px]"
        titulo="Encargos sobre a folha"
        extra={<PilulaDoRegime />}
        semRecuo
        comAcoesDaPagina
      >
        <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Encargo</TableHead>
              <TableHead className="w-36 text-right">CLT</TableHead>
              <TableHead className="w-36 text-right">Pró-labore</TableHead>
              <TableHead className="w-28 text-center">No 13º</TableHead>
              <TableHead className="w-28 text-center">Nas férias</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ENCARGOS.map((e) => (
              <TableRow key={e.rotulo}>
                <TableCell className="font-medium">{e.rotulo}</TableCell>
                <TableCell>
                  <CampoPercentual id={e.clt} rotulo={`${e.rotulo} CLT`} valor={formData[e.clt as keyof FormularioDeEncargos] as string} onChange={handleRateChange} mudou={mudou(e.clt as keyof FormularioDeEncargos)} />
                </TableCell>
                <TableCell>
                  {e.prolabore ? (
                    <CampoPercentual id={e.prolabore} rotulo={`${e.rotulo} pró-labore`} valor={formData[e.prolabore as keyof FormularioDeEncargos] as string} onChange={handleRateChange} mudou={mudou(e.prolabore as keyof FormularioDeEncargos)} />
                  ) : (
                    <span className="block pr-8 text-right text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-center">
                  <Checkbox
                    checked={formData[e.no13 as keyof FormularioDeEncargos] as boolean}
                    onCheckedChange={(checked) => handleCheckboxChange(e.no13, !!checked)}
                    aria-label={`${e.rotulo} incide no 13º`}
                  />
                </TableCell>
                <TableCell className="text-center">
                  <Checkbox
                    checked={formData[e.nasFerias as keyof FormularioDeEncargos] as boolean}
                    onCheckedChange={(checked) => handleCheckboxChange(e.nasFerias, !!checked)}
                    aria-label={`${e.rotulo} incide nas férias`}
                  />
                </TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="font-medium">FGTS do menor aprendiz</TableCell>
              <TableCell>
                <CampoPercentual id="fgtsRateApprentice" rotulo="FGTS do menor aprendiz" valor={formData.fgtsRateApprentice} onChange={handleRateChange} mudou={mudou('fgtsRateApprentice')} />
              </TableCell>
              <TableCell colSpan={3} />
            </TableRow>
            <TableRow className="bg-muted/60 font-semibold hover:bg-muted/60">
              <TableCell>Total</TableCell>
              <TableCell className="pr-11 text-right font-mono tabular-nums">{totalClt}%</TableCell>
              <TableCell className="pr-11 text-right font-mono tabular-nums">{totalProlabore}%</TableCell>
              <TableCell colSpan={2} />
            </TableRow>
          </TableBody>
        </Table>
        </div>
      </CartaoDeConfiguracao>
      <VersoesDosEncargos vigencias={versoes.map((v) => v.effectiveFrom)} aSalvar={sujo ? vigencia : null} />
      </div>
    </form>
  );
}
