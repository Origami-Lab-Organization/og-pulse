import type { ReactNode } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hasAnyCapability, type CapabilityRequirement } from '@/lib/access/capabilities';
import { avaliarConfiguracao } from '@/lib/configuracoes/minimoParaFuncionar';
import {
  diasDesde,
  haQuantosDias,
  linhasDeIntegracao,
  linhasDePendencia,
  quandoFoi,
  resumoDasAreasSensiveis,
} from '@/lib/configuracoes/painelDaConta';
import { ContaAzulConnectionStatus } from '@/types/contaAzul';
import { FusoHorario } from '@/types/empresa';
import { RegimeTributario } from '@/types/regimeTributario';
import {
  AvisoAutomatico,
  PlanoDaConta,
  SituacaoDaIntegracao,
  TipoDePendencia,
  type ContaDoSuperAdmin,
  type PainelDaConta,
} from '@/types/painelDaConta';
import type { ContagensDeConfiguracao, EstadoDaConfiguracao } from '@/types/configuracao';

/**
 * US-0068: com a conta pronta, a Visão geral vira o painel da conta (kanban em "Ver itens"); a
 * primeira linha (plano, quem administra, empresa) só para o super-admin. O banco devolve dado
 * cru; a lib monta as frases e o botão que leva à tela que resolve.
 */

const HOJE = '2026-12-02';

