import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { format } from 'date-fns';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BlocoDeRenovacao } from '@/components/projects/detail/encerramento/BlocoDeRenovacao';
import { EntregaveisDeEncerramento } from '@/components/projects/detail/encerramento/EntregaveisDeEncerramento';
import { AcoesDeEncerramento, AcoesDeEncerramentoDoProjeto } from '@/components/projects/detail/encerramento/AcoesDeEncerramento';
import { EncerramentoNaVisaoGeral } from '@/components/projects/detail/encerramento/EncerramentoNaVisaoGeral';
import { ProjectHeader } from '@/components/projects/detail/ProjectHeader';
import {
  DecisaoDeRenovacao,
  OrigemDoArquivo,
  TipoDeEntregavel,
  type DecisaoDoProjeto,
  type EncerramentoDoProjeto,
  type EntregavelFeito,
} from '@/types/encerramento';
import type { ProjectWithRelations } from '@/types/project';
import type { PortfolioDaLinha } from '@/lib/catalogo.constants';

/**
 * US-0043 — telas do encerramento: o bloco da renovação, os entregáveis, "Concluir projeto" e
 * "Reabrir projeto" por capacidade, e as quatro fases do cabeçalho.
 */

const mutacoes = vi.hoisted(() => ({
  decidir: vi.fn(),
  desfazer: vi.fn(),
  confirmar: vi.fn(),
  enviar: vi.fn(),
  concluir: vi.fn(),
  reabrir: vi.fn(),
}));

const estado = vi.hoisted(() => ({
  capacidades: [] as string[],
  encerramento: { decisao: null, entregaveis: [] } as EncerramentoDoProjeto,
  linha: 'projetos' as PortfolioDaLinha | null,
  /** Prazo da regra de renovação (US-0098); indefinido = o padrão da linha. */
  prazo: undefined as number | null | undefined,
  okrs: [] as { key_results: unknown[] }[],
}));

const mutacao = (fn: ReturnType<typeof vi.fn>) => ({ mutateAsync: fn, mutate: fn, isPending: false });

vi.mock('@/hooks/useEncerramento', async () => {
  const { entraNaRenovacao, entraNoEncerramentoComRenovacao, oQueFaltaParaConcluir, segueALinhaProjetos } = await vi.importActual<
    typeof import('@/lib/encerramento')
  >('@/lib/encerramento');
  return {
    useDecidirRenovacao: () => mutacao(mutacoes.decidir),
    useDesfazerDecisao: () => mutacao(mutacoes.desfazer),
    useConfirmarResultados: () => mutacao(mutacoes.confirmar),
    useEnviarEntregavel: () => mutacao(mutacoes.enviar),
    useConcluirProjeto: () => mutacao(mutacoes.concluir),
    useReabrirProjeto: () => mutacao(mutacoes.reabrir),
    useSituacaoDoEncerramento: (projeto: Parameters<typeof entraNoEncerramentoComRenovacao>[0]) => {
      const entra = entraNoEncerramentoComRenovacao(projeto, estado.linha);
      const padrao = segueALinhaProjetos(estado.linha) ? 45 : null;
      const prazoDaRenovacao = estado.prazo === undefined ? padrao : estado.prazo;
      return {
        portfolioDaLinha: estado.linha,
        prazoDaRenovacao,
        encerramento: estado.encerramento,
        isLoading: false,
        entra,
        entraNaRenovacao: entraNaRenovacao(projeto, prazoDaRenovacao),
        faltam: oQueFaltaParaConcluir(entra, estado.encerramento.entregaveis),
      };
    },
  };
});

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    employee: { id: 'emp-gp', tenant_id: 'tenant-1' },
    can: (key: string) => estado.capacidades.includes(key),
  }),
}));

vi.mock('@/hooks/useEmployeeDirectory', () => ({
  useEmployeeDirectoryMap: () => ({ byId: new Map([['emp-gp', { id: 'emp-gp', nome: 'Carla Souza' }]]) }),
}));

