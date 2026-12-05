import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  evidenciaCompleta,
  formularioCompleto,
  nomeDaExtensao,
  parametrosDaQualificada,
  projetoAbreExtensao,
  servicoQueDaParaEscolher,
  servicoSugeridoDoCliente,
} from '@/lib/prospecting/oportunidadeDoCliente';
import {
  abrirOportunidadeQualificada,
  fetchClienteDaEmpresa,
  fetchExtensoesDoProjeto,
} from '@/services/oportunidadeDoClienteService';
import { TipoDaPorta, type FormularioDaQualificada, type PropsDaOportunidadeQualificada } from '@/types/oportunidadeDoCliente';
import { NovaOportunidadeDoCliente } from '@/components/prospeccao/cliente/NovaOportunidadeDoCliente';
import { OportunidadeQualificadaDialog } from '@/components/prospeccao/cliente/OportunidadeQualificadaDialog';
import { AcoesDaEmpresa } from '@/components/prospeccao/empresa/AcoesDaEmpresa';
import { NovaOportunidadeDoProjeto } from '@/components/projects/detail/extensao/NovaOportunidadeDoProjeto';
import { ExtensoesDoProjeto } from '@/components/projects/detail/extensao/ExtensoesDoProjeto';
import type { EmpresaDaPagina } from '@/components/prospeccao/empresa/useEmpresaDaPagina';
import type { EmpresaDaFicha } from '@/types/fichaReceita';
import type { ProspectWithCompany } from '@/types/prospect';

/**
 * US-0101 — Nova Oportunidade de quem já é cliente, já qualificada: as regras do formulário e do
 * projeto, as chamadas das funções do banco, os dois caminhos na página da empresa (por fase e
 * permissão), o formulário e, no projeto, a ação e a lista de extensões.
 */

const estado = vi.hoisted(() => ({
  pode: true,
  cliente: null as null | { relacao: string; fonte: string; servicoId: string | null },
  extensoes: [] as unknown[],
  rpc: vi.fn(),
  consulta: {} as Record<string, unknown>,
  abrir: vi.fn(),
  mover: vi.fn(),
  dialogo: [] as PropsDaOportunidadeQualificada[],
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: { id: 'emp-1', tenant_id: 't1' }, can: () => estado.pode }),
}));
vi.mock('@/hooks/useServices', () => ({
  useServices: () => ({ data: [
    { id: 's-lei', name: 'Lei do Bem', serviceLineId: 'l-fomento', isActive: true },
    { id: 's-velho', name: 'Antigo', serviceLineId: 'l-fomento', isActive: false },
  ] }),
}));
vi.mock('@/hooks/useServiceLines', () => ({
  useServiceLines: () => ({ data: [{ id: 'l-fomento', name: 'Fomento', isActive: true }] }),
}));
vi.mock('@/hooks/useFitDoCatalogo', () => ({ useFitDoCatalogo: () => ({ projetar: () => null }) }));
vi.mock('@/hooks/useEmployeeDirectory', () => ({
  useEmployeeDirectoryMap: () => ({ byId: new Map([['gp-1', { nome: 'Gabriela GP' }]]) }),
}));
vi.mock('@/hooks/useResponsaveisDaProspeccao', () => ({
  useResponsaveisDaProspeccao: () => ({ data: [{ id: 'emp-1', nome: 'Carla Comercial' }] }),
}));
vi.mock('@/hooks/useProspects', () => ({ useUpdateProspectStage: () => ({ mutate: estado.mover, isPending: false }) }));
vi.mock('@/hooks/useMarcasDaEmpresa', () => ({ useMarcarEmpresa: () => ({ mutate: vi.fn() }) }));
vi.mock('@/hooks/useOportunidadeDoCliente', async (original) => ({
  ...(await original<typeof import('@/hooks/useOportunidadeDoCliente')>()),
  useClienteDaEmpresa: () => ({ data: estado.cliente }),
  useExtensoesDoProjeto: () => ({ data: estado.extensoes }),
  useAbrirOportunidadeQualificada: () => ({ mutate: estado.abrir, isPending: false }),
}));
vi.mock('@/services/prospectingTables', () => {
  const consulta = {
    select: (c: string) => { estado.consulta.select = c; return consulta; },
    eq: (c: string, v: string) => { estado.consulta.eq = [c, v]; return consulta; },
    not: (c: string, op: string, v: string) => { estado.consulta.not = [c, op, v]; return consulta; },
    order: () => Promise.resolve({ data: [{ id: 'x1' }], error: null }),
  };
  return { rpc: (...a: unknown[]) => estado.rpc(...a), tabela: () => consulta };
});
// Os diálogos da página que não são desta história.
vi.mock('@/components/prospeccao/CompanyDetailDialog', () => ({ CompanyDetailDialog: () => null }));
vi.mock('@/components/prospeccao/DiscardProspectDialog', () => ({ DiscardProspectDialog: () => null }));
vi.mock('@/components/prospeccao/receita/ColocarParaAbordarDialog', () => ({
  ColocarParaAbordarDialog: (p: { aberta: boolean }) => (p.aberta ? <div>Qualificação aberta</div> : null),
}));
vi.mock('@/components/prospeccao/receita/DecisaoNaBaseDialog', () => ({ DecisaoNaBaseDialog: () => null }));
vi.mock('@/components/prospeccao/empresa/AntesDoPulseDialog', () => ({ AntesDoPulseDialog: () => null }));

