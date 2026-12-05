import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID } from '@/components/layout/AcoesDaPagina';
import { AVISOS, avisoMudou, definicaoDoAviso, emOrdem, lerAbaDosAlertas, parametrosDaAbaDosAlertas } from '@/lib/configuracoes/alertas';
import { AbaDosAlertas, AreaDoAlerta, AvisoDaConta, type AlertaDaConta, type MudancasDaRenovacao, type RegrasDeRenovacao } from '@/types/alertas';
import { FusoHorario } from '@/types/empresa';

/**
 * US-0073: cada aviso da conta ligável, com horário no fuso da empresa e quem recebe (responsável do
 * contexto + perfis). O padrão vem do banco e reproduz o de hoje; Salvar grava só o que mudou.
 */

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

/** O padrão que o banco devolve para uma conta que nunca mexeu em Alertas (cenário 4). */
const PADRAO: AlertaDaConta[] = [
  { aviso: AvisoDaConta.NF_A_EMITIR, ligado: true, horario: '05:00', responsavel: true, perfis: ['admin'] },
  { aviso: AvisoDaConta.PAGAMENTO_PREVISTO, ligado: true, horario: '05:00', responsavel: true, perfis: [] },
  { aviso: AvisoDaConta.RENOVACAO_DO_PROJETO, ligado: true, horario: '08:00', responsavel: true, perfis: [] },
  { aviso: AvisoDaConta.FECHAMENTO_DO_PONTO, ligado: true, horario: '06:00', responsavel: false, perfis: ['admin', 'dp'] },
  { aviso: AvisoDaConta.AJUSTE_DE_PONTO_PARADO, ligado: true, horario: '06:00', responsavel: false, perfis: ['admin'] },
  { aviso: AvisoDaConta.EMPRESA_PARA_RETOMAR, ligado: true, horario: '08:00', responsavel: true, perfis: [] },
  { aviso: AvisoDaConta.EMPRESA_ACOMPANHADA, ligado: true, horario: null, responsavel: true, perfis: [] },
];
const alerta = (aviso: AvisoDaConta) => PADRAO.find((a) => a.aviso === aviso)!;

