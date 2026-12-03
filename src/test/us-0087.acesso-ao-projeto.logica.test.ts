import { describe, expect, it } from 'vitest';
import {
  abaPermitida,
  acessoAsParcelas,
  ctaDoPlanejamento,
  abasDoPlanejamento,
  checklistVisivel,
  podeVerValoresDoProjeto,
  semCamposFinanceiros,
  telaDoProjeto,
} from '@/lib/acessoAoProjeto';
import { TelaDoProjeto } from '@/types/acessoAoProjeto';
import type { CreateProjectInput } from '@/types/project';
import type { PlanningChecklist } from '@/types/projectPlanning';

/** US-0087, cenário 1 — a tela do projeto pergunta o que o banco pergunta: `financeiro:ler`. */

const com = (...capacidades: string[]) => (capacidade: string) => capacidades.includes(capacidade);

describe('quem vê valores do projeto', () => {
  it('só quem tem financeiro:ler', () => {
    expect(podeVerValoresDoProjeto(com('financeiro:ler'))).toBe(true);
    expect(podeVerValoresDoProjeto(com('projeto:editar'))).toBe(false);
    expect(podeVerValoresDoProjeto(com('pessoa:editar-papel', 'projeto:editar', 'projeto:gerir-qualquer'))).toBe(false);
  });
});

describe('qual tela abre em /projects/:id', () => {
  it('completa para quem edita projetos, gere perfis ou lê o financeiro', () => {
    expect(telaDoProjeto(com('projeto:editar'))).toBe(TelaDoProjeto.COMPLETA);
    expect(telaDoProjeto(com('pessoa:editar-papel'))).toBe(TelaDoProjeto.COMPLETA);
    expect(telaDoProjeto(com('financeiro:ler'))).toBe(TelaDoProjeto.COMPLETA);
  });

  it('a do membro para os demais', () => {
    expect(telaDoProjeto(com())).toBe(TelaDoProjeto.DO_MEMBRO);
    expect(telaDoProjeto(com('timesheet-proprio:apontar', 'transcricao:ler', 'portfolio:ler'))).toBe(TelaDoProjeto.DO_MEMBRO);
  });
});

describe('o link ?tab= de quem não lê o financeiro', () => {
  it('Custos e Financeiro caem na Visão Geral', () => {
    expect(abaPermitida('costs', false)).toBe('overview');
    expect(abaPermitida('financial', false)).toBe('overview');
  });

  it('as outras abas e quem lê o financeiro abrem a aba pedida', () => {
    expect(abaPermitida('team', false)).toBe('team');
    expect(abaPermitida('costs', true)).toBe('costs');
    expect(abaPermitida('financial', true)).toBe('financial');
  });
});

describe('planejamento', () => {
  const checklist: PlanningChecklist = {
    items: [
      { key: 'okrs', label: 'Objetivos', required: true, done: true, summary: '' },
      { key: 'team', label: 'Equipe', required: true, done: false, summary: '' },
      { key: 'costs', label: 'Custos', required: false, done: false, summary: '' },
    ],
    requiredDone: 1,
    requiredTotal: 2,
    allRequiredDone: false,
  };

  it('sem financeiro:ler, sem a aba Custos', () => {
    expect(abasDoPlanejamento(false).map((aba) => aba.key)).toEqual(['okrs', 'roadmap', 'team', 'stakeholders']);
    expect(abasDoPlanejamento(true).map((aba) => aba.key)).toContain('costs');
  });

  it('sem financeiro:ler, o checklist perde só o item de Custos (opcional): os obrigatórios ficam iguais', () => {
    const visivel = checklistVisivel(checklist, false);
    expect(visivel.items.map((item) => item.key)).toEqual(['okrs', 'team']);
    expect(visivel.requiredDone).toBe(1);
    expect(visivel.requiredTotal).toBe(2);
    expect(checklistVisivel(checklist, true)).toBe(checklist);
  });
});

describe('editar o projeto sem financeiro:ler', () => {
  const entrada: CreateProjectInput = {
    clientId: 'c1',
    managerId: 'e1',
    name: 'Compete Minas',
    startDate: '2026-06-01',
    totalValue: 0,
    paymentMethod: 'mensal',
    installmentsCount: 1,
    firstInvoiceDate: '2026-07-01',
    dueDay: 10,
    successFeePercent: 5,
    customInstallments: [{ installmentNumber: 1, value: 10, dueDate: '2026-07-10' }],
    description: 'Diagnóstico',
  };

  it('não manda valor, condições comerciais nem parcelas (o padrão do formulário gravaria por cima)', () => {
    const enviado = semCamposFinanceiros(entrada);
    expect(enviado).toEqual({ clientId: 'c1', managerId: 'e1', name: 'Compete Minas', startDate: '2026-06-01', description: 'Diagnóstico' });
    for (const campo of ['totalValue', 'paymentMethod', 'installmentsCount', 'firstInvoiceDate', 'dueDay', 'successFeePercent', 'customInstallments']) {
      expect(enviado).not.toHaveProperty(campo);
    }
  });
});

describe('parcelas (Victor Couto, 02/12/2026)', () => {
  it('quem gere o projeto, com financeiro:editar, gere e registra', () => {
    expect(acessoAsParcelas(com('financeiro:editar'), true)).toEqual({ gerir: true, registrar: true });
  });

  it('o financeiro (financeiro:editar + conciliacao:receber) só registra NF e recebimento, em qualquer projeto', () => {
    expect(acessoAsParcelas(com('financeiro:ler', 'financeiro:editar', 'conciliacao:receber'), false)).toEqual({ gerir: false, registrar: true });
  });

  it('sem financeiro:editar ninguém mexe: nem o GP, nem quem confere o contas a receber', () => {
    expect(acessoAsParcelas(com('projeto:editar'), true)).toEqual({ gerir: false, registrar: false });
    expect(acessoAsParcelas(com('conciliacao:receber'), false)).toEqual({ gerir: false, registrar: false });
  });

  it('o Gerente de outro projeto (financeiro:editar, sem conciliacao:receber) não registra', () => {
    expect(acessoAsParcelas(com('financeiro:ler', 'financeiro:editar'), false)).toEqual({ gerir: false, registrar: false });
  });
});

describe('planejar exige financeiro:ler (Victor Couto, 02/12/2026)', () => {
  it('sem a capacidade, concluir, pedir e aprovar viram o concluir desabilitado', () => {
    for (const cta of ['conclude', 'request_approval', 'awaiting_admin', 'admin_concludes', 'admin_decides'] as const) {
      expect(ctaDoPlanejamento(cta, false)).toBe('blocked');
    }
  });

  it('com a capacidade, e para quem só lê, nada muda', () => {
    expect(ctaDoPlanejamento('conclude', true)).toBe('conclude');
    expect(ctaDoPlanejamento('request_approval', true)).toBe('request_approval');
    expect(ctaDoPlanejamento('read_only', false)).toBe('read_only');
  });
});
