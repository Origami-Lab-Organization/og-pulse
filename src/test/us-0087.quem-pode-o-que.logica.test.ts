import { describe, expect, it } from 'vitest';
import { planningCta } from '@/lib/projectPlanning';
import type { PlanningApproval } from '@/types/projectPlanning';

/**
 * US-0087, cenário 3 — a linha "Concluir o planejamento" da tabela "Quem pode o quê": o GP conclui
 * se o planejado está dentro do orçado; abaixo, pede a aprovação; o admin conclui aprovando; quem não
 * edita o projeto só lê. A guarda no banco de "dentro do orçado" é a TD-0032 (antes de lançar):
 * hoje esta regra vale na tela.
 */

const pedidoAberto = { status: 'requested' } as PlanningApproval;
const base = { allRequiredDone: true, approval: null };

describe('quem conclui o planejamento', () => {
  it('GP do projeto, dentro do orçado: conclui', () => {
    expect(planningCta({ ...base, canEdit: true, canApprove: false, shortfall: 0 })).toBe('conclude');
  });

  it('GP do projeto, abaixo do orçado: pede a aprovação do admin, e espera com o pedido aberto', () => {
    expect(planningCta({ ...base, canEdit: true, canApprove: false, shortfall: 1500 })).toBe('request_approval');
    expect(planningCta({ ...base, canEdit: true, canApprove: false, shortfall: 1500, approval: pedidoAberto })).toBe('awaiting_admin');
  });

  it('admin de projetos, abaixo do orçado: conclui aprovando, ou decide o pedido do GP', () => {
    expect(planningCta({ ...base, canEdit: true, canApprove: true, shortfall: 1500 })).toBe('admin_concludes');
    expect(planningCta({ ...base, canEdit: true, canApprove: true, shortfall: 1500, approval: pedidoAberto })).toBe('admin_decides');
  });

  it('Gerente de outro projeto (não edita este): só lê', () => {
    expect(planningCta({ ...base, canEdit: false, canApprove: false, shortfall: 0 })).toBe('read_only');
  });

  it('sem os obrigatórios, ninguém conclui', () => {
    expect(planningCta({ ...base, allRequiredDone: false, canEdit: true, canApprove: true, shortfall: 0 })).toBe('blocked');
  });
});
