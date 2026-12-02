/** Dia da semana na numeração ISO 8601, a mesma de `timesheet_reminder_settings.employee_reminder_day`. */
export enum DiaDaSemana {
  SEGUNDA = 1,
  TERCA = 2,
  QUARTA = 3,
  QUINTA = 4,
  SEXTA = 5,
  SABADO = 6,
  DOMINGO = 7,
}

/** Um momento da semana: dia e horário `HH:MM`, num fuso que quem usa sabe qual é. */
export interface DiaEHorario {
  dia: DiaDaSemana;
  horario: string;
}
