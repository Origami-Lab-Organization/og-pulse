/** Configurações › Alertas (releitura): o mapa dos avisos automáticos do Pulse. */

export enum AreaDoAlerta {
  PROJETOS = 'Projetos',
  PONTO = 'Ponto eletrônico',
  COMERCIAL = 'Comercial',
  MEU_KANBAN = 'Meu Kanban',
}

/** Um aviso automático que ainda não se configura por conta: só mostra quando sai e para quem. */
export interface AlertaDoSistema {
  area: AreaDoAlerta;
  nome: string;
  quando: string;
  paraQuem: string;
}