const dados = vi.hoisted(() => ({
  capacidades: ['configuracao:editar', 'catalogo:editar', 'integracoes:gerir', 'pessoa:editar', 'pessoa:ler-ficha-completa'] as string[],
  souSuperAdmin: false,
  estado: undefined as EstadoDaConfiguracao | undefined,
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    employee: { id: 'e-1', tenant_id: 't-1' },
    user: { id: 'u-1' },
    can: (r: CapabilityRequirement) => hasAnyCapability(dados.capacidades, r),
  }),
}));
vi.mock('@/hooks/useSuperAdmin', () => ({ useSuperAdmin: () => ({ souSuperAdmin: dados.souSuperAdmin }) }));
vi.mock('@/hooks/useConfiguracaoMinima', () => ({
  CONFIGURACAO_MINIMA_KEY: 'configuracao-minima',
  useConfiguracaoMinima: () => ({ estado: dados.estado, isLoading: false, isError: false }),
}));
vi.mock('@/hooks/useEmpresa', () => ({
  useEmpresa: () => ({
    isLoading: false,
    data: { razao_social: 'Origami Lab Consultoria Ltda', cnpj: '12345678000190', fuso_horario: 'America/Sao_Paulo' as FusoHorario },
  }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/components/configuracoes/TransferirSuperAdminDialog', () => ({ TransferirSuperAdminDialog: () => null }));
vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: ({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {actions}
      {children}
    </div>
  ),
}));
vi.mock('@/services/employeeService', () => ({
  employeeService: { block: vi.fn(async () => undefined), resendInvite: vi.fn(async () => undefined) },
}));
vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import ConfiguracoesVisaoGeral from '@/pages/ConfiguracoesVisaoGeral';
import { painelDaContaService } from '@/services/painelDaContaService';
import { usePainelDaConta } from '@/hooks/usePainelDaConta';
import { employeeService } from '@/services/employeeService';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

const PRONTA: ContagensDeConfiguracao = {
  perfis: 4, excecoes: 0, servicosCompletos: 3, servicosCadastrados: 3, precosComValor: 2, precosCadastrados: 2, financeiroVigente: 1,
  regimeTributario: RegimeTributario.SIMPLES, impostosInformados: true, centrosAtivos: 3, feriadosDoAno: 12, atividadesAtivas: 5,
  contaAzulConectada: true, empresaFaltando: 0, empresaObrigatorios: 9, cadastroCompleto: true, cadastroComecado: true,
};
const estadoCom = (c: Partial<ContagensDeConfiguracao>) =>
  avaliarConfiguracao({ ...PRONTA, ...c }, (r) => hasAnyCapability(dados.capacidades, r), 2026);

const PAINEL: PainelDaConta = {
  hoje: HOJE,
  pendencias: [
    { tipo: TipoDePendencia.DAS, apuracao: '2026-11-01', vencimento: '2026-12-20' },
    { tipo: TipoDePendencia.FERIADOS, ano: 2027, nacionais: 13, locais: 1 },
  ],
  adocao: { ativos: 11, entraram: 8 },
  perfis: { perfis: [{ perfil: 'Admin', pessoas: 2, sensiveis: ['folha', 'financeiro'] }], excecoes: { ativas: 1, sensiveis: 0 } },
  acesso: {
    desligados: [{ employee_id: 'e-des', nome: 'Paulo Lima', desde: '2026-10-14' }],
    sem_acesso: [{ employee_id: 'e-sem', nome: 'Rita Souza', ultimo_acesso: '2026-10-01T12:00:00Z' }],
    convites: [{ employee_id: 'e-conv', nome: 'Caio Melo', convidado_em: '2026-11-27' }],
  },
  integracoes: {
    conta_azul: { status: 'ativa', sincronizou_em: '2026-12-02T05:00:00', erro: null },
    onedrive: null,
    teams: { reunioes: 3, verificou_em: '2026-12-01T10:00:00', erro: 'Token expirado' },
  },
  avisos: [
    { aviso: AvisoAutomatico.NF, ultimo_envio: '2026-12-02T05:00:00', na_semana: 3, ligado: true, parado: false },
    { aviso: AvisoAutomatico.PAGAMENTO, ultimo_envio: '2026-05-26T05:00:00', na_semana: 0, ligado: true, parado: true },
    { aviso: AvisoAutomatico.TIMESHEET, ultimo_envio: null, na_semana: 0, ligado: false, parado: false },
  ],
};
const CONTA: ContaDoSuperAdmin = {
  plano: PlanoDaConta.ATIVO,
  fim_do_teste: null,
  plano_desde: '2026-03-01',
  pessoas_ativas: 11,
  administradores: [
    { user_id: 'u-1', nome: 'Victor Couto', perfil: 'Admin', super_admin: true },
    { user_id: 'u-2', nome: 'Marina Costa', perfil: 'Admin', super_admin: false },
  ],
};

function novoCliente() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}
function abrirVisaoGeral() {
  return render(
    <QueryClientProvider client={novoCliente()}>
      <MemoryRouter>
        <ConfiguracoesVisaoGeral />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const cartao = (titulo: string) =>
  within(screen.getByRole('heading', { name: titulo }).closest('div[class*="rounded"]') as HTMLElement);
async function cartaoQueCarrega(titulo: string) {
  await screen.findByRole('heading', { name: titulo });
  return cartao(titulo);
}

beforeEach(() => {
  dados.capacidades = ['configuracao:editar', 'catalogo:editar', 'integracoes:gerir', 'pessoa:editar', 'pessoa:ler-ficha-completa'];
  dados.souSuperAdmin = false;
  dados.estado = estadoCom({});
  supabaseFalso.limpar();
  supabaseFalso.responder('rpc:painel_da_conta', { data: PAINEL });
  supabaseFalso.responder('rpc:painel_da_conta_do_super_admin', { data: CONTA });
  supabaseFalso.responder('alteracoes_de_configuracao', {
    data: [{ id: 'a1', area: 'Perfis', resumo: 'Gerente deixou de poder: Ver margem', autor_nome: 'Victor Couto', permissao: true, created_at: '2026-12-01T15:30:00' }],
  });
  vi.mocked(employeeService.block).mockClear();
  vi.mocked(employeeService.resendInvite).mockClear();
});

describe('painel: datas e frases', () => {
  it('dias desde, contando o dia da conta', () => {
    expect(diasDesde('2026-12-02', HOJE)).toBe(0);
    expect(diasDesde('2026-11-30', HOJE)).toBe(2);
    expect(diasDesde('2026-12-01T23:59:00', HOJE)).toBe(1);
  });

  it('"hoje", "ontem" ou a data, com a hora', () => {
    expect(quandoFoi('2026-12-02T05:00:00', HOJE)).toBe('hoje 05:00');
    expect(quandoFoi('2026-12-01T17:05:00', HOJE)).toBe('ontem 17:05');
    expect(quandoFoi('2026-11-28T09:30:00', HOJE)).toBe('28/11 09:30');
  });

  it('há quantos dias, no singular e no plural', () => {
    expect(haQuantosDias(HOJE, HOJE)).toBe('hoje');
    expect(haQuantosDias('2026-12-01', HOJE)).toBe('há 1 dia');
    expect(haQuantosDias('2026-11-27', HOJE)).toBe('há 5 dias');
  });

  it('áreas sensíveis na ordem do peso, resumidas depois de duas', () => {
    expect(resumoDasAreasSensiveis([])).toBeNull();
    expect(resumoDasAreasSensiveis(['financeiro', 'folha'])).toBe('Folha e financeiro');
    expect(resumoDasAreasSensiveis(['ponto', 'folha', 'pessoas', 'financeiro'])).toBe('Folha, financeiro e mais 2');
    expect(resumoDasAreasSensiveis(['desconhecida'])).toBeNull();
  });
});

describe('painel: pendências do mês (cenário 4)', () => {
  it('DAS do mês anterior, com o vencimento e o botão para lançar', () => {
    const [das] = linhasDePendencia([{ tipo: TipoDePendencia.DAS, apuracao: '2026-11-01', vencimento: '2026-12-20' }], HOJE);
    expect(das).toEqual({
      chave: TipoDePendencia.DAS,
      titulo: 'DAS de novembro não lançado',
      detalhe: 'vence em 20/12',
      acao: 'Lançar DAS',
      url: '/financeiro/impostos',
      capacidade: 'financeiro:editar',
    });
  });

  it('DAS lançado sai da lista: o painel só mostra o que o banco devolve', () => {
    expect(linhasDePendencia([{ tipo: TipoDePendencia.FERIADOS, ano: 2027, nacionais: 13, locais: 1 }], HOJE).map((l) => l.chave)).toEqual([
      TipoDePendencia.FERIADOS,
    ]);
  });

  it('alíquota parada, feriados do ano seguinte e ponto sem fechamento', () => {
    const linhas = linhasDePendencia(
      [
        { tipo: TipoDePendencia.ALIQUOTA, atualizada_em: '2026-09-30' },
        { tipo: TipoDePendencia.FERIADOS, ano: 2027, nacionais: 1, locais: 0 },
        { tipo: TipoDePendencia.PONTO, mes: '2026-11-01' },
      ],
      HOJE,
    );
    expect(linhas.map((l) => [l.titulo, l.detalhe, l.url])).toEqual([
      ['Alíquota de impostos sem atualização', 'desde 30/09/2026', '/configuracoes/impostos'],
      ['Feriados de 2027 para revisar', '1 nacional, 0 da cidade', '/configuracoes/feriados'],
      ['Ponto de novembro sem fechamento', null, '/jornada/relatorios'],
    ]);
  });

  it('papéis sem valor por hora, com os nomes e "e mais"', () => {
    const papeis = [
      { papel: 'Consultor', senioridade: 'junior' },
      { papel: 'Gerente', senioridade: 'senior' },
    ];
    const [precos] = linhasDePendencia([{ tipo: TipoDePendencia.PRECOS, quantidade: 5, papeis }], HOJE);
    expect(precos.titulo).toBe('5 papéis sem valor por hora');
    expect(precos.detalhe).toBe('Consultor júnior, Gerente sênior e mais 3');
    const [um] = linhasDePendencia([{ tipo: TipoDePendencia.PRECOS, quantidade: 1, papeis: [papeis[0]] }], HOJE);
    expect([um.titulo, um.detalhe]).toEqual(['1 papel sem valor por hora', 'Consultor júnior']);
  });

  it('exceções que vencem: quando e quem', () => {
    const [uma] = linhasDePendencia(
      [{ tipo: TipoDePendencia.EXCECOES, quantidade: 1, vence_em: '2026-12-05', pessoa: 'Rita Souza', capacidade: 'Ver margem' }],
      HOJE,
    );
    expect([uma.titulo, uma.detalhe, uma.acao]).toEqual(['1 exceção de acesso vence em 3 dias', 'Rita Souza, Ver margem', 'Ver exceção']);
    const [duas] = linhasDePendencia([{ tipo: TipoDePendencia.EXCECOES, quantidade: 2, vence_em: HOJE, pessoa: null }], HOJE);
    expect([duas.titulo, duas.detalhe, duas.acao]).toEqual(['2 exceções de acesso vencem hoje', null, 'Ver exceções']);
  });

  it('tipo que a tela não conhece não vira linha', () => {
    expect(linhasDePendencia([{ tipo: 'outra' as TipoDePendencia }], HOJE)).toEqual([]);
  });
});

describe('painel: integrações (cenário 6)', () => {
  it('Teams com erro mostra a data e o motivo legível', () => {
    const [, , teams] = linhasDeIntegracao({ conta_azul: null, onedrive: null, teams: { reunioes: 2, verificou_em: '2026-12-01T10:00:00', erro: 'Token expirado' } }, HOJE);
    expect(teams).toEqual({ nome: 'Transcrição do Teams', detalhe: 'falhou em 01/12, Token expirado', situacao: SituacaoDaIntegracao.COM_ERRO });
  });

  it('Conta Azul: desligado, reconectar, com erro e sincronizado', () => {
    const azul = (c: Parameters<typeof linhasDeIntegracao>[0]['conta_azul']) =>
      linhasDeIntegracao({ conta_azul: c, onedrive: null, teams: null }, HOJE)[0];
    expect(azul(null).situacao).toBe(SituacaoDaIntegracao.DESLIGADA);
    expect(azul({ status: ContaAzulConnectionStatus.Reconnect, sincronizou_em: null, erro: null }).situacao).toBe(SituacaoDaIntegracao.RECONECTAR);
    expect(azul({ status: 'ativa', sincronizou_em: null, erro: 'Falha na API' })).toMatchObject({ situacao: SituacaoDaIntegracao.COM_ERRO, detalhe: 'Falha na API' });
    expect(azul({ status: 'ativa', sincronizou_em: '2026-12-02T05:00:00', erro: null })).toMatchObject({
      situacao: SituacaoDaIntegracao.CONECTADA,
      detalhe: 'sincronizou hoje 05:00',
    });
  });

  it('OneDrive mostra só a última pasta do caminho', () => {
    const [, onedrive] = linhasDeIntegracao(
      { conta_azul: null, onedrive: { pasta: '/Comercial/Propostas/2026/', ligada_em: '2026-01-01' }, teams: null },
      HOJE,
    );
    expect(onedrive).toEqual({ nome: 'OneDrive', detalhe: 'pasta 2026', situacao: SituacaoDaIntegracao.CONECTADA });
  });
});

describe('painelDaContaService', () => {
  it('lê o painel e a conta do super-admin pelas RPCs do tenant', async () => {
    await expect(painelDaContaService.buscarPainel('t-1')).resolves.toEqual(PAINEL);
    await expect(painelDaContaService.buscarContaDoSuperAdmin('t-1')).resolves.toEqual(CONTA);
    expect(supabaseFalso.rpcs).toEqual([
      { nome: 'painel_da_conta', args: { _tenant_id: 't-1' } },
      { nome: 'painel_da_conta_do_super_admin', args: { _tenant_id: 't-1' } },
    ]);
  });

  it('o banco recusa quem não é o super-admin, e o erro sobe', async () => {
    supabaseFalso.responder('rpc:painel_da_conta_do_super_admin', { error: { message: 'Só o super-admin vê o plano', code: '42501' } });
    await expect(painelDaContaService.buscarContaDoSuperAdmin('t-1')).rejects.toMatchObject({ code: '42501' });
  });

  it('últimas alterações: as mais recentes da conta, com quem, o quê e quando', async () => {
    const alteracoes = await painelDaContaService.ultimasAlteracoes('t-1', 6);
    expect(alteracoes).toEqual([
      { id: 'a1', area: 'Perfis', resumo: 'Gerente deixou de poder: Ver margem', autorNome: 'Victor Couto', permissao: true, quando: '2026-12-01T15:30:00' },
    ]);
    const [consulta] = supabaseFalso.daTabela('alteracoes_de_configuracao');
    expect(chamadasDe(consulta, 'eq')).toEqual([['tenant_id', 't-1']]);
    expect(chamadasDe(consulta, 'order')).toEqual([['created_at', { ascending: false }]]);
    expect(chamadasDe(consulta, 'limit')).toEqual([[6]]);
  });

  it('sem alteração, lista vazia; erro sobe', async () => {
    supabaseFalso.responder('alteracoes_de_configuracao', { data: null });
    await expect(painelDaContaService.ultimasAlteracoes('t-1', 6)).resolves.toEqual([]);
    supabaseFalso.responder('alteracoes_de_configuracao', { error: { message: 'permission denied' } });
    await expect(painelDaContaService.ultimasAlteracoes('t-1', 6)).rejects.toMatchObject({ message: 'permission denied' });
  });
});

describe('Visão geral: painel ou kanban (cenários 1 e 2)', () => {
  it('cenário 1: conta pronta mostra o painel; "Ver itens" mostra o kanban e "Ver painel" volta', async () => {
    abrirVisaoGeral();
    expect(await screen.findByText('Pendências do mês')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'A configurar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver itens · 12 de 12' }));
    expect(screen.getByRole('region', { name: 'Pronto' })).toBeInTheDocument();
    expect(screen.queryByText('Pendências do mês')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver painel' }));
    expect(await screen.findByText('Pendências do mês')).toBeInTheDocument();
  });

  it('cenário 2: com um obrigatório faltando, só o kanban, sem alternar e sem buscar o painel', () => {
    dados.estado = estadoCom({ precosComValor: 0 });
    abrirVisaoGeral();
    expect(screen.getByRole('region', { name: 'A configurar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ver itens|Ver painel/ })).toBeNull();
    expect(supabaseFalso.rpcs).toHaveLength(0);
  });

  it('o painel só é buscado com a conta pronta e por quem configura', async () => {
    const comQuery = ({ children }: { children: ReactNode }) => <QueryClientProvider client={novoCliente()}>{children}</QueryClientProvider>;
    renderHook(() => usePainelDaConta(false), { wrapper: comQuery });
    dados.capacidades = ['timesheet-proprio:apontar'];
    renderHook(() => usePainelDaConta(true), { wrapper: comQuery });
    expect(supabaseFalso.rpcs).toHaveLength(0);
    dados.capacidades = ['configuracao:editar'];
    const { result } = renderHook(() => usePainelDaConta(true), { wrapper: comQuery });
    await waitFor(() => expect(result.current.data).toEqual(PAINEL));
  });

  it('erro ao carregar o painel aparece no lugar dele', async () => {
    supabaseFalso.responder('rpc:painel_da_conta', { error: { message: 'falhou' } });
    abrirVisaoGeral();
    expect(await screen.findByText('Não foi possível carregar o painel.')).toBeInTheDocument();
  });
});

describe('primeira linha só para o super-admin (cenário 3)', () => {
  it('admin que não é o super-admin não vê plano, quem administra nem empresa, e a RPC nem sai', async () => {
    abrirVisaoGeral();
    await screen.findByText('Pendências do mês');
    expect(screen.queryByText('Plano da conta')).toBeNull();
    expect(screen.queryByText('Quem administra')).toBeNull();
    expect(screen.queryByText('Razão social')).toBeNull();
    expect(supabaseFalso.rpcs.map((r) => r.nome)).toEqual(['painel_da_conta']);
  });

  it('o super-admin vê o plano, quem administra (ele como Super-admin) e a empresa', async () => {
    dados.souSuperAdmin = true;
    abrirVisaoGeral();
    expect(await screen.findByText('11')).toBeInTheDocument();
    expect(cartao('Plano da conta').getByText('Ativo')).toBeInTheDocument();
    expect(cartao('Plano da conta').getByText('01/03/2026')).toBeInTheDocument();
    const quem = cartao('Quem administra');
    expect(quem.getByText('Victor Couto').closest('div')?.parentElement).toHaveTextContent('Super-admin');
    expect(quem.getByRole('button', { name: 'Transferir super-admin' })).toBeInTheDocument();
    expect(cartao('Empresa').getByText('Origami Lab Consultoria Ltda')).toBeInTheDocument();
    expect(screen.getByText('12.345.678/0001-90')).toBeInTheDocument();
  });

  it('plano em teste mostra o fim do teste', async () => {
    dados.souSuperAdmin = true;
    supabaseFalso.responder('rpc:painel_da_conta_do_super_admin', { data: { ...CONTA, plano: PlanoDaConta.TESTE, fim_do_teste: '2026-12-31' } });
    abrirVisaoGeral();
    expect(await screen.findByText('Em teste')).toBeInTheDocument();
    expect(screen.getByText('Fim do teste')).toBeInTheDocument();
    expect(screen.getByText('31/12/2026')).toBeInTheDocument();
  });
});

describe('cartões do painel (cenários 5, 7 e 8)', () => {
  it('cenário 5: desligado com login ativo leva à ficha para bloquear; convite e sem acesso com ação', async () => {
    abrirVisaoGeral();
    const acesso = await cartaoQueCarrega('Acesso');
    expect(acesso.getByText(/desligado em 14\/10/)).toBeInTheDocument();
    expect(acesso.getByRole('link', { name: 'Bloquear acesso' })).toHaveAttribute('href', '/employees/e-des');
    expect(acesso.getByText(/não aceitou o convite/)).toBeInTheDocument();
    expect(acesso.getByText(/não aceitou o convite/).closest('div')).toHaveTextContent('há 5 dias');
    await act(async () => fireEvent.click(acesso.getByRole('button', { name: 'Reenviar convite' })));
    expect(employeeService.resendInvite).toHaveBeenCalledWith('e-conv', expect.stringMatching(/\/login$/));
  });

  it('sem pessoa:editar, sem Desativar nem Reenviar', async () => {
    dados.capacidades = ['configuracao:editar', 'catalogo:editar', 'integracoes:gerir'];
    abrirVisaoGeral();
    await screen.findByText('Pendências do mês');
    expect(screen.queryByRole('button', { name: 'Desativar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reenviar convite' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Bloquear acesso' })).toBeNull();
  });

  it('Desativar pede confirmação e usa o bloqueio que já existe', async () => {
    abrirVisaoGeral();
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar' }));
    const confirmar = within(await screen.findByRole('alertdialog', { name: 'Desativar o acesso de Rita Souza?' }));
    await act(async () => fireEvent.click(confirmar.getByRole('button', { name: 'Desativar' })));
    expect(employeeService.block).toHaveBeenCalledWith('e-sem');
  });

  it('cenário 7: aviso parado fica destacado com há quanto tempo saiu; desligado aparece como tal', async () => {
    abrirVisaoGeral();
    const avisos = await cartaoQueCarrega('Avisos automáticos');
    expect(avisos.getByText('Pagamento previsto').closest('tr')).toHaveTextContent('há 190 dias');
    expect(avisos.getByText('NF a emitir').closest('tr')).toHaveTextContent('hoje 05:00');
    expect(avisos.getByText('Lembrete de timesheet').closest('tr')).toHaveTextContent('Desligado');
  });

  it('cenário 8: alteração de perfil com quem, o quê, quando e o selo Permissão', async () => {
    abrirVisaoGeral();
    const alteracoes = await cartaoQueCarrega('Últimas alterações');
    expect(await alteracoes.findByText(/Perfis · Gerente deixou de poder: Ver margem/)).toBeInTheDocument();
    expect(alteracoes.getByText('Permissão')).toBeInTheDocument();
    expect(alteracoes.getByText('Victor Couto · ontem 15:30')).toBeInTheDocument();
  });

  it('pendências com o botão para a tela que resolve, só para quem pode', async () => {
    abrirVisaoGeral();
    const pendencias = await cartaoQueCarrega('Pendências do mês');
    expect(pendencias.getByText('DAS de novembro não lançado')).toBeInTheDocument();
    expect(pendencias.queryByRole('link', { name: 'Lançar DAS' })).toBeNull();
    expect(pendencias.getByRole('link', { name: 'Ver feriados' })).toHaveAttribute('href', '/configuracoes/feriados');
  });

  it('integração com erro aparece como "Com erro" com o motivo', async () => {
    abrirVisaoGeral();
    const integracoes = await cartaoQueCarrega('Integrações');
    expect(integracoes.getByText('Com erro')).toBeInTheDocument();
    expect(integracoes.getByText(/falhou em 01\/12, Token expirado/)).toBeInTheDocument();
  });
});
