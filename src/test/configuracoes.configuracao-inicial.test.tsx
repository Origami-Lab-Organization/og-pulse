import type { ReactNode } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { avaliarConfiguracao } from '@/lib/configuracoes/minimoParaFuncionar';
import { passoAnterior, proximoPasso, PASSOS_DO_INICIAL, ROTULO_DA_COBRANCA, ROTULO_DO_VALOR } from '@/lib/configuracoes/configuracaoInicial';
import { EMPRESA_VAZIA } from '@/lib/configuracoes/empresa';
import { FORMA_DE_RECEITA } from '@/lib/formasDeReceita.constants';
import { PassoDaConfiguracaoInicial } from '@/types/configuracaoInicial';
import { FusoHorario, type DadosDaEmpresa } from '@/types/empresa';
import { RegimeTributario } from '@/types/regimeTributario';
import type { ContagensDeConfiguracao, EstadoDaConfiguracao } from '@/types/configuracao';
import type { EmployeeDB } from '@/services/employeeService';

/**
 * US-0067: na primeira entrada do super-admin de uma conta nova, o diálogo de configuração inicial
 * (Empresa, Alíquota do mês, Você no time, O que vocês vendem e o resumo). A Empresa não se pula;
 * os outros passos, sim. Cada passo grava ao confirmar.
 */

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const ORIGAMI: DadosDaEmpresa = {
  cnpj: '12.345.678/0001-90', razao_social: 'Origami Lab Consultoria Ltda', nome_fantasia: 'Origami Lab', cep: '30130-000',
  logradouro: 'Rua da Bahia', numero: '1000', complemento: '', bairro: 'Centro', cidade: 'Belo Horizonte', uf: 'MG',
  fuso_horario: FusoHorario.BRASILIA, logo_url: null,
};

// ---------- estado e módulos falsos ----------
const dados = vi.hoisted(() => ({
  souSuperAdmin: true,
  carregandoSuperAdmin: false,
  empresa: undefined as DadosDaEmpresa | undefined,
  estado: undefined as EstadoDaConfiguracao | undefined,
  cadastro: null as { employeeId: string; cargo: string | null; vinculo: string | null; valorPreenchido: boolean } | null,
}));
const salvarEmpresa = vi.fn((_d: unknown, o?: { onSuccess?: () => void }) => o?.onSuccess?.());
const definirAliquota = vi.fn((_a: unknown, o?: { onSuccess?: () => void }) => o?.onSuccess?.());
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: { id: 'e-dono', tenant_id: 't-1' }, can: () => true }),
}));
vi.mock('@/hooks/useSuperAdmin', () => ({
  useSuperAdmin: () => ({ souSuperAdmin: dados.souSuperAdmin, isLoading: dados.carregandoSuperAdmin }),
}));
vi.mock('@/hooks/useEmpresa', () => ({
  MEU_CADASTRO_KEY: 'meu-cadastro-no-time',
  useEmpresa: () => ({ data: dados.empresa }),
  useSalvarEmpresa: () => ({ mutate: salvarEmpresa, isPending: false }),
  useMeuCadastroNoTime: () => ({ data: dados.cadastro }),
}));
vi.mock('@/hooks/useImpostos', () => ({ useDefinirAliquota: () => ({ mutate: definirAliquota, isPending: false }) }));
vi.mock('@/hooks/useConfiguracaoMinima', () => ({
  CONFIGURACAO_MINIMA_KEY: 'configuracao-minima',
  useConfiguracaoMinima: () => ({ estado: dados.estado }),
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/prospeccao/CnpjLookupField', () => ({
  CnpjLookupField: (p: { id: string; value: string; onChange: (v: string) => void }) => (
    <input id={p.id} value={p.value} onChange={(e) => p.onChange(e.target.value)} />
  ),
}));
vi.mock('@/components/configuracoes/LogoDaEmpresaDialog', () => ({ LogoDaEmpresaDialog: () => null }));
vi.mock('@/services/catalogoService', () => ({ catalogoService: { salvarServico: vi.fn() } }));
vi.mock('@/services/serviceService', () => ({ serviceService: { delete: vi.fn(async () => undefined) } }));
vi.mock('@/services/employeeService', () => ({
  employeeService: {
    update: vi.fn(async () => undefined),
    refreshEmployeeCostFields: vi.fn(async () => undefined),
    getById: vi.fn(async () => null),
  },
}));
vi.mock('@/services/employeeVersionService', () => ({
  employeeVersionService: {
    getVersions: vi.fn(async () => []),
    createInitialVersion: vi.fn(async () => ({})),
    createVersionFromEmployee: vi.fn(async () => ({})),
  },
}));
vi.mock('@/services/projectService', () => ({ projectService: { recalculateMemberCosts: vi.fn(async () => undefined) } }));
vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { ConfiguracaoInicial, ConfiguracaoInicialDialog } from '@/components/configuracoes/inicial/ConfiguracaoInicialDialog';
import { useConfiguracaoInicial } from '@/hooks/useConfiguracaoInicial';
import { configuracaoInicialService } from '@/services/configuracaoInicialService';
import { catalogoService } from '@/services/catalogoService';
import { serviceService } from '@/services/serviceService';
import { employeeService } from '@/services/employeeService';
import { employeeVersionService } from '@/services/employeeVersionService';
import { projectService } from '@/services/projectService';
import { VersaoDoCustoNaoGravadaError } from '@/services/configuracaoInicialService';
import { todayLocalDateString } from '@/lib/formatters';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

