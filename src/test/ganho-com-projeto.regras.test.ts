import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0093: as regras do Ganho que cria o projeto fora do diálogo — o que trava o botão (GP, datas,
 * CNPJ), o que vai ao banco, a pendência do CNPJ de faturamento no sino, e a trava da tela no
 * projeto que nasceu do Ganho (parcelas e edição do projeto). O banco confere as mesmas regras
 * (ensaio supabase/tests/us-0093-ganho-cria-o-projeto.sql).
 */

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

import {
  cnpjAceito,
  cnpjDeFaturamentoPendente,
  cnpjParaEnviar,
  cnpjSugerido,
  datasConfirmadas,
  datasSugeridas,
  permissoesDaParcela,
  projetoPronto,
} from '@/lib/prospecting/ganhoComProjeto';
import { alertasSemValores, alertsOf } from '@/lib/portfolioBoard';
import { camposDaEdicaoDoProjeto } from '@/lib/acessoAoProjeto';
import {
  criarProjetoDoGanho,
  informarCnpjDeFaturamento,
  parcelasDoGanho,
  registrarGanhoComProjeto,
} from '@/services/ganhoComProjetoService';
import type { CreateProjectInput } from '@/types/project';

const PARCELAS = [
  { numero: 1, valor: 3333.33, vencimento: '2027-01-10', emissao: '2026-12-03' },
  { numero: 2, valor: 3333.33, vencimento: '2027-02-10', emissao: '2027-01-03' },
];
const DATAS = datasSugeridas(PARCELAS);
const CNPJ_VALIDO = '93009310000158';

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: 'proj1', error: null });
});

describe('Cenário 2: o diálogo só conclui com o GP, as datas e o CNPJ em ordem', () => {
  it('as datas sugeridas são as do orçamento, uma por parcela', () => {
    expect(DATAS).toEqual([
      { vencimento: '2027-01-10', emissao: '2026-12-03' },
      { vencimento: '2027-02-10', emissao: '2027-01-03' },
    ]);
  });

  it('cada parcela precisa das duas datas, com a emissão da NF até o vencimento', () => {
    expect(datasConfirmadas(DATAS, 2)).toBe(true);
    expect(datasConfirmadas(DATAS.slice(0, 1), 2)).toBe(false);
    expect(datasConfirmadas([{ ...DATAS[0], emissao: '2027-01-11' }, DATAS[1]], 2)).toBe(false);
    expect(datasConfirmadas([{ ...DATAS[0], vencimento: '' }, DATAS[1]], 2)).toBe(false);
  });

  it('o CNPJ da matriz vem preenchido quando é válido; inválido, o campo começa vazio', () => {
    expect(cnpjSugerido('93.009.300/0001-12')).toBe('93009300000112');
    expect(cnpjSugerido('93.009.300/0001-13')).toBe('');
    expect(cnpjSugerido(null)).toBe('');
  });

  it('confirmado exige CNPJ válido; pendente aceita vazio, mas não CNPJ com dígito errado', () => {
    expect(cnpjAceito({ cnpj: CNPJ_VALIDO, cnpjConfirmado: true })).toBe(true);
    expect(cnpjAceito({ cnpj: '', cnpjConfirmado: true })).toBe(false);
    expect(cnpjAceito({ cnpj: '', cnpjConfirmado: false })).toBe(true);
    expect(cnpjAceito({ cnpj: '93009310000159', cnpjConfirmado: false })).toBe(false);
  });

  it('sem GP, o botão trava; por hora (sem parcela fixa), basta o GP e o CNPJ', () => {
    const decisoes = { gpId: 'g1', datas: DATAS, cnpj: CNPJ_VALIDO, cnpjConfirmado: true };
    expect(projetoPronto(decisoes, PARCELAS)).toBe(true);
    expect(projetoPronto({ ...decisoes, gpId: null }, PARCELAS)).toBe(false);
    expect(projetoPronto({ ...decisoes, datas: [] }, [])).toBe(true);
  });
});

