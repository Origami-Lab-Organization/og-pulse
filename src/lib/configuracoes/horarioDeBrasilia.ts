import type { DiaDaSemana, DiaEHorario } from '@/types/horarioSemanal';

/**
 * Os lembretes gravam o horário em UTC (`timesheet_reminder_settings`), e a tela mostrava "(UTC)"
 * para o admin fazer a conta. Desde 2019 o Brasil não tem horário de verão: Brasília é sempre
 * UTC−3, então a conversão é fixa (US-0069). O fuso por empresa chega com a US-0066.
 *
 * Quando a conversão passa da meia-noite, o dia muda junto: sexta 22:00 em Brasília é sábado
 * 01:00 em UTC. Converter só o horário faria o lembrete sair um dia antes (ou depois).
 */
const DESLOCAMENTO_HORAS = 3;
const HORAS_NO_DIA = 24;
const DIAS_NA_SEMANA = 7;

function resto(valor: number, divisor: number): number {
  return ((valor % divisor) + divisor) % divisor;
}

function deslocarComDia(momento: DiaEHorario, horas: number): DiaEHorario {
  const [h, m] = momento.horario.split(':').map(Number);
  const deslocado = h + horas;
  const dias = Math.floor(deslocado / HORAS_NO_DIA);
  const hora = resto(deslocado, HORAS_NO_DIA);
  return {
    dia: (resto(momento.dia - 1 + dias, DIAS_NA_SEMANA) + 1) as DiaDaSemana,
    horario: `${String(hora).padStart(2, '0')}:${String(m ?? 0).padStart(2, '0')}`,
  };
}

/** Qualquer dia serve de âncora quando só o horário importa (o alerta dos gestores não tem dia). */
const SEM_DIA = 1 as DiaDaSemana;

export function utcParaBrasilia(hhmm: string): string {
  return deslocarComDia({ dia: SEM_DIA, horario: hhmm }, -DESLOCAMENTO_HORAS).horario;
}

export function brasiliaParaUtc(hhmm: string): string {
  return deslocarComDia({ dia: SEM_DIA, horario: hhmm }, DESLOCAMENTO_HORAS).horario;
}

export function diaEHorarioUtcParaBrasilia(momento: DiaEHorario): DiaEHorario {
  return deslocarComDia(momento, -DESLOCAMENTO_HORAS);
}

export function diaEHorarioBrasiliaParaUtc(momento: DiaEHorario): DiaEHorario {
  return deslocarComDia(momento, DESLOCAMENTO_HORAS);
}

/** Data de hoje em Brasília (AAAA-MM-DD): a mesma que o banco usa no prazo das exceções (US-0066). */
export function hojeEmBrasilia(agora: Date = new Date()): string {
  return new Date(agora.getTime() - DESLOCAMENTO_HORAS * 3_600_000).toISOString().slice(0, 10);
}