const TUDO: ContagensDeConfiguracao = {
  perfis: 4, excecoes: 0, servicosCompletos: 1, servicosCadastrados: 1, precosComValor: 0, precosCadastrados: 0, financeiroVigente: 0,
  regimeTributario: RegimeTributario.SIMPLES, impostosInformados: true, centrosAtivos: 3, feriadosDoAno: 12, atividadesAtivas: 5,
  contaAzulConectada: false, empresaFaltando: 0, empresaObrigatorios: 9, cadastroCompleto: false, cadastroComecado: true,
};

/** O super-admin depois do recálculo: register-tenant não cria versão para ele. */
const DONO_COM_CUSTO = {
  id: 'e-dono', tenant_id: 't-1', data_admissao: '2026-12-01', tipo_contratacao: 'SOCIO', pro_labore: 15000,
  jornada_diaria: 8, total_monthly_cost_estimated: 16650,
} as unknown as EmployeeDB;

function novoCliente() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}
function comQuery({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={novoCliente()}>{children}</QueryClientProvider>;
}
function Onde() {
  return <div data-testid="onde">{useLocation().pathname}</div>;
}
function abrirDialogo() {
  const fechar = vi.fn();
  render(
    <QueryClientProvider client={novoCliente()}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="*" element={<><ConfiguracaoInicialDialog open onFechar={fechar} /><Onde /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fechar;
}
const botao = (nome: string) => screen.getByRole('button', { name: nome });
async function clicar(nome: string) {
  await act(async () => fireEvent.click(botao(nome)));
}

beforeEach(() => {
  dados.souSuperAdmin = true;
  dados.carregandoSuperAdmin = false;
  dados.empresa = { ...EMPRESA_VAZIA };
  dados.estado = avaliarConfiguracao(TUDO, () => true, 2026);
  dados.cadastro = { employeeId: 'e-dono', cargo: null, vinculo: 'SOCIO', valorPreenchido: false };
  salvarEmpresa.mockClear();
  definirAliquota.mockClear();
  vi.mocked(catalogoService.salvarServico).mockReset();
  vi.mocked(serviceService.delete).mockClear();
  vi.mocked(employeeService.update).mockClear();
  vi.mocked(employeeService.refreshEmployeeCostFields).mockClear();
  vi.mocked(employeeService.getById).mockReset().mockResolvedValue(DONO_COM_CUSTO);
  vi.mocked(employeeVersionService.getVersions).mockReset().mockResolvedValue([]);
  vi.mocked(employeeVersionService.createInitialVersion).mockReset().mockResolvedValue({} as never);
  vi.mocked(employeeVersionService.createVersionFromEmployee).mockReset().mockResolvedValue({} as never);
  vi.mocked(projectService.recalculateMemberCosts).mockClear();
  toast.mockClear();
  supabaseFalso.limpar();
});

describe('passos da configuração inicial', () => {
  it('Empresa, Alíquota do mês, Você no time e O que vocês vendem; depois o resumo', () => {
    expect(PASSOS_DO_INICIAL.map((p) => p.rotulo)).toEqual(['Empresa', 'Alíquota do mês', 'Você no time', 'O que vocês vendem']);
    expect(proximoPasso(PassoDaConfiguracaoInicial.SERVICOS)).toBe(PassoDaConfiguracaoInicial.RESUMO);
    expect(proximoPasso(PassoDaConfiguracaoInicial.RESUMO)).toBe(PassoDaConfiguracaoInicial.RESUMO);
    expect(passoAnterior(PassoDaConfiguracaoInicial.ALIQUOTA)).toBe(PassoDaConfiguracaoInicial.EMPRESA);
    expect(passoAnterior(PassoDaConfiguracaoInicial.EMPRESA)).toBe(PassoDaConfiguracaoInicial.EMPRESA);
  });

  it('forma de cobrança e valor mensal com o nome que o dono usa', () => {
    expect(ROTULO_DA_COBRANCA[FORMA_DE_RECEITA.ESCOPO_FIXO]).toBe('Escopo fechado');
    expect(ROTULO_DA_COBRANCA[FORMA_DE_RECEITA.PERCENTUAL]).toBe('Êxito');
    expect(ROTULO_DO_VALOR.SOCIO).toBe('Pró-labore mensal');
    expect(ROTULO_DO_VALOR.PJ).toBe('Valor mensal do contrato');
  });
});

describe('cenários 1 e 7: quando o diálogo abre', () => {
  const marca = (vista: string | null) => supabaseFalso.responder('tenants', { data: { configuracao_inicial_vista_em: vista } });

  it('abre para o super-admin da conta sem a marca de vista', async () => {
    marca(null);
    const { result } = renderHook(() => useConfiguracaoInicial(), { wrapper: comQuery });
    expect(result.current.pendente).toBe(true);
    await waitFor(() => expect(result.current.deveAbrir).toBe(true));
    expect(result.current.pendente).toBe(true);
  });

  it('não abre em conta que já viu (as contas que já existiam foram marcadas)', async () => {
    marca('2026-12-02T10:00:00Z');
    const { result } = renderHook(() => useConfiguracaoInicial(), { wrapper: comQuery });
    await waitFor(() => expect(result.current.pendente).toBe(false));
    expect(result.current.deveAbrir).toBe(false);
  });

  it('não abre para quem não é o super-admin, nem pergunta ao banco', () => {
    dados.souSuperAdmin = false;
    marca(null);
    const { result } = renderHook(() => useConfiguracaoInicial(), { wrapper: comQuery });
    expect(result.current.deveAbrir).toBe(false);
    expect(result.current.pendente).toBe(false);
    expect(supabaseFalso.daTabela('tenants')).toHaveLength(0);
  });

  it('falha na leitura vira "já vista": nunca abre por engano', async () => {
    supabaseFalso.responder('tenants', { error: { message: 'permission denied' } });
    await expect(configuracaoInicialService.jaVista('t-1')).resolves.toBe(true);
    supabaseFalso.responder('tenants', { data: null });
    await expect(configuracaoInicialService.jaVista('t-1')).resolves.toBe(true);
  });

  it('enquanto não se sabe se é o super-admin, o tour espera', () => {
    dados.carregandoSuperAdmin = true;
    dados.souSuperAdmin = false;
    const { result } = renderHook(() => useConfiguracaoInicial(), { wrapper: comQuery });
    expect(result.current.pendente).toBe(true);
  });

  it('fechar grava a marca e não reabre sozinho', async () => {
    // O banco passa a ter a marca depois da RPC, como em produção.
    supabaseFalso.responder('tenants', () => ({
      data: { configuracao_inicial_vista_em: supabaseFalso.rpcs.length ? '2026-12-02T10:00:00Z' : null },
    }));
    const { result } = renderHook(() => useConfiguracaoInicial(), { wrapper: comQuery });
    await waitFor(() => expect(result.current.deveAbrir).toBe(true));
    act(() => result.current.fechar());
    await waitFor(() => expect(result.current.deveAbrir).toBe(false));
    expect(result.current.pendente).toBe(false);
    expect(supabaseFalso.rpcs).toEqual([{ nome: 'marcar_configuracao_inicial_vista', args: { p_tenant_id: 't-1' } }]);
    await waitFor(() => expect(supabaseFalso.daTabela('tenants').length).toBeGreaterThan(1));
    expect(result.current.deveAbrir).toBe(false);
  });

  it('se gravar a marca falhar, não reabre nesta sessão', async () => {
    marca(null);
    supabaseFalso.responder('rpc:marcar_configuracao_inicial_vista', { error: { message: 'permission denied', code: '42501' } });
    const { result } = renderHook(() => useConfiguracaoInicial(), { wrapper: comQuery });
    await waitFor(() => expect(result.current.deveAbrir).toBe(true));
    act(() => result.current.fechar());
    await waitFor(() => expect(supabaseFalso.rpcs).toHaveLength(1));
    expect(result.current.deveAbrir).toBe(false);
  });

  it('o diálogo só é montado quando deve abrir', async () => {
    marca('2026-12-02T10:00:00Z');
    render(
      <QueryClientProvider client={novoCliente()}>
        <MemoryRouter>
          <ConfiguracaoInicial />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(supabaseFalso.daTabela('tenants')).toHaveLength(1));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('cenário 2: passo da Empresa', () => {
  it('não tem Pular; Confirmar só com os obrigatórios', () => {
    abrirDialogo();
    expect(screen.getByRole('heading', { name: 'Empresa' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pular' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull();
    expect(botao('Confirmar')).toBeDisabled();
  });

  it('com a empresa preenchida, Confirmar grava e avança para a alíquota', async () => {
    dados.empresa = ORIGAMI;
    abrirDialogo();
    expect(screen.getByLabelText('Razão social')).toHaveValue('Origami Lab Consultoria Ltda');
    await clicar('Confirmar');
    expect(salvarEmpresa).toHaveBeenCalledWith(ORIGAMI, expect.anything());
    expect(screen.getByRole('heading', { name: 'Alíquota de impostos' })).toBeInTheDocument();
  });

  it('obrigatório apagado trava o Confirmar de novo', () => {
    dados.empresa = ORIGAMI;
    abrirDialogo();
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: '' } });
    expect(botao('Confirmar')).toBeDisabled();
  });
});

describe('cenários 3 e 4: alíquota e você no time gravam ou pulam', () => {
  async function irParaAliquota() {
    dados.empresa = ORIGAMI;
    const fechar = abrirDialogo();
    await clicar('Confirmar');
    return fechar;
  }

  it('alíquota: só entre 0 e 100, com vírgula, e grava antes de avançar', async () => {
    await irParaAliquota();
    const campo = screen.getByLabelText(/Alíquota efetiva de/);
    expect(botao('Confirmar')).toBeDisabled();
    fireEvent.change(campo, { target: { value: '0' } });
    expect(botao('Confirmar')).toBeDisabled();
    fireEvent.change(campo, { target: { value: '100' } });
    expect(botao('Confirmar')).toBeDisabled();
    fireEvent.change(campo, { target: { value: '11,2' } });
    await clicar('Confirmar');
    expect(definirAliquota).toHaveBeenCalledWith(11.2, expect.anything());
    expect(screen.getByRole('heading', { name: 'Você no time' })).toBeInTheDocument();
  });

  it('pular a alíquota avança sem gravar; Voltar volta à Empresa', async () => {
    await irParaAliquota();
    await clicar('Pular');
    expect(definirAliquota).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Você no time' })).toBeInTheDocument();
    await clicar('Voltar');
    await clicar('Voltar');
    expect(screen.getByRole('heading', { name: 'Empresa' })).toBeInTheDocument();
  });

  it('você no time: grava cargo e o valor do vínculo e recalcula o custo', async () => {
    await irParaAliquota();
    await clicar('Pular');
    expect(screen.getByLabelText('Pró-labore mensal')).toBeInTheDocument();
    expect(botao('Confirmar')).toBeDisabled();
    await configuracaoInicialService.salvarMeuCadastro('e-dono', { cargo: '  Sócia  ', vinculo: 'SOCIO', valorMensal: 15000 });
    expect(employeeService.update).toHaveBeenCalledWith('e-dono', { cargo: 'Sócia', tipoContratacao: 'SOCIO', proLabore: 15000 });
    expect(employeeService.refreshEmployeeCostFields).toHaveBeenCalledWith('e-dono');
  });

  it('sem versão, cria a de abertura com o custo já recalculado e refaz o custo dos projetos', async () => {
    await configuracaoInicialService.salvarMeuCadastro('e-dono', { cargo: 'Sócia', vinculo: 'SOCIO', valorMensal: 15000 });
    expect(employeeVersionService.createInitialVersion).toHaveBeenCalledWith('e-dono', DONO_COM_CUSTO);
    expect(employeeVersionService.createVersionFromEmployee).not.toHaveBeenCalled();
    const ordem = (f: unknown) => vi.mocked(f as () => void).mock.invocationCallOrder[0];
    expect(ordem(employeeService.refreshEmployeeCostFields)).toBeLessThan(ordem(employeeVersionService.createInitialVersion));
    expect(ordem(employeeVersionService.createInitialVersion)).toBeLessThan(ordem(projectService.recalculateMemberCosts));
    expect(projectService.recalculateMemberCosts).toHaveBeenCalledWith('e-dono');
  });

  it('com versão, grava um marco a partir de hoje sem reescrever o que veio antes', async () => {
    vi.mocked(employeeVersionService.getVersions).mockResolvedValue([{ id: 'v-1' }] as never);
    await configuracaoInicialService.salvarMeuCadastro('e-dono', { cargo: 'Sócia', vinculo: 'SOCIO', valorMensal: 18000 });
    expect(employeeVersionService.createVersionFromEmployee).toHaveBeenCalledWith('e-dono', DONO_COM_CUSTO, todayLocalDateString());
    expect(employeeVersionService.createInitialVersion).not.toHaveBeenCalled();
  });

  it('se a versão não grava, o erro sobe e o custo dos projetos não é refeito', async () => {
    vi.mocked(employeeVersionService.createInitialVersion).mockRejectedValue(new Error('insert negado'));
    const silencio = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const salvar = configuracaoInicialService.salvarMeuCadastro('e-dono', { cargo: 'Sócia', vinculo: 'SOCIO', valorMensal: 15000 });
    await expect(salvar).rejects.toBeInstanceOf(VersaoDoCustoNaoGravadaError);
    expect(projectService.recalculateMemberCosts).not.toHaveBeenCalled();
    silencio.mockRestore();
  });

  it('a falha da versão chega à tela e o passo não avança', async () => {
    vi.mocked(employeeVersionService.createInitialVersion).mockRejectedValue(new Error('insert negado'));
    const silencio = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await irParaAliquota();
    await clicar('Pular');
    fireEvent.change(screen.getByLabelText('Cargo'), { target: { value: 'Sócia' } });
    fireEvent.change(screen.getByLabelText('Pró-labore mensal'), { target: { value: '1500000' } });
    await clicar('Confirmar');
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: new VersaoDoCustoNaoGravadaError(null).message, variant: 'destructive' })),
    );
    expect(screen.getByRole('heading', { name: 'Você no time' })).toBeInTheDocument();
    silencio.mockRestore();
  });

  it('cada vínculo grava o valor no campo dele', async () => {
    await configuracaoInicialService.salvarMeuCadastro('e-1', { cargo: 'Dev', vinculo: 'PJ', valorMensal: 9000 });
    await configuracaoInicialService.salvarMeuCadastro('e-1', { cargo: 'Dev', vinculo: 'CLT', valorMensal: 8000 });
    await configuracaoInicialService.salvarMeuCadastro('e-1', { cargo: 'Dev', vinculo: 'ESTAGIO', valorMensal: 2000 });
    const campos = vi.mocked(employeeService.update).mock.calls.map(([, c]) => Object.keys(c).at(-1));
    expect(campos).toEqual(['valorContratoPj', 'salarioMensal', 'bolsaAuxilio']);
  });
});

describe('cenário 5: serviço com forma de cobrança', () => {
  async function irParaServicos() {
    dados.empresa = ORIGAMI;
    abrirDialogo();
    await clicar('Confirmar');
    await clicar('Pular');
    await clicar('Pular');
  }
  const forma = (nome: string) => within(screen.getByRole('group', { name: 'Forma de cobrança' })).getByRole('button', { name: nome });

  beforeEach(() => {
    vi.spyOn(configuracaoInicialService, 'criarServico').mockImplementation(async (_t, novo) => ({ id: `s-${novo.nome}`, ...novo }));
  });
  afterEach(() => vi.mocked(configuracaoInicialService.criarServico).mockRestore());

  it('sem forma de cobrança, o serviço não é adicionado', async () => {
    await irParaServicos();
    fireEvent.change(screen.getByLabelText('Serviço'), { target: { value: 'Diagnóstico' } });
    expect(botao('Adicionar serviço')).toBeDisabled();
    expect(botao('Concluir')).toBeDisabled();
  });

  it('nome e forma: adiciona, grava e aparece na lista', async () => {
    await irParaServicos();
    fireEvent.change(screen.getByLabelText('Serviço'), { target: { value: 'Diagnóstico' } });
    fireEvent.click(forma('Escopo fechado'));
    fireEvent.click(forma('Êxito'));
    expect(forma('Êxito')).toHaveAttribute('aria-pressed', 'true');
    await clicar('Adicionar serviço');
    expect(configuracaoInicialService.criarServico).toHaveBeenCalledWith('t-1', {
      nome: 'Diagnóstico',
      formas: [FORMA_DE_RECEITA.ESCOPO_FIXO, FORMA_DE_RECEITA.PERCENTUAL],
    });
    expect(await screen.findByText('Diagnóstico')).toBeInTheDocument();
    expect(screen.getByLabelText('Serviço')).toHaveValue('');
  });

  it('Concluir com o serviço preenchido adiciona antes de ir ao resumo', async () => {
    await irParaServicos();
    fireEvent.change(screen.getByLabelText('Serviço'), { target: { value: 'Mentoria' } });
    fireEvent.click(forma('Por hora'));
    await clicar('Concluir');
    expect(configuracaoInicialService.criarServico).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: 'Ir para o Pulse' })).toBeInTheDocument();
  });

  it('a lixeira apaga o serviço gravado', async () => {
    await irParaServicos();
    fireEvent.change(screen.getByLabelText('Serviço'), { target: { value: 'Diagnóstico' } });
    fireEvent.click(forma('Por hora'));
    await clicar('Adicionar serviço');
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Remover Diagnóstico' })));
    expect(serviceService.delete).toHaveBeenCalledWith('s-Diagnóstico');
    await waitFor(() => expect(screen.queryByText('Diagnóstico')).toBeNull());
  });
});