vi.mock('@/hooks/useProjectOKRs', () => ({
  useProjectOKRs: () => ({ data: estado.okrs }),
}));

const prontidao = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useProjectPlanningReadiness', () => ({
  useProjectPlanningReadiness: () => ({ checkCompletionReadiness: prontidao }),
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => <div role="tooltip">{children}</div>,
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/catalogo/ServicoDoProjeto', () => ({ ServicoDoProjeto: () => null }));
vi.mock('react-router-dom', () => ({ Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }));

const HOJE = format(new Date(), 'yyyy-MM-dd');
const addDias = (n: number) => format(new Date(Date.now() + n * 86_400_000), 'yyyy-MM-dd');

const decisao = (tipo: DecisaoDeRenovacao): DecisaoDoProjeto => ({
  projectId: 'p1',
  decisao: tipo,
  prospectId: tipo === DecisaoDeRenovacao.RENOVACAO ? 'pr1' : null,
  decididaEm: '2026-11-20T15:00:00Z',
  decididaPor: 'emp-gp',
});

const entregavel = (tipo: TipoDeEntregavel, extra: Partial<EntregavelFeito> = {}): EntregavelFeito => ({
  projectId: 'p1',
  tipo,
  feitoEm: '2026-12-01T15:00:00Z',
  feitoPor: 'emp-gp',
  arquivoNome: null,
  arquivoOrigem: null,
  arquivoUrl: null,
  projectFileId: null,
  ...extra,
});

function projeto(extra: Partial<ProjectWithRelations> = {}): ProjectWithRelations {
  return {
    id: 'p1',
    name: 'Portal do Cliente',
    client_id: 'c1',
    manager_id: 'emp-gp',
    start_date: '2026-01-05',
    end_date: addDias(10),
    completed_date: null,
    is_continuous: false,
    is_billable: true,
    is_internal_product: false,
    portfolio_stage: 'value_delivery',
    service_line: 'svc-1',
    created_at: '2026-01-02T12:00:00Z',
    ...extra,
  } as ProjectWithRelations;
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.values(mutacoes).forEach((fn) => fn.mockResolvedValue(undefined));
  prontidao.mockResolvedValue({ ready: true, missing: [], warnings: [] });
  estado.capacidades = ['projeto:editar'];
  estado.encerramento = { decisao: null, entregaveis: [] };
  estado.linha = 'projetos';
  estado.prazo = undefined;
  estado.okrs = [{ key_results: [{}] }];
});

describe('cenário 1: o cabeçalho tem quatro fases', () => {
  it('Planejamento → Entrega de Valor → Encerramento → Concluído, com a fase antiga como Encerramento', () => {
    render(<ProjectHeader project={projeto({ portfolio_stage: 'learning_case', end_date: addDias(200) })} />);
    const fases = within(screen.getByRole('list', { name: 'Fases do projeto' })).getAllByRole('listitem');
    expect(fases.map((f) => f.textContent)).toEqual(['Planejamento', 'Entrega de Valor', 'Encerramento', 'Concluído']);
    expect(screen.getByText('Encerramento')).toHaveAttribute('aria-current', 'step');
  });

  it('a 20 dias do fim está em Encerramento; antes, em Entrega de Valor', () => {
    const { rerender } = render(<ProjectHeader project={projeto({ end_date: addDias(30) })} />);
    expect(screen.getByText('Entrega de Valor')).toHaveAttribute('aria-current', 'step');
    rerender(<ProjectHeader project={projeto({ end_date: addDias(20) })} />);
    expect(screen.getByText('Encerramento')).toHaveAttribute('aria-current', 'step');
  });
});

