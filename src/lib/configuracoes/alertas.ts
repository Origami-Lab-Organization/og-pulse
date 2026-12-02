import { AreaDoAlerta, type AlertaDoSistema } from '@/types/alertas';

/**
 * Os avisos automáticos do Pulse que ainda não se configuram por conta (levantados dos crons em
 * 01/12/2026; horário de Brasília). Os de timesheet se configuram na mesma tela, acima desta lista.
 */
export const OUTROS_ALERTAS: readonly AlertaDoSistema[] = [
  { area: AreaDoAlerta.PROJETOS, nome: 'NF a emitir em 3 dias e no dia', quando: 'Todo dia, 05:00', paraQuem: 'Administradores' },
  { area: AreaDoAlerta.PROJETOS, nome: 'Pagamento de NF previsto para hoje', quando: 'Todo dia, 05:00', paraQuem: 'Administradores' },
  { area: AreaDoAlerta.PONTO, nome: 'Fechamento do ponto', quando: 'Perto do fechamento, 06:00', paraQuem: 'Quem bate ponto' },
  { area: AreaDoAlerta.PONTO, nome: 'Ajustes de jornada parados', quando: 'Todo dia, 06:00', paraQuem: 'Administradores' },
  { area: AreaDoAlerta.COMERCIAL, nome: 'Mudança em empresa acompanhada', quando: 'Todo dia, 07:00', paraQuem: 'Responsável pela empresa' },
  { area: AreaDoAlerta.COMERCIAL, nome: 'Empresa para retomar', quando: 'No dia combinado, 08:00', paraQuem: 'Responsável pela Oportunidade' },
  { area: AreaDoAlerta.MEU_KANBAN, nome: 'Lembretes do Meu Kanban', quando: 'Na hora marcada', paraQuem: 'A própria pessoa' },
];