const VAZIA = { texto: '', fonte: '' };
const CHEIA = { texto: 'Verba de 80 mil', fonte: 'Reunião de 04/12' };
const form = (extra: Partial<FormularioDaQualificada> = {}): FormularioDaQualificada => ({
  servicoId: 's-lei', ownerId: 'emp-1', nome: '', budget: CHEIA, timing: { texto: 'Janeiro', fonte: 'E-mail' }, ...extra,
});

/** Abre um menu do Radix pelo teclado (o jsdom não tem PointerEvent completo). */
const abrirMenu = (nome: RegExp | string) => fireEvent.keyDown(screen.getByRole('button', { name: nome }), { key: 'Enter' });

beforeEach(() => {
  estado.pode = true;
  estado.cliente = null;
  estado.extensoes = [];
  estado.rpc.mockReset();
  estado.abrir.mockReset();
  estado.mover.mockReset();
  estado.consulta = {};
});

describe('regras (lib)', () => {
  it('Cenário 4: "Abrir Oportunidade" só com serviço, responsável e B e T com texto e fonte', () => {
    expect(formularioCompleto(form())).toBe(true);
    expect(formularioCompleto(form({ servicoId: '' }))).toBe(false);
    expect(formularioCompleto(form({ ownerId: '' }))).toBe(false);
    expect(formularioCompleto(form({ budget: { texto: 'Verba', fonte: '   ' } }))).toBe(false);
    expect(formularioCompleto(form({ timing: VAZIA }))).toBe(false);
    expect(evidenciaCompleta({ texto: ' ', fonte: 'x' })).toBe(false);
  });

  it('Decisão 6: o nome da extensão vem do projeto, até 200 caracteres', () => {
    expect(nomeDaExtensao('Portal')).toBe('Extensão — Portal');
    expect(nomeDaExtensao('x'.repeat(300))).toHaveLength(200);
  });

  it('Cenário 8: só projeto de cliente, faturável, fora de produto, em andamento abre extensão', () => {
    const base = { client_id: 'c1', is_billable: true, is_internal_product: false, cancelled_at: null };
    expect(projetoAbreExtensao({ ...base, portfolio_stage: 'planning' })).toBe(true);
    expect(projetoAbreExtensao({ ...base, portfolio_stage: 'value_delivery' })).toBe(true);
    expect(projetoAbreExtensao({ ...base, portfolio_stage: 'learning_case' })).toBe(true);
    expect(projetoAbreExtensao({ ...base, portfolio_stage: 'completed' })).toBe(false);
    expect(projetoAbreExtensao({ ...base, portfolio_stage: 'value_delivery', cancelled_at: '2026-12-01' })).toBe(false);
    expect(projetoAbreExtensao({ ...base, portfolio_stage: 'value_delivery', client_id: null })).toBe(false);
    expect(projetoAbreExtensao({ ...base, portfolio_stage: 'value_delivery', is_billable: false })).toBe(false);
    expect(projetoAbreExtensao({ ...base, portfolio_stage: 'value_delivery', is_internal_product: true })).toBe(false);
  });

  it('Cenário 5: o serviço do projeto só vale se dá para escolher; sem ele, o de maior fit', () => {
    const opcoes = [{ id: 's-lei' }, { id: 's-velho', desativado: true }];
    expect(servicoQueDaParaEscolher('s-lei', opcoes)).toBe('s-lei');
    expect(servicoQueDaParaEscolher('s-velho', opcoes)).toBe('');
    expect(servicoQueDaParaEscolher('nao-existe', opcoes)).toBe('');
    expect(servicoQueDaParaEscolher(null, opcoes)).toBe('');
    expect(servicoSugeridoDoCliente('s-lei', 's-fit')).toBe('s-lei');
    expect(servicoSugeridoDoCliente('', 's-fit')).toBe('s-fit');
  });

  it('as duas portas chamam a função certa, com o texto aparado e o nome vazio como nulo', () => {
    const empresa = parametrosDaQualificada({ porta: { tipo: TipoDaPorta.EMPRESA, companyId: 'c1' }, formulario: form({ nome: '  ' }) });
    expect(empresa.funcao).toBe('abrir_oportunidade_do_cliente');
    expect(empresa.args).toMatchObject({ p_company_id: 'c1', p_service_id: 's-lei', p_owner_id: 'emp-1', p_titulo: null,
      p_budget_texto: 'Verba de 80 mil', p_budget_fonte: 'Reunião de 04/12', p_timing_texto: 'Janeiro', p_timing_fonte: 'E-mail' });
    const projeto = parametrosDaQualificada({ porta: { tipo: TipoDaPorta.PROJETO, projectId: 'pr1' }, formulario: form({ nome: ' Extensão — Portal ' }) });
    expect(projeto.funcao).toBe('abrir_extensao_do_projeto');
    expect(projeto.args).toMatchObject({ p_project_id: 'pr1', p_titulo: 'Extensão — Portal' });
  });
});