describe('bloco da renovação (cenários 2 a 6a)', () => {
  const bloco = (extra: Partial<Parameters<typeof BlocoDeRenovacao>[0]> = {}) =>
    render(<BlocoDeRenovacao projectId="p1" decisao={null} quemDecidiu={null} podeDecidir podeDesfazer={false} {...extra} />);

  it('quem decide vê a pergunta e as duas opções', () => {
    bloco();
    expect(screen.getByText('Este projeto vai ter continuidade?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir Oportunidade de renovação' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar que encerra' })).toBeInTheDocument();
  });

  it('abrir a Oportunidade pede confirmação e grava a decisão de renovação', async () => {
    bloco();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Oportunidade de renovação' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir Oportunidade' }));
    await waitFor(() => expect(mutacoes.decidir).toHaveBeenCalledWith(DecisaoDeRenovacao.RENOVACAO));
  });

  it('confirmar que encerra pede confirmação e grava a decisão de encerrar', async () => {
    bloco();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar que encerra' }));
    const dialogo = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar que encerra' }));
    await waitFor(() => expect(mutacoes.decidir).toHaveBeenCalledWith(DecisaoDeRenovacao.ENCERRA));
  });

  it('decidida, vira o aviso com a data e quem decidiu, sem as opções', () => {
    bloco({ decisao: decisao(DecisaoDeRenovacao.RENOVACAO), quemDecidiu: 'Carla Souza' });
    expect(screen.getByText('Oportunidade de renovação aberta')).toBeInTheDocument();
    expect(screen.getByText('Em 20/11/2026, por Carla Souza')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir Oportunidade de renovação' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer decisão' })).not.toBeInTheDocument();
  });

  it('quem não é GP nem admin vê o aviso da decisão, sem botões', () => {
    bloco({ decisao: decisao(DecisaoDeRenovacao.ENCERRA), quemDecidiu: 'Carla Souza', podeDecidir: false });
    expect(screen.getByText('Encerramento confirmado')).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('o admin vê "Desfazer decisão", vermelho, com confirmação', async () => {
    bloco({ decisao: decisao(DecisaoDeRenovacao.ENCERRA), quemDecidiu: 'Carla Souza', podeDesfazer: true });
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer decisão' }));
    const confirmar = await screen.findByRole('button', { name: 'Desfazer' });
    expect(confirmar.className).toContain('bg-destructive');
    fireEvent.click(confirmar);
    await waitFor(() => expect(mutacoes.desfazer).toHaveBeenCalled());
  });
});

