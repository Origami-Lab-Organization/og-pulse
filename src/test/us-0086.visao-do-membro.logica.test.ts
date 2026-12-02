import { describe, expect, it } from 'vitest';
import {
  abaInicialDoMembro,
  abasDoMembro,
  estadoDaTelaDoMembro,
  minhasHorasPorProjeto,
  papelNaEquipe,
  proximosMarcos,
  trilhaDoProjeto,
  MINHAS_HORAS_VAZIAS,
} from '@/lib/visaoDoMembro';
import { AbaDoMembro, EstadoDaTelaDoMembro, type DadosDoMembro, type PessoaDaEquipe } from '@/types/visaoDoMembro';

/** US-0086 — as regras da tela do membro, sem React e sem banco. */

const pessoa = (extra: Partial<PessoaDaEquipe>): PessoaDaEquipe => ({
  employeeId: 'e1', nome: 'Ana Souza', cargo: 'Consultora', fotoUrl: null, papel: null, gerente: false, ...extra,
});

const dados = (equipe: PessoaDaEquipe[]): DadosDoMembro => ({
  equipe, marcos: [], objetivos: [], stakeholders: [], roadmap: [], minhasHoras: MINHAS_HORAS_VAZIAS,
});

describe('trilha no topo do projeto (cenário 1)', () => {
  it('sem portfolio:ler, leva a Meus Projetos', () => {
    expect(trilhaDoProjeto({ produtoInterno: false, podeVerPortfolio: false, podeVerProdutos: false }))
      .toEqual({ label: 'Meus Projetos', href: '/my-projects' });
  });

  it('com portfolio:ler, leva ao Portfólio', () => {
    expect(trilhaDoProjeto({ produtoInterno: false, podeVerPortfolio: true, podeVerProdutos: false }).label).toBe('Portfólio');
  });

  it('produto interno leva a Produtos só para quem abre Produtos', () => {
    expect(trilhaDoProjeto({ produtoInterno: true, podeVerPortfolio: true, podeVerProdutos: true }).label).toBe('Produtos');
    expect(trilhaDoProjeto({ produtoInterno: true, podeVerPortfolio: false, podeVerProdutos: false }).label).toBe('Meus Projetos');
  });
});

describe('abas do membro (cenário 1)', () => {
  it('as 7 de leitura, mais E-mails e Reuniões pela capacidade, sem Custos nem Financeiro', () => {
    expect(abasDoMembro({ podeVerEmails: true, podeVerReunioes: true })).toEqual([
      AbaDoMembro.VISAO_GERAL, AbaDoMembro.OBJETIVOS, AbaDoMembro.ROADMAP, AbaDoMembro.EQUIPE,
      AbaDoMembro.STAKEHOLDERS, AbaDoMembro.ATIVIDADES, AbaDoMembro.ARQUIVOS, AbaDoMembro.EMAILS, AbaDoMembro.REUNIOES,
    ]);
    expect(abasDoMembro({ podeVerEmails: false, podeVerReunioes: false })).not.toContain(AbaDoMembro.EMAILS);
  });

  it('?tab= abre a aba pedida se ela existe; senão, a Visão Geral', () => {
    const abas = abasDoMembro({ podeVerEmails: false, podeVerReunioes: true });
    expect(abaInicialDoMembro('reunioes', abas)).toBe(AbaDoMembro.REUNIOES);
    expect(abaInicialDoMembro('emails', abas)).toBe(AbaDoMembro.VISAO_GERAL);
    expect(abaInicialDoMembro('financial', abas)).toBe(AbaDoMembro.VISAO_GERAL);
    expect(abaInicialDoMembro(null, abas)).toBe(AbaDoMembro.VISAO_GERAL);
  });
});

describe('próximos marcos (cenário 2)', () => {
  it('em aberto, de hoje em diante, do mais próximo, no máximo 3', () => {
    const marcos = [
      { titulo: 'Relatório', data: '2027-02-20', status: 'pending', concluidoEm: null },
      { titulo: 'Passado', data: '2026-11-01', status: 'pending', concluidoEm: null },
      { titulo: 'Feito', data: '2026-12-10', status: 'completed', concluidoEm: '2026-12-01' },
      { titulo: 'Diagnóstico', data: '2026-12-12', status: 'in_progress', concluidoEm: null },
      { titulo: 'Quarto', data: '2027-05-01', status: 'pending', concluidoEm: null },
      { titulo: 'Terceiro', data: '2027-03-01', status: 'pending', concluidoEm: null },
    ];
    expect(proximosMarcos(marcos, new Date('2026-12-02T12:00:00Z')).map((m) => m.titulo))
      .toEqual(['Diagnóstico', 'Relatório', 'Terceiro']);
  });
});

describe('equipe com o papel (cenários 2 e 3)', () => {
  it('GP para o gerente; senão o papel no projeto, e o cargo quando não há papel', () => {
    expect(papelNaEquipe(pessoa({ gerente: true, papel: 'Consultor' }))).toBe('GP');
    expect(papelNaEquipe(pessoa({ papel: 'Analista' }))).toBe('Analista');
    expect(papelNaEquipe(pessoa({ papel: '  ' }))).toBe('Consultora');
  });
});

describe('minhas horas (cenário 3)', () => {
  it('converte as linhas da RPC por projeto; projeto sem linha fica de fora', () => {
    const mapa = minhasHorasPorProjeto([
      { project_id: 'p1', planejado_total: '120', lancado_total: '80.5', planejado_no_mes: 40, lancado_no_mes: '26' },
    ]);
    expect(mapa.get('p1')).toEqual({ planejadoTotal: 120, lancadoTotal: 80.5, planejadoNoMes: 40, lancadoNoMes: 26 });
    expect(mapa.has('p2')).toBe(false);
  });
});

describe('estado da tela do membro', () => {
  const base = { carregando: false, falhou: false, temProjeto: true, employeeId: 'e1' };

  it('pronta só para quem está na equipe', () => {
    expect(estadoDaTelaDoMembro({ ...base, dados: dados([pessoa({})]) })).toBe(EstadoDaTelaDoMembro.PRONTA);
    expect(estadoDaTelaDoMembro({ ...base, dados: dados([pessoa({ employeeId: 'outro' })]) })).toBe(EstadoDaTelaDoMembro.SEM_ACESSO);
    expect(estadoDaTelaDoMembro({ ...base, temProjeto: false, dados: dados([pessoa({})]) })).toBe(EstadoDaTelaDoMembro.SEM_ACESSO);
  });

  it('falha não é ausência de acesso', () => {
    expect(estadoDaTelaDoMembro({ ...base, falhou: true, dados: undefined })).toBe(EstadoDaTelaDoMembro.FALHOU);
    expect(estadoDaTelaDoMembro({ ...base, carregando: true, dados: undefined })).toBe(EstadoDaTelaDoMembro.CARREGANDO);
  });
});
