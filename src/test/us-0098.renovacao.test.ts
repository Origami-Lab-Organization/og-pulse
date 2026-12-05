import { describe, expect, it } from 'vitest';
import { entraNaRenovacao, entraNoEncerramentoComRenovacao, mostraBlocoDeRenovacao, naJanelaDaRenovacao, pendenciasDeEncerramento } from '@/lib/encerramento';
import {
  diasDigitados,
  formularioDaRenovacao,
  mudancasDaRenovacao,
  prazoDaRenovacao,
  regraPadraoDaLinha,
  regrasDasLinhas,
  SEM_REGRAS,
  temPrazoInvalido,
} from '@/lib/renovacao';
import { ModoDoServico, type LinhaNaRenovacao, type RegrasDeRenovacao } from '@/types/alertas';
import type { EncerramentoDoProjeto, ProjetoNoEncerramento } from '@/types/encerramento';
import type { PortfolioDaLinha } from '@/lib/catalogo.constants';

/**
 * US-0098 — o prazo da renovação vem da regra da linha de serviço, com o serviço por cima. A mesma
 * regra de `prazo_da_renovacao_do_servico` no banco (ensaio em supabase/tests/us-0098-alertas-de-renovacao.sql).
 */

const linha = (id: string, portfolio: PortfolioDaLinha, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Linha ${id}`,
  portfolio,
  isActive: true,
  sortOrder: 0,
  ...extra,
});
const servico = (id: string, serviceLineId: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Serviço ${id}`,
  serviceLineId,
  desativado: false,
  ...extra,
});

const LINHAS = [linha('projetos', 'projetos'), linha('governo', 'governo'), linha('fomento', 'fomento')];
const SERVICOS = [
  servico('dev', 'projetos', { name: 'Dev. de Software' }),
  servico('consultoria', 'projetos', { name: 'Consultoria' }),
  servico('sebrae', 'governo'),
  servico('lei-do-bem', 'fomento'),
  servico('sem-linha', null),
];

const regras = (r: Partial<RegrasDeRenovacao>): RegrasDeRenovacao => ({ linhas: {}, servicos: {}, ...r });
const prazo = (serviceLine: string | null, r: RegrasDeRenovacao = SEM_REGRAS) => prazoDaRenovacao(serviceLine, SERVICOS, LINHAS, r);

const projeto = (extra: Partial<ProjetoNoEncerramento> = {}): ProjetoNoEncerramento => ({
  portfolio_stage: 'value_delivery',
  start_date: '2026-01-05',
  end_date: '2026-12-31',
  is_continuous: false,
  is_billable: true,
  is_internal_product: false,
  created_at: '2026-01-02T12:00:00Z',
  ...extra,
});
const SEM_NADA: EncerramentoDoProjeto = { decisao: null, entregaveis: [] };
const textos = (alertas: { text: string }[]) => alertas.map((a) => a.text);

describe('cenário 1: a conta nasce igual a hoje', () => {
  it('sem regra gravada: linha Projetos ligada com 45 dias, Governo e Fomento desligadas', () => {
    expect(regraPadraoDaLinha('projetos')).toEqual({ ligada: true, dias: 45 });
    expect(regraPadraoDaLinha('governo')).toEqual({ ligada: false, dias: null });
    expect(regraPadraoDaLinha('fomento')).toEqual({ ligada: false, dias: null });
    expect(prazo('dev')).toBe(45);
    expect(prazo('sebrae')).toBeNull();
    expect(prazo('lei-do-bem')).toBeNull();
  });

  it('projeto sem serviço, com a chave antiga ou com serviço sem linha segue os 45 dias', () => {
    expect(prazo(null)).toBe(45);
    expect(prazo('consultoria_estrategica')).toBe(45);
    expect(prazo('sem-linha')).toBe(45);
  });

  it('com o padrão, a janela abre no mesmo dia de antes (45 dias antes do fim)', () => {
    expect(naJanelaDaRenovacao(projeto(), '2026-11-15', prazo('dev'))).toBe(false);
    expect(naJanelaDaRenovacao(projeto(), '2026-11-16', prazo('dev'))).toBe(true);
  });
});

describe('cenário 2: prazo da linha', () => {
  const linha60 = regras({ linhas: { projetos: { ligada: true, dias: 60 } } });

  it('com a linha Projetos em 60 dias, a janela abre 60 dias antes do fim', () => {
    expect(prazo('dev', linha60)).toBe(60);
    expect(naJanelaDaRenovacao(projeto(), '2026-10-31', 60)).toBe(false);
    expect(naJanelaDaRenovacao(projeto(), '2026-11-01', 60)).toBe(true);
  });

  it('o card ganha "Decidir a renovação" aos 60 dias', () => {
    const linhaDoProjeto = { portfolio: 'projetos' as const, prazoDaRenovacao: prazo('dev', linha60) };
    expect(textos(pendenciasDeEncerramento(projeto(), linhaDoProjeto, SEM_NADA, '2026-11-01'))).toEqual([
      'Decidir a renovação: o projeto termina em 31/12/2026',
    ]);
    expect(pendenciasDeEncerramento(projeto(), linhaDoProjeto, SEM_NADA, '2026-10-31')).toEqual([]);
  });
});