describe('entregáveis de encerramento (cenários 7 a 9)', () => {
  const lista = (extra: Partial<Parameters<typeof EntregaveisDeEncerramento>[0]> = {}) =>
    render(
      <EntregaveisDeEncerramento
        projectId="p1"
        prazo="2027-01-07"
        entregaveis={[]}
        nomeDe={(id) => (id === 'emp-gp' ? 'Carla Souza' : null)}
        faltaResultadoChave={false}
        podeEditar
        onAbrirObjetivos={vi.fn()}
        {...extra}
      />,
    );

  it('mostra "N de 3", o prazo e os três entregáveis', () => {
    lista({ entregaveis: [entregavel(TipoDeEntregavel.RESULTADOS)] });
    expect(screen.getByText('Entregáveis de encerramento · 1 de 3')).toBeInTheDocument();
    expect(screen.getByText('Até 07/01/2027')).toBeInTheDocument();
    ['Apresentação dos resultados (OKRs) ao cliente', 'Value book do projeto', 'Case interno do projeto'].forEach((nome) =>
      expect(screen.getByText(nome)).toBeInTheDocument(),
    );
  });

  it('confirmar os resultados não pede lançamento: confirma e mostra quem e quando', async () => {
    const { rerender } = render(
      <EntregaveisDeEncerramento projectId="p1" prazo="2027-01-07" entregaveis={[]} nomeDe={() => 'Carla Souza'} faltaResultadoChave={false} podeEditar onAbrirObjetivos={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar resultados' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(mutacoes.confirmar).toHaveBeenCalled());
    rerender(
      <EntregaveisDeEncerramento projectId="p1" prazo="2027-01-07" entregaveis={[entregavel(TipoDeEntregavel.RESULTADOS)]} nomeDe={() => 'Carla Souza'} faltaResultadoChave={false} podeEditar onAbrirObjetivos={vi.fn()} />,
    );
    expect(screen.getByText('Confirmado por Carla Souza em 01/12/2026')).toBeInTheDocument();
  });

  it('o atalho abre a aba Objetivos', () => {
    const abrir = vi.fn();
    lista({ onAbrirObjetivos: abrir });
    fireEvent.click(screen.getByRole('button', { name: 'Objetivos' }));
    expect(abrir).toHaveBeenCalled();
  });

  it('projeto novo sem resultado-chave: pede o cadastro e não deixa confirmar (cenário 8a)', () => {
    lista({ faltaResultadoChave: true });
    expect(screen.getByText('Cadastre os resultados-chave do projeto')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirmar resultados' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Objetivos' })).toBeInTheDocument();
  });

  it('enviar o value book manda o arquivo pelo próprio entregável', () => {
    lista();
    const arquivo = new File(['x'], 'value-book.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Arquivo do value book do projeto'), { target: { files: [arquivo] } });
    expect(mutacoes.enviar).toHaveBeenCalledWith({ tipo: TipoDeEntregavel.VALUE_BOOK, arquivo });
  });

  it('pronto, mostra o arquivo, quem enviou e quando, e oferece trocar', () => {
    lista({
      entregaveis: [
        entregavel(TipoDeEntregavel.CASE, {
          arquivoNome: 'case-portal.docx',
          arquivoOrigem: OrigemDoArquivo.ONEDRIVE,
          arquivoUrl: 'https://onedrive.test/case',
        }),
      ],
    });
    expect(screen.getByRole('link', { name: /case-portal\.docx/ })).toHaveAttribute('href', 'https://onedrive.test/case');
    expect(screen.getByText(/Enviado por Carla Souza em 01\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trocar arquivo' })).toBeInTheDocument();
  });

  it('quem não gere o projeto vê os entregáveis sem botões', () => {
    lista({ podeEditar: false });
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

describe('"Concluir projeto" (cenários 11 e 12)', () => {
  const acoes = (extra: Partial<Parameters<typeof AcoesDeEncerramento>[0]> = {}) =>
    render(
      <AcoesDeEncerramento projectId="p1" projectName="Portal do Cliente" startDate="2026-01-05" podeConcluir faltam={[]} podeReabrir={false} {...extra} />,
    );

  it('com entregável faltando, fica desabilitado com o aviso do que falta', () => {
    acoes({ faltam: ['Value book do projeto', 'Case interno do projeto'] });
    const botao = screen.getByRole('button', { name: 'Concluir projeto' });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAccessibleDescription('Para concluir, falta: Value book do projeto, Case interno do projeto.');
  });

  it('com os três, abre a confirmação com o calendário em hoje, entre o início e hoje', async () => {
    acoes();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir projeto' }));
    const campo = await screen.findByLabelText('Data de conclusão');
    expect(campo).toHaveAttribute('type', 'date');
    expect(campo).toHaveValue(HOJE);
    expect(campo).toHaveAttribute('min', '2026-01-05');
    expect(campo).toHaveAttribute('max', HOJE);
  });

  it('conclui com a data escolhida, diferente da data de fim', async () => {
    acoes();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir projeto' }));
    fireEvent.change(await screen.findByLabelText('Data de conclusão'), { target: { value: '2026-11-15' } });
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Concluir projeto' }));
    await waitFor(() => expect(mutacoes.concluir).toHaveBeenCalledWith('2026-11-15'));
  });

  it('data futura ou anterior ao início não deixa confirmar', async () => {
    acoes();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir projeto' }));
    const campo = await screen.findByLabelText('Data de conclusão');
    const confirmar = within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Concluir projeto' });
    fireEvent.change(campo, { target: { value: addDias(2) } });
    expect(screen.getByText('A data de conclusão não pode ser futura.')).toBeInTheDocument();
    expect(confirmar).toBeDisabled();
    fireEvent.change(campo, { target: { value: '2025-12-31' } });
    expect(screen.getByText('A data de conclusão não pode ser anterior ao início do projeto.')).toBeInTheDocument();
    expect(confirmar).toBeDisabled();
  });

  it('cronograma pendente aparece na confirmação e trava; pagamento pendente só avisa', async () => {
    prontidao.mockResolvedValue({ ready: false, missing: ['Cronograma cadastrado'], warnings: ['1 de 3 pagamentos ainda não recebidos'] });
    acoes();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir projeto' }));
    expect(await screen.findByText('Falta: Cronograma cadastrado')).toBeInTheDocument();
    expect(screen.getByText('1 de 3 pagamentos ainda não recebidos')).toBeInTheDocument();
    expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Concluir projeto' })).toBeDisabled();
  });
});

describe('"Concluir" e "Reabrir" por capacidade (cenários 11 e 14)', () => {
  it('GP do projeto em andamento vê "Concluir projeto"; projeto da linha Projetos sem entregáveis fica travado', () => {
    render(<AcoesDeEncerramentoDoProjeto project={projeto()} podeGerir />);
    expect(screen.getByRole('button', { name: 'Concluir projeto' })).toBeDisabled();
  });

  it('sem linha no catálogo segue a linha Projetos: sem entregáveis, concluir fica travado', () => {
    estado.linha = null;
    render(<AcoesDeEncerramentoDoProjeto project={projeto()} podeGerir />);
    expect(screen.getByRole('button', { name: 'Concluir projeto' })).toBeDisabled();
  });

  it('contínuo e interno: sem entregáveis, concluir fica liberado (o arrasto não conclui mais)', () => {
    const { rerender } = render(<AcoesDeEncerramentoDoProjeto project={projeto({ is_continuous: true })} podeGerir />);
    expect(screen.getByRole('button', { name: 'Concluir projeto' })).toBeEnabled();
    rerender(<AcoesDeEncerramentoDoProjeto project={projeto({ is_billable: false })} podeGerir />);
    expect(screen.getByRole('button', { name: 'Concluir projeto' })).toBeEnabled();
  });

  it('Governo ou Fomento: concluir não pede entregável', () => {
    estado.linha = 'governo';
    render(<AcoesDeEncerramentoDoProjeto project={projeto()} podeGerir />);
    expect(screen.getByRole('button', { name: 'Concluir projeto' })).toBeEnabled();
  });

  it('com os três entregáveis, "Concluir projeto" fica liberado', () => {
    estado.encerramento = {
      decisao: null,
      entregaveis: [TipoDeEntregavel.RESULTADOS, TipoDeEntregavel.VALUE_BOOK, TipoDeEntregavel.CASE].map((t) => entregavel(t)),
    };
    render(<AcoesDeEncerramentoDoProjeto project={projeto()} podeGerir />);
    expect(screen.getByRole('button', { name: 'Concluir projeto' })).toBeEnabled();
  });

  it('quem não gere o projeto, ou projeto em planejamento, não vê "Concluir projeto"', () => {
    const { rerender } = render(<AcoesDeEncerramentoDoProjeto project={projeto()} podeGerir={false} />);
    expect(screen.queryByRole('button', { name: 'Concluir projeto' })).not.toBeInTheDocument();
    rerender(<AcoesDeEncerramentoDoProjeto project={projeto({ portfolio_stage: 'planning' })} podeGerir />);
    expect(screen.queryByRole('button', { name: 'Concluir projeto' })).not.toBeInTheDocument();
  });

  it('projeto concluído: o admin vê "Reabrir projeto"; o GP não', async () => {
    const concluido = projeto({ portfolio_stage: 'completed', completed_date: '2026-11-30' });
    const { rerender } = render(<AcoesDeEncerramentoDoProjeto project={concluido} podeGerir />);
    expect(screen.queryByRole('button', { name: 'Reabrir projeto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Concluir projeto' })).not.toBeInTheDocument();

    estado.capacidades = ['projeto:editar', 'projeto:reabrir'];
    rerender(<AcoesDeEncerramentoDoProjeto project={concluido} podeGerir />);
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir projeto' }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).getByText('O projeto volta ao Encerramento, sem a data de conclusão.')).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Reabrir projeto' }));
    await waitFor(() => expect(mutacoes.reabrir).toHaveBeenCalled());
  });

  // US-0095: cancelado é marca; quem volta o cancelado é "Desfazer cancelamento", não o reabrir.
  it('projeto cancelado não se reabre nem se conclui', () => {
    estado.capacidades = ['projeto:reabrir'];
    const { unmount } = render(
      <AcoesDeEncerramentoDoProjeto project={projeto({ portfolio_stage: 'completed', cancelled_at: '2026-11-20T12:00:00Z' })} podeGerir />,
    );
    expect(screen.queryByRole('button', { name: 'Reabrir projeto' })).not.toBeInTheDocument();
    unmount();

    render(<AcoesDeEncerramentoDoProjeto project={projeto({ cancelled_at: '2026-11-20T12:00:00Z' })} podeGerir />);
    expect(screen.queryByRole('button', { name: /Concluir projeto/ })).not.toBeInTheDocument();
  });
});

describe('Visão Geral: renovação e entregáveis por capacidade', () => {
  it('no Encerramento e na janela, o GP vê os dois blocos com as ações', () => {
    render(<EncerramentoNaVisaoGeral project={projeto()} podeGerir />);
    expect(screen.getByRole('button', { name: 'Abrir Oportunidade de renovação' })).toBeInTheDocument();
    expect(screen.getByText('Entregáveis de encerramento · 0 de 3')).toBeInTheDocument();
  });

  it('em Entrega de Valor, na janela dos 45 dias, só a renovação aparece', () => {
    render(<EncerramentoNaVisaoGeral project={projeto({ end_date: addDias(40) })} podeGerir />);
    expect(screen.getByText('Este projeto vai ter continuidade?')).toBeInTheDocument();
    expect(screen.queryByText(/Entregáveis de encerramento/)).not.toBeInTheDocument();
  });

  it('fora da janela, nada aparece', () => {
    render(<EncerramentoNaVisaoGeral project={projeto({ end_date: addDias(60) })} podeGerir />);
    expect(screen.queryByText('Este projeto vai ter continuidade?')).not.toBeInTheDocument();
  });

  it('fora da linha Projetos, contínuo ou interno, nada aparece', () => {
    estado.linha = 'fomento';
    const { rerender } = render(<EncerramentoNaVisaoGeral project={projeto()} podeGerir />);
    expect(screen.queryByText('Este projeto vai ter continuidade?')).not.toBeInTheDocument();
    estado.linha = 'projetos';
    rerender(<EncerramentoNaVisaoGeral project={projeto({ is_continuous: true })} podeGerir />);
    expect(screen.queryByText('Este projeto vai ter continuidade?')).not.toBeInTheDocument();
    rerender(<EncerramentoNaVisaoGeral project={projeto({ is_billable: false })} podeGerir />);
    expect(screen.queryByText('Este projeto vai ter continuidade?')).not.toBeInTheDocument();
  });

  it('quem não gere o projeto vê a decisão e os entregáveis sem botões', () => {
    estado.encerramento = { decisao: decisao(DecisaoDeRenovacao.RENOVACAO), entregaveis: [] };
    render(<EncerramentoNaVisaoGeral project={projeto()} podeGerir={false} />);
    expect(screen.getByText('Oportunidade de renovação aberta')).toBeInTheDocument();
    expect(screen.getByText('Em 20/11/2026, por Carla Souza')).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('o admin vê "Desfazer decisão"; o GP não', () => {
    estado.encerramento = { decisao: decisao(DecisaoDeRenovacao.ENCERRA), entregaveis: [] };
    const { rerender } = render(<EncerramentoNaVisaoGeral project={projeto()} podeGerir />);
    expect(screen.queryByRole('button', { name: 'Desfazer decisão' })).not.toBeInTheDocument();
    estado.capacidades = ['projeto:editar', 'projeto:reabrir'];
    rerender(<EncerramentoNaVisaoGeral project={projeto()} podeGerir />);
    expect(screen.getByRole('button', { name: 'Desfazer decisão' })).toBeInTheDocument();
  });

  it('projeto criado depois de 24/11/2026 sem resultado-chave pede o cadastro (cenário 8a)', () => {
    estado.okrs = [];
    render(<EncerramentoNaVisaoGeral project={projeto({ created_at: '2026-11-25T12:00:00Z' })} podeGerir />);
    expect(screen.getByText('Cadastre os resultados-chave do projeto')).toBeInTheDocument();
  });

  it('projeto antigo sem resultado-chave confirma mesmo assim (cenário 8a)', () => {
    estado.okrs = [];
    render(<EncerramentoNaVisaoGeral project={projeto({ created_at: '2026-06-01T12:00:00Z' })} podeGerir />);
    expect(screen.getByRole('button', { name: 'Confirmar resultados' })).toBeInTheDocument();
  });
});

describe('US-0098: o bloco da renovação segue o prazo da regra da linha ou do serviço', () => {
  const PERGUNTA = 'Este projeto vai ter continuidade?';

  it('serviço com prazo próprio de 90 dias: a 80 dias do fim, a renovação já aparece', () => {
    estado.prazo = 90;
    const { rerender } = render(<EncerramentoNaVisaoGeral project={projeto({ end_date: addDias(80) })} podeGerir />);
    expect(screen.getByText(PERGUNTA)).toBeInTheDocument();
    rerender(<EncerramentoNaVisaoGeral project={projeto({ end_date: addDias(95) })} podeGerir />);
    expect(screen.queryByText(PERGUNTA)).not.toBeInTheDocument();
  });

  it('Fomento ligado com 30 dias: renovação aparece, sem os entregáveis da linha Projetos', () => {
    estado.linha = 'fomento';
    estado.prazo = 30;
    const { rerender } = render(<EncerramentoNaVisaoGeral project={projeto()} podeGerir />);
    expect(screen.getByText(PERGUNTA)).toBeInTheDocument();
    expect(screen.queryByText(/Entregáveis de encerramento/)).not.toBeInTheDocument();
    rerender(<EncerramentoNaVisaoGeral project={projeto({ end_date: addDias(40) })} podeGerir />);
    expect(screen.queryByText(PERGUNTA)).not.toBeInTheDocument();
  });

  it('linha Projetos desligada: some a renovação e os entregáveis continuam', () => {
    estado.prazo = null;
    render(<EncerramentoNaVisaoGeral project={projeto()} podeGerir />);
    expect(screen.queryByText(PERGUNTA)).not.toBeInTheDocument();
    expect(screen.getByText('Entregáveis de encerramento · 0 de 3')).toBeInTheDocument();
  });

  it('decidida, a decisão continua visível mesmo com a regra desligada depois', () => {
    estado.prazo = null;
    estado.encerramento = { decisao: decisao(DecisaoDeRenovacao.RENOVACAO), entregaveis: [] };
    render(<EncerramentoNaVisaoGeral project={projeto()} podeGerir />);
    expect(screen.getByText('Oportunidade de renovação aberta')).toBeInTheDocument();
  });
});