describe('serviço', () => {
  it('cliente_da_empresa: a linha vira a relação; sem linha, a empresa não é cliente', async () => {
    estado.rpc.mockResolvedValueOnce({ data: [{ relacao: 'cliente_ativo', projeto_id: 'pr1', projeto_nome: 'Portal', servico_id: 's-lei', fonte: 'Cliente ativo, projeto Portal' }], error: null });
    await expect(fetchClienteDaEmpresa('c1')).resolves.toEqual({
      relacao: 'cliente_ativo', projetoId: 'pr1', projetoNome: 'Portal', servicoId: 's-lei', fonte: 'Cliente ativo, projeto Portal',
    });
    expect(estado.rpc).toHaveBeenCalledWith('cliente_da_empresa', { p_company_id: 'c1' });
    estado.rpc.mockResolvedValueOnce({ data: [], error: null });
    await expect(fetchClienteDaEmpresa('c2')).resolves.toBeNull();
  });

  it('abrir devolve o id; a recusa do banco sobe', async () => {
    estado.rpc.mockResolvedValueOnce({ data: 'novo-id', error: null });
    await expect(abrirOportunidadeQualificada({ porta: { tipo: TipoDaPorta.EMPRESA, companyId: 'c1' }, formulario: form() })).resolves.toBe('novo-id');
    expect(estado.rpc.mock.calls[0][0]).toBe('abrir_oportunidade_do_cliente');
    const recusa = { code: 'PU001', message: 'A empresa ainda não é cliente' };
    estado.rpc.mockResolvedValueOnce({ data: null, error: recusa });
    await expect(abrirOportunidadeQualificada({ porta: { tipo: TipoDaPorta.PROJETO, projectId: 'pr1' }, formulario: form() })).rejects.toBe(recusa);
  });

  it('Cenário 7: as extensões do projeto deixam de fora Ganho e Perda', async () => {
    await expect(fetchExtensoesDoProjeto('pr1')).resolves.toEqual([{ id: 'x1' }]);
    expect(estado.consulta.eq).toEqual(['extensao_do_projeto_id', 'pr1']);
    const [coluna, op, valores] = estado.consulta.not as string[];
    expect([coluna, op]).toEqual(['stage', 'in']);
    ['ganho', 'descartado', 'sem_resposta'].forEach((etapa) => expect(valores).toContain(etapa));
  });
});