describe('cenário 5: o serviço nasce ativo, na linha Geral', () => {
  beforeEach(() => {
    vi.mocked(catalogoService.salvarServico).mockResolvedValue({ id: 's-1', name: 'Diagnóstico' } as never);
    supabaseFalso.responder('cost_centers', {
      data: [
        { id: 'cc-adm', name: 'Administrativo' },
        { id: 'cc-op', name: 'Operação' },
      ],
    });
  });

  it('usa a linha Geral que já existe e o centro Operação', async () => {
    supabaseFalso.responder('service_lines', { data: [{ id: 'l-geral' }] });
    const servico = await configuracaoInicialService.criarServico('t-1', { nome: '  Diagnóstico ', formas: [FORMA_DE_RECEITA.POR_HORA] });
    expect(catalogoService.salvarServico).toHaveBeenCalledWith({
      tenantId: 't-1',
      id: null,
      dados: { serviceLineId: 'l-geral', costCenterId: 'cc-op', name: 'Diagnóstico' },
      modelosNovos: [[FORMA_DE_RECEITA.POR_HORA]],
      modelosRemovidos: [],
    });
    expect(servico).toEqual({ id: 's-1', nome: 'Diagnóstico', formas: [FORMA_DE_RECEITA.POR_HORA] });
    expect(chamadasDe(supabaseFalso.daTabela('service_lines')[0], 'insert')).toEqual([]);
  });

  it('sem linha Geral, cria uma; sem Operação, o primeiro centro ativo', async () => {
    supabaseFalso.responder('service_lines', (c) => (chamadasDe(c, 'insert').length ? { data: { id: 'l-nova' } } : { data: [] }));
    supabaseFalso.responder('cost_centers', { data: [{ id: 'cc-adm', name: 'Administrativo' }] });
    await configuracaoInicialService.criarServico('t-1', { nome: 'Diagnóstico', formas: [FORMA_DE_RECEITA.POR_HORA] });
    const [, criacao] = supabaseFalso.daTabela('service_lines');
    expect(chamadasDe(criacao, 'insert')).toEqual([[{ tenant_id: 't-1', name: 'Geral', is_active: true, sort_order: 0 }]]);
    expect(vi.mocked(catalogoService.salvarServico).mock.calls[0][0].dados).toMatchObject({ serviceLineId: 'l-nova', costCenterId: 'cc-adm' });
  });

  it('conta sem centro de custo ativo não cria serviço', async () => {
    supabaseFalso.responder('service_lines', { data: [{ id: 'l-geral' }] });
    supabaseFalso.responder('cost_centers', { data: [] });
    await expect(configuracaoInicialService.criarServico('t-1', { nome: 'X', formas: [FORMA_DE_RECEITA.POR_HORA] })).rejects.toThrow(
      'A conta não tem centro de custo ativo.',
    );
    expect(catalogoService.salvarServico).not.toHaveBeenCalled();
  });
});

