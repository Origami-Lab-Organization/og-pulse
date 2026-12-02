import { describe, expect, it } from 'vitest';
import {
  abaPermitida,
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