// ---------- hooks falsos da tela ----------
const dados = vi.hoisted(() => ({
  timesheet: null as Record<string, unknown> | null,
  avisos: [] as AlertaDaConta[],
  fuso: 'America/Sao_Paulo',
  erroAoSalvar: null as Error | null,
  regras: { linhas: {}, servicos: {} } as RegrasDeRenovacao,
}));
/** Catálogo da conta (US-0098): Projetos e Fomento ativos, com serviços; a linha inativa não aparece. */
const catalogo = vi.hoisted(() => ({
  lines: [
    { id: 'l-proj', name: 'Projetos', portfolio: 'projetos', isActive: true, sortOrder: 1 },
    { id: 'l-fom', name: 'Fomento', portfolio: 'fomento', isActive: true, sortOrder: 2 },
    { id: 'l-velha', name: 'Serviços Gerais', portfolio: 'projetos', isActive: false, sortOrder: 3 },
  ],
  services: [
    { id: 's-sprint', name: 'Sprint 0', serviceLineId: 'l-proj' },
    { id: 's-prod', name: 'Produto Digital', serviceLineId: 'l-proj' },
    { id: 's-finep', name: 'FINEP', serviceLineId: 'l-fom' },
    { id: 's-velho', name: 'Consultoria antiga', serviceLineId: 'l-proj', desativado: true },
  ],
}));
const salvarRegras = vi.fn(async (_m: MudancasDaRenovacao) => undefined);
const salvarTimesheet = vi.fn(async () => undefined);
const salvarAvisos = vi.fn(async () => {
  if (dados.erroAoSalvar) throw dados.erroAoSalvar;
});
const toast = vi.fn();
vi.mock('@/hooks/useTimesheetReminderSettings', () => ({
  useTimesheetReminderSettings: () => ({ data: dados.timesheet, isLoading: false }),
  useUpdateTimesheetReminderSettings: () => ({ mutateAsync: salvarTimesheet, isPending: false }),
}));
vi.mock('@/hooks/useAlertasDaConta', () => ({
  useAlertasDaConta: () => ({ data: dados.avisos, isLoading: false, isError: false }),
  useSalvarAlertasDaConta: () => ({ mutateAsync: salvarAvisos, isPending: false }),
}));
vi.mock('@/hooks/useRegrasDeRenovacao', () => ({
  useRegrasDeRenovacao: () => ({ data: dados.regras, isLoading: false, isError: false }),
  useSalvarRegrasDeRenovacao: () => ({ mutateAsync: salvarRegras, isPending: false }),
}));
vi.mock('@/hooks/useCatalogoDosProjetos', () => ({
  useCatalogoDosProjetos: () => ({ lines: catalogo.lines, services: catalogo.services, carregando: false }),
}));
vi.mock('@/hooks/useEmpresa', () => ({ useEmpresa: () => ({ data: { fuso_horario: dados.fuso } }) }));
vi.mock('@/hooks/useAccessProfiles', () => ({
  useTenantRoles: () => ({
    data: [
      { id: 'admin', name: 'Admin' },
      { id: 'fin', name: 'Financeiro' },
      { id: 'dp', name: 'DP' },
    ],
  }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import ConfiguracoesAlertas from '@/pages/ConfiguracoesAlertas';
import { alertasService } from '@/services/alertasService';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

/** Abre a tela na aba pedida (`?aba=`); sem aba, Timesheet. */
function abrirAlertas(aba?: AbaDosAlertas) {
  return render(
    <MemoryRouter initialEntries={[aba ? `/configuracoes/alertas?aba=${aba}` : '/configuracoes/alertas']}>
      <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
      <ConfiguracoesAlertas />
    </MemoryRouter>,
  );
}
const barra = () => within(screen.getByTestId('barra'));
const linhaDe = (nome: string) => within(screen.getByText(nome).closest('tr') as HTMLElement);
const abaDe = (nome: string) => screen.getByRole('tab', { name: nome });
/** O Radix troca de aba no mousedown, não no click. */
const irParaAba = (nome: string) => fireEvent.mouseDown(abaDe(nome));
async function salvar() {
  await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar' })));
}

beforeEach(() => {
  dados.timesheet = null;
  dados.avisos = PADRAO.map((a) => ({ ...a, perfis: [...a.perfis] }));
  dados.fuso = FusoHorario.BRASILIA;
  dados.erroAoSalvar = null;
  dados.regras = { linhas: {}, servicos: {} };
  salvarRegras.mockClear();
  salvarTimesheet.mockClear();
  salvarAvisos.mockClear();
  toast.mockClear();
  supabaseFalso.limpar();
});

describe('alertas: definição dos avisos', () => {
  it('sete avisos da conta, na ordem da tela, cada um com área', () => {
    expect(AVISOS.map((d) => d.aviso)).toEqual([
      AvisoDaConta.NF_A_EMITIR,
      AvisoDaConta.PAGAMENTO_PREVISTO,
      AvisoDaConta.RENOVACAO_DO_PROJETO,
      AvisoDaConta.FECHAMENTO_DO_PONTO,
      AvisoDaConta.AJUSTE_DE_PONTO_PARADO,
      AvisoDaConta.EMPRESA_PARA_RETOMAR,
      AvisoDaConta.EMPRESA_ACOMPANHADA,
    ]);
    for (const d of AVISOS) expect(Object.values(AreaDoAlerta)).toContain(d.area);
  });

  it('avisos de ponto não têm responsável do contexto; os de projeto vão ao gestor', () => {
    expect(definicaoDoAviso(AvisoDaConta.FECHAMENTO_DO_PONTO).responsavel).toBeNull();
    expect(definicaoDoAviso(AvisoDaConta.AJUSTE_DE_PONTO_PARADO).responsavel).toBeNull();
    expect(definicaoDoAviso(AvisoDaConta.NF_A_EMITIR).responsavel).toBe('Gestor do projeto');
    expect(definicaoDoAviso(AvisoDaConta.RENOVACAO_DO_PROJETO).responsavel).toBe('Gestor do projeto');
    expect(definicaoDoAviso(AvisoDaConta.EMPRESA_PARA_RETOMAR).responsavel).toBe('Responsável da oportunidade');
  });

  it('o que o banco devolve sai na ordem da tela, sem aviso desconhecido', () => {
    const embaralhado = [...PADRAO].reverse();
    const desconhecido = { ...PADRAO[0], aviso: 'transcricao_pronta' as AvisoDaConta };
    expect(emOrdem([...embaralhado, desconhecido]).map((a) => a.aviso)).toEqual(AVISOS.map((d) => d.aviso));
    expect(emOrdem([alerta(AvisoDaConta.EMPRESA_ACOMPANHADA)])).toHaveLength(1);
  });
});

describe('alertas: Salvar só do que mudou', () => {
  const nf = alerta(AvisoDaConta.NF_A_EMITIR);

  it('igual ao salvo não mudou, mesmo com os perfis em outra ordem', () => {
    expect(avisoMudou({ ...nf }, nf)).toBe(false);
    const doisPerfis = { ...nf, perfis: ['admin', 'fin'] };
    expect(avisoMudou({ ...nf, perfis: ['fin', 'admin'] }, doisPerfis)).toBe(false);
  });

  it.each([
    ['ligado', { ligado: false }],
    ['horário', { horario: '07:00' }],
    ['responsável', { responsavel: false }],
    ['perfil a mais', { perfis: ['admin', 'fin'] }],
    ['perfil a menos', { perfis: [] }],
  ])('mudar %s conta como mudança', (_campo, mudanca) => {
    expect(avisoMudou({ ...nf, ...mudanca }, nf)).toBe(true);
  });

  it('aviso sem linha salva conta como mudança', () => {
    expect(avisoMudou(nf, undefined)).toBe(true);
  });
});

describe('alertasService', () => {
  it('lê pela RPC da conta, com o padrão já resolvido, e devolve na ordem da tela', async () => {
    supabaseFalso.responder('rpc:alertas_efetivos_da_conta', {
      data: [
        { aviso: 'empresa_acompanhada', ligado: true, horario: null, responsavel: true, perfis: null },
        { aviso: 'nf_a_emitir', ligado: false, horario: '07:00:00', responsavel: false, perfis: ['fin'] },
      ],
    });
    const alertas = await alertasService.listar('t-1');
    expect(supabaseFalso.rpcs).toEqual([{ nome: 'alertas_efetivos_da_conta', args: { p_tenant_id: 't-1' } }]);
    expect(alertas).toEqual([
      { aviso: AvisoDaConta.NF_A_EMITIR, ligado: false, horario: '07:00', responsavel: false, perfis: ['fin'] },
      { aviso: AvisoDaConta.EMPRESA_ACOMPANHADA, ligado: true, horario: null, responsavel: true, perfis: [] },
    ]);
  });

  it('erro de leitura estoura (colaborador sem configuracao:editar)', async () => {
    supabaseFalso.responder('rpc:alertas_efetivos_da_conta', { error: { message: 'permission denied', code: '42501' } });
    await expect(alertasService.listar('t-1')).rejects.toMatchObject({ code: '42501' });
  });

  it('grava só os avisos passados, um por conta e aviso', async () => {
    await alertasService.salvar('t-1', [{ ...alerta(AvisoDaConta.PAGAMENTO_PREVISTO), ligado: false }]);
    const [consulta] = supabaseFalso.daTabela('alertas_da_conta');
    const [[linhas, opcoes]] = chamadasDe(consulta, 'upsert') as [[Array<Record<string, unknown>>, unknown]];
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ tenant_id: 't-1', aviso: 'pagamento_previsto', ligado: false, horario: '05:00', responsavel: true, perfis: [] });
    expect(opcoes).toEqual({ onConflict: 'tenant_id,aviso' });
  });

  it('nada mudou, nada vai ao banco', async () => {
    await alertasService.salvar('t-1', []);
    expect(supabaseFalso.consultas).toHaveLength(0);
  });

  it('erro ao gravar estoura', async () => {
    supabaseFalso.responder('alertas_da_conta', { error: { message: 'permission denied' } });
    await expect(alertasService.salvar('t-1', [alerta(AvisoDaConta.NF_A_EMITIR)])).rejects.toMatchObject({ message: 'permission denied' });
  });
});

describe('tela de Alertas', () => {
  it('cenário 4: padrão igual a hoje, com o horário e quem recebe de cada aviso', () => {
    abrirAlertas(AbaDosAlertas.AVISOS);
    const nf = linhaDe('NF a emitir');
    expect(nf.getByLabelText('Horário de NF a emitir')).toHaveValue('05:00');
    expect(nf.getByText('Gestor do projeto')).toBeInTheDocument();
    expect(nf.getByText('Admin')).toBeInTheDocument();
    expect(nf.getByRole('switch', { name: 'NF a emitir ligado' })).toBeChecked();
    const fechamento = linhaDe('Fechamento do ponto');
    expect(fechamento.getByText('Admin')).toBeInTheDocument();
    expect(fechamento.getByText('DP')).toBeInTheDocument();
    expect(fechamento.queryByText('Gestor do projeto')).toBeNull();
    expect(linhaDe('Mudança em empresa acompanhada').getByText('Consulta diária')).toBeInTheDocument();
    expect(linhaDe('Lembretes do Meu Kanban').getByText('Sempre')).toBeInTheDocument();
    expect(barra().getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('cenário 2: horários no fuso da empresa, mostrado na linha das abas que têm horário', () => {
    dados.fuso = FusoHorario.MANAUS;
    abrirAlertas();
    expect(screen.getAllByText('Manaus (GMT−4)')).toHaveLength(1);
    irParaAba('Avisos automáticos');
    expect(screen.getAllByText('Manaus (GMT−4)')).toHaveLength(1);
    irParaAba('Prazo da renovação');
    expect(screen.queryByText('Manaus (GMT−4)')).toBeNull();
  });

  it('cenário 1: desligar grava só aquele aviso, e o horário dele trava', async () => {
    abrirAlertas(AbaDosAlertas.AVISOS);
    fireEvent.click(screen.getByRole('switch', { name: 'Pagamento previsto ligado' }));
    expect(screen.getByLabelText('Horário de Pagamento previsto')).toBeDisabled();
    await salvar();
    expect(salvarAvisos).toHaveBeenCalledWith([{ ...alerta(AvisoDaConta.PAGAMENTO_PREVISTO), ligado: false }]);
    expect(salvarTimesheet).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith({ title: 'Alertas salvos' });
  });

  it('mudar o horário grava o horário novo', async () => {
    abrirAlertas(AbaDosAlertas.AVISOS);
    fireEvent.change(screen.getByLabelText('Horário de NF a emitir'), { target: { value: '07:00' } });
    await salvar();
    expect(salvarAvisos).toHaveBeenCalledWith([{ ...alerta(AvisoDaConta.NF_A_EMITIR), horario: '07:00' }]);
  });

  it('cenário 3: gestor desligado e perfil Financeiro ligado', async () => {
    abrirAlertas(AbaDosAlertas.AVISOS);
    fireEvent.click(linhaDe('NF a emitir').getByRole('button', { name: 'Perfil' }));
    const quem = within(await screen.findByRole('dialog', { name: 'Quem recebe NF a emitir' }));
    fireEvent.click(quem.getByRole('checkbox', { name: 'Gestor do projeto' }));
    fireEvent.click(quem.getByRole('checkbox', { name: 'Financeiro' }));
    await salvar();
    expect(salvarAvisos).toHaveBeenCalledWith([
      { ...alerta(AvisoDaConta.NF_A_EMITIR), responsavel: false, perfis: ['admin', 'fin'] },
    ]);
  });

  it('aviso de ponto não oferece responsável, só perfis', async () => {
    abrirAlertas(AbaDosAlertas.AVISOS);
    fireEvent.click(linhaDe('Ajuste de ponto parado').getByRole('button', { name: 'Perfil' }));
    const quem = within(await screen.findByRole('dialog', { name: 'Quem recebe Ajuste de ponto parado' }));
    expect(quem.queryByText('Responsável')).toBeNull();
    expect(quem.getByRole('checkbox', { name: 'Admin' })).toBeChecked();
    expect(quem.getByRole('checkbox', { name: 'DP' })).not.toBeChecked();
  });

  it('desligado, o "+ Perfil" fica travado', () => {
    dados.avisos = dados.avisos.map((a) => (a.aviso === AvisoDaConta.NF_A_EMITIR ? { ...a, ligado: false } : a));
    abrirAlertas(AbaDosAlertas.AVISOS);
    expect(linhaDe('NF a emitir').getByRole('button', { name: 'Perfil' })).toBeDisabled();
  });

  it('mudar só o timesheet grava o timesheet e nenhum aviso', async () => {
    abrirAlertas();
    fireEvent.change(screen.getByLabelText('Horário: Lembrete para o time'), { target: { value: '17:00' } });
    await salvar();
    expect(salvarTimesheet).toHaveBeenCalledWith(expect.objectContaining({ employee_reminder_time: '17:00', manager_alert_time: '09:00' }));
    expect(salvarAvisos).toHaveBeenCalledWith([]);
  });

  it('Descartar volta ao salvo', () => {
    abrirAlertas(AbaDosAlertas.AVISOS);
    fireEvent.click(screen.getByRole('switch', { name: 'NF a emitir ligado' }));
    fireEvent.click(barra().getByRole('button', { name: 'Descartar' }));
    expect(screen.getByRole('switch', { name: 'NF a emitir ligado' })).toBeChecked();
    expect(barra().getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('falha ao gravar avisa e mantém a alteração', async () => {
    dados.erroAoSalvar = new Error('permission denied');
    abrirAlertas(AbaDosAlertas.AVISOS);
    fireEvent.click(screen.getByRole('switch', { name: 'NF a emitir ligado' }));
    await salvar();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Não foi possível salvar', variant: 'destructive' }));
    expect(screen.getByRole('switch', { name: 'NF a emitir ligado' })).not.toBeChecked();
  });
});

describe('cenários 7 e 7b da US-0066: timesheet em Alertas', () => {
  it('conta nova: lembrete na sexta às 16h e alerta na segunda às 9h, ligados', () => {
    abrirAlertas();
    expect(screen.getByLabelText('Horário: Lembrete para o time')).toHaveValue('16:00');
    expect(screen.getByLabelText('Horário: Alerta ao gestor do projeto')).toHaveValue('09:00');
    const diaDoLembrete = within(screen.getByRole('group', { name: 'Dia: Lembrete para o time' }));
    expect(diaDoLembrete.getByRole('radio', { name: 'Sex' })).toBeChecked();
    const diaDoAlerta = within(screen.getByRole('group', { name: 'Dia: Alerta ao gestor do projeto' }));
    expect(diaDoAlerta.getByRole('radio', { name: 'Seg' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Lembrete para o time ligado' })).toBeChecked();
  });

  it('o dia do alerta é escolhido na tela e gravado como a tela mostra', async () => {
    dados.timesheet = {
      employee_reminder_enabled: true,
      employee_reminder_day: 5,
      employee_reminder_time: '16:00:00',
      manager_alert_enabled: true,
      manager_alert_day: 1,
      manager_alert_time: '09:00:00',
    };
    abrirAlertas();
    fireEvent.click(within(screen.getByRole('group', { name: 'Dia: Alerta ao gestor do projeto' })).getByRole('radio', { name: 'Ter' }));
    await salvar();
    expect(salvarTimesheet).toHaveBeenCalledWith(
      expect.objectContaining({ manager_alert_day: 2, manager_alert_time: '09:00', employee_reminder_time: '16:00' }),
    );
  });

  it('a linha "até enviar a semana" repete às 9h e no horário do lembrete', () => {
    abrirAlertas();
    fireEvent.change(screen.getByLabelText('Horário: Lembrete para o time'), { target: { value: '17:30' } });
    expect(screen.getByText('Até enviar a semana').parentElement).toHaveTextContent('todo dia útil às 09:00 e 17:30');
  });
});

describe('US-0071, cenários 4 e 6: tolerância do timesheet em Alertas', () => {
  const abaixo = () => screen.getByLabelText('Tolerância abaixo de, em horas');
  const acima = () => screen.getByLabelText('Tolerância acima de, em horas');

  it('conta nova: alerta de fora do esperado ligado e qualquer diferença conta (0h)', () => {
    abrirAlertas();
    expect(screen.getByRole('switch', { name: 'Alerta de semana fora do esperado ligado' })).toBeChecked();
    expect(abaixo()).toHaveValue(0);
    expect(acima()).toHaveValue(0);
  });

  it('o salvo volta do banco como número', () => {
    dados.timesheet = {
      employee_reminder_enabled: true,
      employee_reminder_day: 5,
      employee_reminder_time: '16:00:00',
      manager_alert_enabled: true,
      manager_alert_day: 1,
      manager_alert_time: '09:00:00',
      fora_do_esperado_enabled: false,
      tolerancia_abaixo_horas: '2.5',
      tolerancia_acima_horas: '4',
    };
    abrirAlertas();
    expect(abaixo()).toHaveValue(2.5);
    expect(acima()).toHaveValue(4);
    expect(screen.getByRole('switch', { name: 'Alerta de semana fora do esperado ligado' })).not.toBeChecked();
    expect(abaixo()).toBeDisabled();
  });

  it('tolerância de 2h abaixo é gravada com o timesheet', async () => {
    abrirAlertas();
    fireEvent.change(abaixo(), { target: { value: '2' } });
    await salvar();
    expect(salvarTimesheet).toHaveBeenCalledWith(
      expect.objectContaining({ tolerancia_abaixo_horas: 2, tolerancia_acima_horas: 0, fora_do_esperado_enabled: true }),
    );
  });

  it('tolerância não fica negativa', () => {
    abrirAlertas();
    fireEvent.change(acima(), { target: { value: '-3' } });
    expect(acima()).toHaveValue(0);
  });

  it('desligar o alerta trava as tolerâncias e grava desligado', async () => {
    abrirAlertas();
    fireEvent.click(screen.getByRole('switch', { name: 'Alerta de semana fora do esperado ligado' }));
    expect(abaixo()).toBeDisabled();
    expect(acima()).toBeDisabled();
    await salvar();
    expect(salvarTimesheet).toHaveBeenCalledWith(expect.objectContaining({ fora_do_esperado_enabled: false }));
  });
});

describe('US-0098: prazo da renovação em Alertas', () => {
  const dias = (nome: string) => screen.getByLabelText(`Dias antes do fim: ${nome}`);
  const modo = (nome: string) => within(screen.getByRole('group', { name: `Renovação: ${nome}` }));

  it('cenário 1: o padrão é o de hoje — Projetos ligada com 45 dias, Fomento desligada; serviços seguem a linha', () => {
    abrirAlertas(AbaDosAlertas.RENOVACAO);
    expect(screen.getByRole('switch', { name: 'Renovação de Projetos ligada' })).toBeChecked();
    expect(dias('Projetos')).toHaveValue(45);
    expect(screen.getByRole('switch', { name: 'Renovação de Fomento ligada' })).not.toBeChecked();
    expect(dias('Fomento')).toBeDisabled();
    expect(modo('Sprint 0').getByRole('radio', { name: 'Segue a linha' })).toHaveAttribute('data-state', 'on');
    expect(screen.queryByText('Serviços Gerais')).toBeNull();
    expect(screen.queryByText('Consultoria antiga')).toBeNull();
    irParaAba('Avisos automáticos');
    expect(linhaDe('Renovação do projeto').getByText('Gestor do projeto')).toBeInTheDocument();
  });

  it('cenário 3: ligar Fomento com 30 dias grava só a regra da linha', async () => {
    abrirAlertas(AbaDosAlertas.RENOVACAO);
    fireEvent.click(screen.getByRole('switch', { name: 'Renovação de Fomento ligada' }));
    fireEvent.change(dias('Fomento'), { target: { value: '30' } });
    await salvar();
    expect(salvarRegras).toHaveBeenCalledWith({
      gravar: [{ service_line_id: 'l-fom', service_id: null, ligada: true, dias: 30 }],
      voltarALinha: [],
    });
    expect(salvarAvisos).toHaveBeenCalledWith([]);
  });

  it('cenário 2: serviço com prazo próprio de 90 dias', async () => {
    abrirAlertas(AbaDosAlertas.RENOVACAO);
    fireEvent.click(modo('Sprint 0').getByRole('radio', { name: 'Próprio' }));
    fireEvent.change(dias('Sprint 0'), { target: { value: '90' } });
    await salvar();
    expect(salvarRegras).toHaveBeenCalledWith({
      gravar: [{ service_line_id: null, service_id: 's-sprint', ligada: true, dias: 90 }],
      voltarALinha: [],
    });
  });

  it('cenário 4: desligar um serviço grava ele desligado, sem prazo', async () => {
    abrirAlertas(AbaDosAlertas.RENOVACAO);
    fireEvent.click(modo('Produto Digital').getByRole('radio', { name: 'Desligado' }));
    await salvar();
    expect(salvarRegras).toHaveBeenCalledWith({
      gravar: [{ service_line_id: null, service_id: 's-prod', ligada: false, dias: null }],
      voltarALinha: [],
    });
  });

  it('o serviço com regra própria volta a seguir a linha', async () => {
    dados.regras = { linhas: {}, servicos: { 's-finep': { ligada: true, dias: 60 } } };
    abrirAlertas(AbaDosAlertas.RENOVACAO);
    expect(dias('FINEP')).toHaveValue(60);
    fireEvent.click(modo('FINEP').getByRole('radio', { name: 'Segue a linha' }));
    await salvar();
    expect(salvarRegras).toHaveBeenCalledWith({ gravar: [], voltarALinha: ['s-finep'] });
  });

  it('prazo vazio volta a 1 ao sair do campo', () => {
    abrirAlertas(AbaDosAlertas.RENOVACAO);
    fireEvent.change(dias('Projetos'), { target: { value: '' } });
    fireEvent.blur(dias('Projetos'));
    expect(dias('Projetos')).toHaveValue(1);
  });

  it('prazo zerado não salva e avisa o limite', async () => {
    abrirAlertas(AbaDosAlertas.RENOVACAO);
    fireEvent.change(dias('Projetos'), { target: { value: '0' } });
    await salvar();
    expect(toast).toHaveBeenCalledWith({ title: 'O prazo da renovação vai de 1 a 365 dias', variant: 'destructive' });
    expect(salvarRegras).not.toHaveBeenCalled();
    expect(salvarAvisos).not.toHaveBeenCalled();
  });

  it('mexer só nos avisos não grava regra de renovação', async () => {
    abrirAlertas(AbaDosAlertas.AVISOS);
    fireEvent.click(screen.getByRole('switch', { name: 'Renovação do projeto ligado' }));
    await salvar();
    expect(salvarAvisos).toHaveBeenCalledWith([{ ...alerta(AvisoDaConta.RENOVACAO_DO_PROJETO), ligado: false }]);
    expect(salvarRegras).not.toHaveBeenCalled();
  });
});

describe('Alertas em três abas (Victor, 05/12/2026)', () => {
  it('a aba vem de `?aba=`; sem ela, ou com valor desconhecido, Timesheet, que não aparece na URL', () => {
    expect(lerAbaDosAlertas(new URLSearchParams())).toBe(AbaDosAlertas.TIMESHEET);
    expect(lerAbaDosAlertas(new URLSearchParams('aba=avisos'))).toBe(AbaDosAlertas.AVISOS);
    expect(lerAbaDosAlertas(new URLSearchParams('aba=renovacao'))).toBe(AbaDosAlertas.RENOVACAO);
    expect(lerAbaDosAlertas(new URLSearchParams('aba=outra'))).toBe(AbaDosAlertas.TIMESHEET);
    expect(parametrosDaAbaDosAlertas(AbaDosAlertas.TIMESHEET).toString()).toBe('');
    expect(parametrosDaAbaDosAlertas(AbaDosAlertas.RENOVACAO).toString()).toBe('aba=renovacao');
  });

  it('abre em Timesheet, com as três abas na ordem e só o conteúdo da aba aberta', () => {
    abrirAlertas();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Timesheet', 'Avisos automáticos', 'Prazo da renovação']);
    expect(abaDe('Timesheet')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Horário: Lembrete para o time')).toBeInTheDocument();
    expect(screen.queryByText('NF a emitir')).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Renovação de Projetos ligada' })).toBeNull();
  });

  it('trocar de aba mostra o conteúdo dela, sem repetir o nome da aba num título', () => {
    abrirAlertas();
    irParaAba('Avisos automáticos');
    expect(abaDe('Avisos automáticos')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('NF a emitir')).toBeInTheDocument();
    expect(screen.queryByLabelText('Horário: Lembrete para o time')).toBeNull();
    irParaAba('Prazo da renovação');
    expect(screen.getByRole('switch', { name: 'Renovação de Projetos ligada' })).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('com alteração não salva, as outras abas travam; Descartar destrava', () => {
    abrirAlertas(AbaDosAlertas.AVISOS);
    fireEvent.click(screen.getByRole('switch', { name: 'NF a emitir ligado' }));
    expect(abaDe('Timesheet')).toBeDisabled();
    expect(abaDe('Prazo da renovação')).toBeDisabled();
    expect(abaDe('Avisos automáticos')).not.toBeDisabled();
    fireEvent.click(barra().getByRole('button', { name: 'Descartar' }));
    expect(abaDe('Timesheet')).not.toBeDisabled();
    expect(abaDe('Prazo da renovação')).not.toBeDisabled();
  });

  it('depois de salvar, as abas destravam e a outra aba salva o que é dela', async () => {
    abrirAlertas();
    fireEvent.change(screen.getByLabelText('Horário: Lembrete para o time'), { target: { value: '17:00' } });
    expect(abaDe('Prazo da renovação')).toBeDisabled();
    await salvar();
    expect(salvarTimesheet).toHaveBeenCalledWith(expect.objectContaining({ employee_reminder_time: '17:00' }));
    expect(abaDe('Prazo da renovação')).not.toBeDisabled();
    irParaAba('Prazo da renovação');
    fireEvent.click(screen.getByRole('switch', { name: 'Renovação de Fomento ligada' }));
    await salvar();
    expect(salvarRegras).toHaveBeenCalledWith({
      gravar: [{ service_line_id: 'l-fom', service_id: null, ligada: true, dias: 45 }],
      voltarALinha: [],
    });
    irParaAba('Timesheet');
    expect(screen.getByLabelText('Horário: Lembrete para o time')).toHaveValue('17:00');
  });
});