describe('cenário 6: resumo', () => {
  async function irParaResumo() {
    dados.empresa = ORIGAMI;
    const fechar = abrirDialogo();
    await clicar('Confirmar');
    await clicar('Pular');
    await clicar('Pular');
    await clicar('Pular');
    return fechar;
  }
  const coluna = (titulo: string) => within(screen.getByRole('heading', { name: titulo }).parentElement as HTMLElement);

  it('mostra o que ficou pronto e o que falta, com "X de Y"', async () => {
    await irParaResumo();
    expect(screen.getByRole('heading', { name: 'Origami Lab' })).toBeInTheDocument();
    expect(screen.getByText(`${dados.estado!.prontos} de ${dados.estado!.obrigatorios}`)).toBeInTheDocument();
    expect(coluna('Pronto').getByText('Empresa')).toBeInTheDocument();
    expect(coluna('Falta').getByText('Seu cadastro no time')).toBeInTheDocument();
    expect(coluna('Falta').getByText('Tabela de preços')).toBeInTheDocument();
    expect(coluna('Falta').queryByText('Exceções')).toBeNull();
  });

  it('"Terminar nas configurações" fecha e leva à Visão geral', async () => {
    const fechar = await irParaResumo();
    await clicar('Terminar nas configurações');
    expect(fechar).toHaveBeenCalled();
    expect(screen.getByTestId('onde')).toHaveTextContent('/configuracoes');
  });

  it('"Ir para o Pulse" só fecha', async () => {
    const fechar = await irParaResumo();
    await clicar('Ir para o Pulse');
    expect(fechar).toHaveBeenCalled();
    expect(screen.getByTestId('onde')).toHaveTextContent('/dashboard');
  });
});

describe('cenário 7: fechar', () => {
  it('Esc fecha a qualquer momento', () => {
    const fechar = abrirDialogo();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(fechar).toHaveBeenCalled();
  });
});