describe('cenário 3: o serviço por cima da linha', () => {
  const r = regras({ linhas: { projetos: { ligada: true, dias: 45 } }, servicos: { dev: { ligada: true, dias: 90 } } });

  it('Dev. de Software com 90 dias; outro serviço da linha com 45', () => {
    expect(prazo('dev', r)).toBe(90);
    expect(prazo('consultoria', r)).toBe(45);
    expect(mostraBlocoDeRenovacao(projeto(), prazo('dev', r), '2026-10-02')).toBe(true);
    expect(mostraBlocoDeRenovacao(projeto(), prazo('consultoria', r), '2026-10-02')).toBe(false);
  });

  it('serviço com prazo próprio vale mesmo com a linha desligada', () => {
    const linhaDesligada = regras({ linhas: { projetos: { ligada: false, dias: 45 } }, servicos: { dev: { ligada: true, dias: 30 } } });
    expect(prazo('dev', linhaDesligada)).toBe(30);
    expect(prazo('consultoria', linhaDesligada)).toBeNull();
  });
});

describe('cenário 4: serviço desligado', () => {
  const r = regras({ servicos: { consultoria: { ligada: false, dias: null } } });

  it('sem prazo: sem pendência e sem bloco de renovação, mesmo com a linha ligada', () => {
    expect(prazo('consultoria', r)).toBeNull();
    expect(entraNaRenovacao(projeto(), prazo('consultoria', r))).toBe(false);
    expect(mostraBlocoDeRenovacao(projeto(), null, '2026-12-20')).toBe(false);
  });

  it('os entregáveis da linha Projetos continuam (US-0043)', () => {
    const alertas = textos(pendenciasDeEncerramento(projeto(), { portfolio: 'projetos', prazoDaRenovacao: null }, SEM_NADA, '2026-12-20'));
    expect(alertas).toEqual(['Entregáveis de encerramento até 07/01/2027']);
  });
});

describe('cenário 5: ligar Governo ou Fomento', () => {
  const r = regras({ linhas: { fomento: { ligada: true, dias: 30 } } });

  it('Fomento com 30 dias ganha a pendência e o bloco aos 30 dias', () => {
    expect(prazo('lei-do-bem', r)).toBe(30);
    expect(entraNaRenovacao(projeto(), 30)).toBe(true);
    expect(mostraBlocoDeRenovacao(projeto(), 30, '2026-12-01')).toBe(true);
    expect(mostraBlocoDeRenovacao(projeto(), 30, '2026-11-30')).toBe(false);
  });

  it('e não ganha os entregáveis, que seguem só na linha Projetos', () => {
    expect(entraNoEncerramentoComRenovacao(projeto(), 'fomento')).toBe(false);
    const alertas = textos(pendenciasDeEncerramento(projeto(), { portfolio: 'fomento', prazoDaRenovacao: 30 }, SEM_NADA, '2026-12-20'));
    expect(alertas).toEqual(['Decidir a renovação: o projeto termina em 31/12/2026']);
  });

  it('contínuo, interno e produto interno seguem fora, mesmo com prazo', () => {
    expect(entraNaRenovacao(projeto({ is_continuous: true }), 30)).toBe(false);
    expect(entraNaRenovacao(projeto({ is_billable: false }), 30)).toBe(false);
    expect(entraNaRenovacao(projeto({ is_internal_product: true }), 30)).toBe(false);
    expect(entraNaRenovacao(projeto({ end_date: null }), 30)).toBe(false);
  });
});

describe('regras gravadas no banco', () => {
  it('as linhas de regras_de_renovacao viram regras por linha e por serviço', () => {
    expect(
      regrasDasLinhas([
        { service_line_id: 'projetos', service_id: null, ligada: true, dias: 60 },
        { service_line_id: null, service_id: 'dev', ligada: false, dias: null },
      ]),
    ).toEqual({ linhas: { projetos: { ligada: true, dias: 60 } }, servicos: { dev: { ligada: false, dias: null } } });
  });
});