describe('Cenário 1 e 8: a tela chama as mesmas funções do banco que o chat', () => {
  it('registra o Ganho com o projeto numa chamada só, com as datas na ordem e o CNPJ só com dígitos', async () => {
    const id = await registrarGanhoComProjeto({
      prospectId: 'p1', wonOn: '2026-12-03', budgetId: 'b1', serviceId: null,
      gpId: 'g1', datas: DATAS, cnpj: '93.009.310/0001-58', cnpjConfirmado: true,
    });
    expect(id).toBe('proj1');
    expect(rpc).toHaveBeenCalledWith('registrar_ganho_com_projeto', {
      p_prospect_id: 'p1', p_gp_id: 'g1', p_parcelas: DATAS, p_cnpj: CNPJ_VALIDO, p_cnpj_confirmado: true,
      p_won_on: '2026-12-03', p_budget_id: 'b1', p_service_id: null,
    });
  });

  it('CNPJ vazio vai nulo: o banco sugere o da matriz e o projeto nasce com a pendência', async () => {
    await criarProjetoDoGanho({ prospectId: 'p1', gpId: 'g1', datas: [], cnpj: '', cnpjConfirmado: false });
    expect(rpc).toHaveBeenCalledWith('criar_projeto_do_ganho', {
      p_prospect_id: 'p1', p_gp_id: 'g1', p_parcelas: [], p_cnpj: null, p_cnpj_confirmado: false,
    });
    expect(cnpjParaEnviar('  ')).toBeNull();
  });

  it('a recusa do banco chega a quem chamou, para a tela mostrar a frase', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PU001', message: 'Escolha o GP do projeto entre as pessoas que gerem projetos.' } });
    await expect(
      registrarGanhoComProjeto({ prospectId: 'p1', wonOn: '2026-12-03', budgetId: null, serviceId: null, gpId: 'x', datas: [], cnpj: '', cnpjConfirmado: false }),
    ).rejects.toMatchObject({ code: 'PU001' });
  });

  it('as parcelas do orçamento chegam com o valor em número', async () => {
    rpc.mockResolvedValue({ data: [{ numero: 1, valor: '1000.00', vencimento: '2027-01-10', emissao: '2026-12-03' }], error: null });
    expect(await parcelasDoGanho('b1')).toEqual([{ numero: 1, valor: 1000, vencimento: '2027-01-10', emissao: '2026-12-03' }]);
  });

  it('informar o CNPJ do projeto manda só os dígitos', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await informarCnpjDeFaturamento('proj1', '93.009.310/0001-58');
    expect(rpc).toHaveBeenCalledWith('informar_cnpj_de_faturamento', { p_project_id: 'proj1', p_cnpj: CNPJ_VALIDO });
  });
});

describe('Cenário 6: a pendência "CNPJ de faturamento" no sino', () => {
  const HOJE = '2026-12-03';
  const doGanho = { portfolio_stage: 'planning', start_date: HOJE, end_date: '2027-03-03', nasceu_do_ganho: true };

  it('o projeto do Ganho sem o CNPJ confirmado mostra a pendência, com e sem valores', () => {
    expect(cnpjDeFaturamentoPendente(doGanho)).toBe(true);
    expect(alertsOf(doGanho, HOJE).map((a) => a.text)).toContain('CNPJ de faturamento');
    expect(alertasSemValores(doGanho, HOJE).map((a) => a.text)).toContain('CNPJ de faturamento');
  });

  it('com o CNPJ informado, a pendência sai; projeto antigo nunca tem a pendência', () => {
    const informado = { ...doGanho, cnpj_de_faturamento_confirmado_em: '2026-12-04T10:00:00Z' };
    expect(alertsOf(informado, HOJE).map((a) => a.text)).not.toContain('CNPJ de faturamento');
    expect(alertsOf({ ...doGanho, nasceu_do_ganho: false }, HOJE).map((a) => a.text)).not.toContain('CNPJ de faturamento');
  });
});

describe('Cenário 4 e 7: a trava na tela do projeto que nasceu do Ganho', () => {
  it('parcela do Ganho: valor e exclusão travados; o GP e o financeiro mudam a data', () => {
    expect(permissoesDaParcela(true, true, true)).toEqual({ valor: false, vencimento: true, apagar: false });
    expect(permissoesDaParcela(false, true, true)).toEqual({ valor: false, vencimento: true, apagar: false });
  });

  it('projeto antigo continua como antes: quem gere muda tudo, o financeiro só registra', () => {
    expect(permissoesDaParcela(true, true, false)).toEqual({ valor: true, vencimento: true, apagar: true });
    expect(permissoesDaParcela(false, true, false)).toEqual({ valor: false, vencimento: false, apagar: false });
  });

  it('a edição do projeto do Ganho não manda valor, condições, continuidade, renovação nem modelo', () => {
    const entrada = {
      name: 'Projeto', startDate: '2026-12-03', totalValue: 1, paymentMethod: 'mensal', installmentsCount: 12,
      dueDay: 10, successFeePercent: 5, isContinuous: true, renewalDate: '2027-12-03', serviceRevenueModelId: 'm1',
      managerId: 'g1',
    } as unknown as CreateProjectInput;
    const doGanho = camposDaEdicaoDoProjeto(entrada, true, true);
    expect(doGanho).toEqual({ name: 'Projeto', startDate: '2026-12-03', managerId: 'g1' });
    expect(camposDaEdicaoDoProjeto(entrada, true, false)).toBe(entrada);
  });
});