describe('Nova Oportunidade do cliente', () => {
  it('Cenário 1: oferece "Do zero" e "Já qualificada"', () => {
    const doZero = vi.fn();
    const qualificada = vi.fn();
    render(<NovaOportunidadeDoCliente onDoZero={doZero} onQualificada={qualificada} />);
    abrirMenu(/Nova Oportunidade/);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Do zero' }));
    expect(doZero).toHaveBeenCalled();
    abrirMenu(/Nova Oportunidade/);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Já qualificada' }));
    expect(qualificada).toHaveBeenCalled();
  });

  it('sem "Do zero", só "Já qualificada"', () => {
    render(<NovaOportunidadeDoCliente onQualificada={vi.fn()} secundaria />);
    abrirMenu(/Nova Oportunidade/);
    expect(screen.queryByRole('menuitem', { name: 'Do zero' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Já qualificada' })).toBeTruthy();
  });
});

function abrirDialogo(extra: Partial<PropsDaOportunidadeQualificada> = {}) {
  return render(
    <OportunidadeQualificadaDialog
      porta={{ tipo: TipoDaPorta.EMPRESA, companyId: 'c1' }}
      titulo="Prumo"
      inicial={{ servicoId: 's-lei', ownerId: 'emp-1', nome: '' }}
      aberta
      onAbertaChange={vi.fn()}
      {...extra}
    />,
  );
}

function preencher(dialogo: HTMLElement, letra: string, texto: string, fonte: string) {
  const grupo = within(dialogo).getByRole('group', { name: letra });
  fireEvent.change(within(grupo).getByLabelText('O que sabemos'), { target: { value: texto } });
  fireEvent.change(within(grupo).getByLabelText('Fonte'), { target: { value: fonte } });
}

describe('formulário da Oportunidade qualificada', () => {
  it('Cenários 3 e 4: desabilitado até B e T terem texto e fonte; confirma com o formulário', () => {
    abrirDialogo();
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).getByRole('heading', { name: 'Oportunidade qualificada' })).toBeTruthy();
    expect(within(dialogo).getByText('Prumo')).toBeTruthy();
    const abrir = within(dialogo).getByRole('button', { name: 'Abrir Oportunidade' });
    expect(abrir).toHaveProperty('disabled', true);
    preencher(dialogo, 'Budget', 'Verba de 80 mil', 'Reunião de 04/12');
    expect(abrir).toHaveProperty('disabled', true);
    preencher(dialogo, 'Timing', 'Janeiro', '');
    expect(abrir).toHaveProperty('disabled', true);
    preencher(dialogo, 'Timing', 'Janeiro', 'E-mail de 05/12');
    expect(abrir).toHaveProperty('disabled', false);
    fireEvent.click(abrir);
    expect(estado.abrir).toHaveBeenCalledWith(
      {
        porta: { tipo: TipoDaPorta.EMPRESA, companyId: 'c1' },
        formulario: { servicoId: 's-lei', ownerId: 'emp-1', nome: '', budget: { texto: 'Verba de 80 mil', fonte: 'Reunião de 04/12' }, timing: { texto: 'Janeiro', fonte: 'E-mail de 05/12' } },
      },
      expect.anything(),
    );
  });

  it('Cenário 4: sem serviço, continua desabilitado', () => {
    abrirDialogo({ inicial: { servicoId: '', ownerId: 'emp-1', nome: '' } });
    const dialogo = screen.getByRole('dialog');
    preencher(dialogo, 'Budget', 'a', 'b');
    preencher(dialogo, 'Timing', 'c', 'd');
    expect(within(dialogo).getByRole('button', { name: 'Abrir Oportunidade' })).toHaveProperty('disabled', true);
  });

  it('Cenário 6: no projeto, vem o nome da extensão e o GP como responsável, mesmo sem editar o Comercial', () => {
    abrirDialogo({ porta: { tipo: TipoDaPorta.PROJETO, projectId: 'pr1' }, titulo: 'Portal', inicial: { servicoId: 's-lei', ownerId: 'gp-1', nome: 'Extensão — Portal' } });
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).getByLabelText('Nome da Oportunidade')).toHaveProperty('value', 'Extensão — Portal');
    expect(within(dialogo).getByText('Gabriela GP')).toBeTruthy();
    expect(within(dialogo).getByText('Fomento › Lei do Bem')).toBeTruthy();
  });

  it('não tem texto explicativo: só os rótulos dos campos', () => {
    abrirDialogo();
    const textos = Array.from(screen.getByRole('dialog').querySelectorAll('p')).map((p) => p.textContent);
    expect(textos).toEqual(['Prumo']);
  });
});

