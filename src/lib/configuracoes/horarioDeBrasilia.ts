/**
 * Os lembretes gravam o horário em UTC (`timesheet_reminder_settings`), e a tela mostrava "(UTC)"
 * para o admin fazer a conta. Desde 2019 o Brasil não tem horário de verão: Brasília é sempre
 * UTC−3, então a conversão é fixa (US-0069). O fuso por empresa chega com a US-0066.
 */
const DESLOCAMENTO_HORAS = 3;

function deslocar(hhmm: string, horas: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (((h + horas) % 24) + 24) % 24;
  return `${String(total).padStart(2, '0')}:${String(m ?? 0).padStart(2, '0')}`;
}

export function utcParaBrasilia(hhmm: string): string {
  return deslocar(hhmm, -DESLOCAMENTO_HORAS);
}

export function brasiliaParaUtc(hhmm: string): string {
  return deslocar(hhmm, DESLOCAMENTO_HORAS);
}

/** Data de hoje em Brasília (AAAA-MM-DD): a mesma que o banco usa no prazo das exceções (US-0066). */
export function hojeEmBrasilia(agora: Date = new Date()): string {
  return new Date(agora.getTime() - DESLOCAMENTO_HORAS * 3_600_000).toISOString().slice(0, 10);
}