describe('a regra na tela de Alertas', () => {
  const lines = [
    linha('fomento', 'fomento', { name: 'Fomento', sortOrder: 2 }),
    linha('projetos', 'projetos', { name: 'Projetos', sortOrder: 1 }),
    linha('antiga', 'projetos', { name: 'Serviços Gerais', isActive: false }),
  ];
  const services = [
    servico('dev', 'projetos', { name: 'Dev. de Software' }),
    servico('consultoria', 'projetos', { name: 'Consultoria' }),
    servico('velho', 'projetos', { name: 'Velho', desativado: true }),
    servico('lei-do-bem', 'fomento', { name: 'Lei do Bem' }),
  ];
  const r = regras({ linhas: { fomento: { ligada: true, dias: 30 } }, servicos: { dev: { ligada: true, dias: 90 }, consultoria: { ligada: false, dias: null } } });
  const tela = () => formularioDaRenovacao(lines, services, r);

  it('linhas ativas na ordem do catálogo, com os serviços não desativados e o modo de cada um', () => {
    expect(tela()).toEqual([
      {
        linhaId: 'projetos',
        nome: 'Projetos',
        ligada: true,
        dias: 45,
        servicos: [
          { servicoId: 'consultoria', nome: 'Consultoria', modo: ModoDoServico.DESLIGADO, dias: 45 },
          { servicoId: 'dev', nome: 'Dev. de Software', modo: ModoDoServico.PROPRIO, dias: 90 },
        ],
      },
      {
        linhaId: 'fomento',
        nome: 'Fomento',
        ligada: true,
        dias: 30,
        servicos: [{ servicoId: 'lei-do-bem', nome: 'Lei do Bem', modo: ModoDoServico.LINHA, dias: 30 }],
      },
    ]);
  });

  it('linha sem regra e desligada (Governo) mostra 45 dias para quando ligar', () => {
    const [governo] = formularioDaRenovacao([linha('governo', 'governo', { name: 'Governo' })], [], SEM_REGRAS);
    expect(governo).toMatchObject({ ligada: false, dias: 45 });
  });

  it('nada mudou, nada a gravar', () => {
    expect(mudancasDaRenovacao(tela(), tela())).toEqual({ gravar: [], voltarALinha: [] });
  });

  it('cenário 2: mudar o prazo da linha grava só a linha', () => {
    const atual = tela();
    atual[0].dias = 60;
    expect(mudancasDaRenovacao(atual, tela())).toEqual({
      gravar: [{ service_line_id: 'projetos', service_id: null, ligada: true, dias: 60 }],
      voltarALinha: [],
    });
  });

  it('cenário 5: ligar uma linha desligada grava a linha ligada', () => {
    const salvo = formularioDaRenovacao([linha('governo', 'governo')], [], SEM_REGRAS);
    const atual: LinhaNaRenovacao[] = [{ ...salvo[0], ligada: true, dias: 20 }];
    expect(mudancasDaRenovacao(atual, salvo).gravar).toEqual([{ service_line_id: 'governo', service_id: null, ligada: true, dias: 20 }]);
  });

  it('cenários 3 e 4: prazo próprio, desligado e de volta à linha', () => {
    const atual = tela();
    atual[0].servicos[0] = { ...atual[0].servicos[0], modo: ModoDoServico.LINHA };
    atual[0].servicos[1] = { ...atual[0].servicos[1], dias: 120 };
    atual[1].servicos[0] = { ...atual[1].servicos[0], modo: ModoDoServico.DESLIGADO };
    expect(mudancasDaRenovacao(atual, tela())).toEqual({
      gravar: [
        { service_line_id: null, service_id: 'dev', ligada: true, dias: 120 },
        { service_line_id: null, service_id: 'lei-do-bem', ligada: false, dias: null },
      ],
      voltarALinha: ['consultoria'],
    });
  });

  it('linha desligada com o prazo apagado grava sem prazo', () => {
    const atual = tela();
    atual[1] = { ...atual[1], ligada: false, dias: 0 };
    expect(mudancasDaRenovacao(atual, tela()).gravar).toEqual([{ service_line_id: 'fomento', service_id: null, ligada: false, dias: null }]);
  });

  it('prazo fora de 1 a 365 numa regra ligada é inválido; desligada não conta', () => {
    const atual = tela();
    expect(temPrazoInvalido(atual)).toBe(false);
    expect(temPrazoInvalido([{ ...atual[0], dias: 0 }])).toBe(true);
    expect(temPrazoInvalido([{ ...atual[0], ligada: false, dias: 0 }])).toBe(false);
    expect(temPrazoInvalido([{ ...atual[0], servicos: [{ ...atual[0].servicos[1], dias: 400 }] }])).toBe(true);
  });

  it('dias digitados: inteiros, de 0 a 365 enquanto digita', () => {
    expect(diasDigitados('60')).toBe(60);
    expect(diasDigitados('7.9')).toBe(7);
    expect(diasDigitados('')).toBe(0);
    expect(diasDigitados('-3')).toBe(0);
    expect(diasDigitados('999')).toBe(365);
  });
});
