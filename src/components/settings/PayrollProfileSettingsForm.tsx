import { useEffect, useState } from 'react';
import { usePayrollProfile, useUpsertPayrollProfile } from '@/hooks/usePayrollProfile';
import { useRegimeTributario } from '@/hooks/useRegimeTributario';
import { rotuloDoRegime } from '@/lib/configuracoes/regimeTributario';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import type { CampoPercentualProps, LinhaDeEncargo } from '@/types/configuracaoTelas';

/**
 * Encargos e folha (US-0069): uma tabela só — cada encargo numa linha, com o percentual da CLT e
 * do pró-labore e se incide no 13º e nas férias. Grava o mesmo perfil de antes
 * (`payroll_profiles`); Salvar fica na barra e só ativa com alteração.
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

function CampoPercentual(props: CampoPercentualProps) {
  const { id, rotulo, valor, onChange } = props;
  return (
    <div className="relative ml-auto w-28">
      <Input
        id={id}
        aria-label={rotulo}
        value={valor}
        onChange={(e) => onChange(id, e.target.value)}
        inputMode="decimal"
        className="h-8 pr-7 text-right font-mono tabular-nums"
      />
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
    </div>
  );
}

export function PayrollProfileSettingsForm() {
  const { data: profile, isLoading } = usePayrollProfile();
  const upsertProfile = useUpsertPayrollProfile();
  const { data: regime } = useRegimeTributario();

  // Form state with percentages (0-100 display)
  const [formData, setFormData] = useState({
    fgtsRateClt: '',
    fgtsRateApprentice: '',
    inssPatronalRate: '',
    ratRate: '',
    terceirosRate: '',
    outrosRate: '',
    inssPatronalProlaboreRate: '',
    fgtsProlaboreRate: '',
    applyFgtsOn13th: true,
    applyInssOn13th: true,
    applyRatOn13th: true,
    applyTerceirosOn13th: true,
    applyOutrosOn13th: false,
    applyFgtsOnVacation: true,
    applyInssOnVacation: true,
    applyRatOnVacation: true,
    applyTerceirosOnVacation: true,
    applyOutrosOnVacation: false,
  });

  const [salvo, setSalvo] = useState(formData);

  useEffect(() => {
    if (profile) {
      const doBanco = {
        fgtsRateClt: (profile.fgtsRateClt * 100).toFixed(1).replace('.', ','),
        fgtsRateApprentice: (profile.fgtsRateApprentice * 100).toFixed(1).replace('.', ','),
        inssPatronalRate: (profile.inssPatronalRate * 100).toFixed(1).replace('.', ','),
        ratRate: (profile.ratRate * 100).toFixed(1).replace('.', ','),
        terceirosRate: (profile.terceirosRate * 100).toFixed(1).replace('.', ','),
        outrosRate: (profile.outrosRate * 100).toFixed(1).replace('.', ','),
        inssPatronalProlaboreRate: (profile.inssPatronalProlaboreRate * 100).toFixed(1).replace('.', ','),
        fgtsProlaboreRate: (profile.fgtsProlaboreRate * 100).toFixed(1).replace('.', ','),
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
      setFormData(doBanco);
      setSalvo(doBanco);
    }
  }, [profile]);

  const sujo = JSON.stringify(formData) !== JSON.stringify(salvo);
  const somar = (campos: string[]) =>
    campos
      .reduce((total, campo) => total + (numeroDoCampo(formData[campo as keyof typeof formData] as string) || 0), 0)
      .toFixed(1)
      .replace('.', ',');
  const totalClt = somar(['inssPatronalRate', 'ratRate', 'terceirosRate', 'fgtsRateClt', 'outrosRate']);
  const totalProlabore = somar(['inssPatronalProlaboreRate', 'fgtsProlaboreRate']);

  const handleRateChange = (field: string, value: string) => {
    // Only allow numbers with up to 2 decimal places
    if (value === '' || /^\d*[.,]?\d{0,2}$/.test(value)) {
      setFormData({ ...formData, [field]: value });
    }
  };

  const handleCheckboxChange = (field: string, checked: boolean) => {
    setFormData({ ...formData, [field]: checked });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    salvar().catch(() => undefined);
  };

  const salvar = async () => {
    await upsertProfile.mutateAsync({
      fgtsRateClt: numeroDoCampo(formData.fgtsRateClt) / 100 || 0,
      fgtsRateApprentice: numeroDoCampo(formData.fgtsRateApprentice) / 100 || 0,
      inssPatronalRate: numeroDoCampo(formData.inssPatronalRate) / 100 || 0,
      ratRate: numeroDoCampo(formData.ratRate) / 100 || 0,
      terceirosRate: numeroDoCampo(formData.terceirosRate) / 100 || 0,
      outrosRate: numeroDoCampo(formData.outrosRate) / 100 || 0,
      inssPatronalProlaboreRate: numeroDoCampo(formData.inssPatronalProlaboreRate) / 100 || 0,
      fgtsProlaboreRate: numeroDoCampo(formData.fgtsProlaboreRate) / 100 || 0,
      applyFgtsOn13th: formData.applyFgtsOn13th,
      applyInssOn13th: formData.applyInssOn13th,
      applyRatOn13th: formData.applyRatOn13th,
      applyTerceirosOn13th: formData.applyTerceirosOn13th,
      applyOutrosOn13th: formData.applyOutrosOn13th,
      applyFgtsOnVacation: formData.applyFgtsOnVacation,
      applyInssOnVacation: formData.applyInssOnVacation,
      applyRatOnVacation: formData.applyRatOnVacation,
      applyTerceirosOnVacation: formData.applyTerceirosOnVacation,
      applyOutrosOnVacation: formData.applyOutrosOnVacation,
    });
    setSalvo(formData);
  };

  if (isLoading) {
    return <Skeleton className="h-80 w-full rounded-lg" />;
  }

  return (
    <form onSubmit={handleSubmit}>
      <BarraDeSalvar
        sujo={sujo}
        salvando={upsertProfile.isPending}
        onSalvar={() => salvar().catch(() => undefined)}
        onDescartar={() => setFormData(salvo)}
      />
      <CartaoDeConfiguracao
        titulo="Encargos sobre a folha"
        extra={
          rotuloDoRegime(regime ?? null) && (
            <span className="rounded-full bg-success-subtle px-2.5 py-0.5 text-xs font-semibold text-success-emphasis">{rotuloDoRegime(regime ?? null)}</span>
          )
        }
        semRecuo
      >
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
                  <CampoPercentual id={e.clt} rotulo={`${e.rotulo} CLT`} valor={formData[e.clt] as string} onChange={handleRateChange} />
                </TableCell>
                <TableCell>
                  {e.prolabore ? (
                    <CampoPercentual id={e.prolabore} rotulo={`${e.rotulo} pró-labore`} valor={formData[e.prolabore] as string} onChange={handleRateChange} />
                  ) : (
                    <span className="block pr-8 text-right text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-center">
                  <Checkbox
                    checked={formData[e.no13] as boolean}
                    onCheckedChange={(checked) => handleCheckboxChange(e.no13, !!checked)}
                    aria-label={`${e.rotulo} incide no 13º`}
                  />
                </TableCell>
                <TableCell className="text-center">
                  <Checkbox
                    checked={formData[e.nasFerias] as boolean}
                    onCheckedChange={(checked) => handleCheckboxChange(e.nasFerias, !!checked)}
                    aria-label={`${e.rotulo} incide nas férias`}
                  />
                </TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="font-medium">FGTS do menor aprendiz</TableCell>
              <TableCell>
                <CampoPercentual id="fgtsRateApprentice" rotulo="FGTS do menor aprendiz" valor={formData.fgtsRateApprentice} onChange={handleRateChange} />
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
      </CartaoDeConfiguracao>
    </form>
  );
}