function pagina(extra: Partial<EmpresaDaPagina> = {}): EmpresaDaPagina {
  return {
    ficha: { data: { relacao: null } },
    empresaDoPulse: { id: 'c1', name: 'Prumo' },
    linha: null,
    fase: 'cliente',
    ativa: null,
    ...extra,
  } as unknown as EmpresaDaPagina;
}
const EMPRESA = { cnpj: '12345678000199', razao_social: 'Prumo Ltda', nome_fantasia: 'Prumo' } as unknown as EmpresaDaFicha;
const ATIVA = { id: 'op-1', stage: 'reuniao' } as unknown as ProspectWithCompany;

function renderAcoes(p: EmpresaDaPagina) {
  return render(<MemoryRouter><AcoesDaEmpresa pagina={p} empresa={EMPRESA} /></MemoryRouter>);
}

describe('página da empresa', () => {
  it('Cenário 1: cliente sem Oportunidade em andamento escolhe "Do zero" (Qualificação) ou "Já qualificada"', () => {
    estado.cliente = { relacao: 'cliente_ativo', fonte: 'Cliente ativo, projeto Portal', servicoId: 's-lei' };
    renderAcoes(pagina());
    abrirMenu(/Nova Oportunidade/);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Do zero' }));
    expect(screen.getByText('Qualificação aberta')).toBeTruthy();
    abrirMenu(/Nova Oportunidade/);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Já qualificada' }));
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).getByText('Fomento › Lei do Bem')).toBeTruthy();
    expect(within(dialogo).getByText('Carla Comercial')).toBeTruthy();
  });

  it('Cenário 1: com Oportunidade em andamento, "Abrir Oportunidade" fica e "Nova Oportunidade" vem ao lado, só "Já qualificada"', () => {
    estado.cliente = { relacao: 'ja_foi_cliente', fonte: 'Já foi cliente, projeto Portal', servicoId: null };
    renderAcoes(pagina({ fase: 'andamento', ativa: ATIVA } as Partial<EmpresaDaPagina>));
    expect(screen.getByRole('button', { name: 'Abrir Oportunidade' })).toBeTruthy();
    abrirMenu(/Nova Oportunidade/);
    expect(screen.queryByRole('menuitem', { name: 'Do zero' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Já qualificada' })).toBeTruthy();
  });

  it('cliente em Qualificação: "Criar Oportunidade" e, ao lado, "Nova Oportunidade"', () => {
    estado.cliente = { relacao: 'cliente_ativo', fonte: 'Cliente ativo, projeto Portal', servicoId: null };
    renderAcoes(pagina({ fase: 'qualificacao', ativa: ATIVA } as Partial<EmpresaDaPagina>));
    expect(screen.getByRole('button', { name: /Criar Oportunidade/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Nova Oportunidade/ })).toBeTruthy();
  });

  it('a fase Cliente da Base basta, mesmo sem a resposta da função do banco', () => {
    renderAcoes(pagina());
    abrirMenu(/Nova Oportunidade/);
    expect(screen.getByRole('menuitem', { name: 'Do zero' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Já qualificada' })).toBeTruthy();
  });

  it('Cenário 2: empresa que não é cliente segue para a Qualificação, sem "Já qualificada"', () => {
    renderAcoes(pagina({ fase: 'cadastrada' } as Partial<EmpresaDaPagina>));
    expect(screen.getByRole('button', { name: 'Mover para qualificação' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Nova Oportunidade/ })).toBeNull();
  });

  it('Cenário 11: sem "Editar empresas e oportunidades", só "Abrir Oportunidade"', () => {
    estado.pode = false;
    estado.cliente = { relacao: 'cliente_ativo', fonte: 'Cliente ativo, projeto Portal', servicoId: null };
    renderAcoes(pagina({ fase: 'andamento', ativa: ATIVA } as Partial<EmpresaDaPagina>));
    expect(screen.getByRole('button', { name: 'Abrir Oportunidade' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Nova Oportunidade/ })).toBeNull();
  });
});

const PROJETO = {
  id: 'pr1', name: 'Portal', manager_id: 'gp-1', service_line: 's-lei', client_id: 'cl1',
  is_billable: true, is_internal_product: false, portfolio_stage: 'value_delivery', cancelled_at: null,
};

describe('projeto', () => {
  it('Cenário 6: o GP vê "Nova Oportunidade", que abre a extensão com o nome, o serviço e ele como responsável', () => {
    render(<NovaOportunidadeDoProjeto projeto={PROJETO} podeGerir />);
    fireEvent.click(screen.getByRole('button', { name: /Nova Oportunidade/ }));
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).getByText('Portal')).toBeTruthy();
    expect(within(dialogo).getByLabelText('Nome da Oportunidade')).toHaveProperty('value', 'Extensão — Portal');
    expect(within(dialogo).getByText('Fomento › Lei do Bem')).toBeTruthy();
    expect(within(dialogo).getByText('Gabriela GP')).toBeTruthy();
  });

  it('Cenários 8 e 11: concluído, cancelado, interno, produto ou quem não gere: sem a ação', () => {
    const casos = [
      { ...PROJETO, portfolio_stage: 'completed' },
      { ...PROJETO, cancelled_at: '2026-12-01T12:00:00Z' },
      { ...PROJETO, client_id: null },
      { ...PROJETO, is_internal_product: true },
    ];
    casos.forEach((projeto) => {
      const { unmount } = render(<NovaOportunidadeDoProjeto projeto={projeto} podeGerir />);
      expect(screen.queryByRole('button', { name: /Nova Oportunidade/ })).toBeNull();
      unmount();
    });
    render(<NovaOportunidadeDoProjeto projeto={PROJETO} podeGerir={false} />);
    expect(screen.queryByRole('button', { name: /Nova Oportunidade/ })).toBeNull();
  });

  it('Decisão 6: serviço do projeto desativado não vem sugerido', () => {
    render(<NovaOportunidadeDoProjeto projeto={{ ...PROJETO, service_line: 's-velho' }} podeGerir />);
    fireEvent.click(screen.getByRole('button', { name: /Nova Oportunidade/ }));
    expect(within(screen.getByRole('dialog')).queryByText(/Antigo/)).toBeNull();
  });

  it('Cenário 7: o projeto mostra as extensões abertas, com a etapa e o link para a ficha', () => {
    estado.extensoes = [{ id: 'ext-1', stage: 'qualificado', title: 'Extensão — Portal', service_id: 's-lei', owner_id: 'gp-1' }];
    render(<MemoryRouter><ExtensoesDoProjeto projectId="pr1" /></MemoryRouter>);
    const link = screen.getByRole('link', { name: 'Extensão — Portal' });
    expect(link.getAttribute('href')).toBe('/comercial/oportunidades?oportunidade=ext-1');
    expect(screen.getByText('Oportunidade qualificada · Fomento › Lei do Bem')).toBeTruthy();
  });

  it('Cenário 7: sem extensão aberta, o bloco não aparece', () => {
    const { container } = render(<MemoryRouter><ExtensoesDoProjeto projectId="pr1" /></MemoryRouter>);
    expect(container.textContent).toBe('');
  });
});
