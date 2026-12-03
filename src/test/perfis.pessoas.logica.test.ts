import { describe, expect, it } from 'vitest';
import {
  excecaoVigente,
  atribuicoesASalvar,
  escolherPerfil,
  excecoesPorPessoa,
  filtrarPessoas,
  formatarPrazoCurto,
  lerAba,
  lerFiltroDePerfil,
  linhaAlterada,
  linkDasPessoasDoPerfil,
  manterSoAsRecusadas,
  naSituacao,
  parametrosDosPerfis,
  perfilNaTela,
  separarResultados,
  textoDoSelo,
  travaDaPessoa,
} from '@/lib/configuracoes/pessoasDosPerfis';
import { AbaDosPerfis, SituacaoDasPessoas, type OverrideWithPerson, type PersonWithRole } from '@/types/accessProfile';

/** US-0075: regras da aba Pessoas, sem tela e sem banco. */

function pessoa(userId: string, nome: string, roleId: string | null, extra: Partial<PersonWithRole> = {}): PersonWithRole {
  return { employeeId: `e-${userId}`, userId, nome, cargo: 'Consultor', status: 'ativo', roleId, convitePendente: false, ...extra };
}

const marina = pessoa('sa', 'Marina Alves', 'admin');
const rafael = pessoa('eu', 'Rafael Costa', 'admin');
const carla = pessoa('carla', 'Carla Souza', 'admin');
const joao = pessoa('joao', 'João Ávila', 'gp');
const semPerfil = pessoa('novo', 'Novo Contratado', null);
const todos = [marina, rafael, carla, joao, semPerfil];
const contexto = { usuarioAtual: 'eu', superAdminId: 'sa' };

describe('aba e filtro na URL', () => {
  it('sem parâmetro, ou com valor estranho, abre em Pessoas', () => {
    expect(lerAba(new URLSearchParams(''))).toBe(AbaDosPerfis.PESSOAS);
    expect(lerAba(new URLSearchParams('aba=qualquer'))).toBe(AbaDosPerfis.PESSOAS);
    expect(lerAba(new URLSearchParams('aba=capacidades'))).toBe(AbaDosPerfis.CAPACIDADES);
  });

  it('o filtro vem de ?perfil=; vazio é "todos"', () => {
    expect(lerFiltroDePerfil(new URLSearchParams('perfil=gp'))).toBe('gp');
    expect(lerFiltroDePerfil(new URLSearchParams('perfil='))).toBeNull();
    expect(lerFiltroDePerfil(new URLSearchParams(''))).toBeNull();
  });

  it('Pessoas não aparece na URL; o filtro só acompanha Pessoas', () => {
    expect(parametrosDosPerfis(AbaDosPerfis.PESSOAS, null).toString()).toBe('');
    expect(parametrosDosPerfis(AbaDosPerfis.PESSOAS, 'gp').toString()).toBe('perfil=gp');
    expect(parametrosDosPerfis(AbaDosPerfis.CAPACIDADES, 'gp').toString()).toBe('aba=capacidades');
  });

  it('o "N pessoas" leva à aba Pessoas filtrada pelo perfil', () => {
    expect(linkDasPessoasDoPerfil('gp')).toBe('?perfil=gp');
  });
});

describe('filtro e busca', () => {
  it('filtra pelo perfil gravado', () => {
    expect(filtrarPessoas(todos, '', 'admin').map((p) => p.userId)).toEqual(['sa', 'eu', 'carla']);
    expect(filtrarPessoas(todos, '', null)).toHaveLength(5);
  });

  it('busca por nome sem acento nem caixa', () => {
    expect(filtrarPessoas(todos, '  joao ', null).map((p) => p.userId)).toEqual(['joao']);
    expect(filtrarPessoas(todos, 'ÁVILA', null).map((p) => p.userId)).toEqual(['joao']);
    expect(filtrarPessoas(todos, 'souza', 'gp')).toEqual([]);
  });

  it('busca não olha o cargo', () => {
    expect(filtrarPessoas(todos, 'consultor', null)).toEqual([]);
  });
  it('situação: ativos incluem convite pendente; desligamento, desligados e bloqueados só quando pedidos', () => {
    const convidada = pessoa('ana', 'Ana Dias', 'colab', { status: 'aguardando_confirmacao' });
    const saindo = pessoa('tiago', 'Tiago Moreira', 'colab', { status: 'em_desligamento' });
    const saiu = pessoa('sofia', 'Sofia Mendes', 'colab', { status: 'desligado' });
    const bloqueado = pessoa('beto', 'Beto Reis', 'colab', { status: 'bloqueado' });
    const lista = [marina, convidada, saindo, saiu, bloqueado];
    const ids = (s: SituacaoDasPessoas) => filtrarPessoas(lista, '', null, s).map((p) => p.userId);
    expect(ids(SituacaoDasPessoas.ATIVAS)).toEqual(['sa', 'ana']);
    expect(ids(SituacaoDasPessoas.EM_DESLIGAMENTO)).toEqual(['tiago']);
    expect(ids(SituacaoDasPessoas.DESLIGADAS)).toEqual(['sofia']);
    expect(ids(SituacaoDasPessoas.TODAS)).toEqual(['sa', 'ana', 'tiago', 'sofia', 'beto']);
    expect(naSituacao(bloqueado, SituacaoDasPessoas.ATIVAS)).toBe(false);
  });

  it('sem situação informada, o filtro não esconde ninguém', () => {
    const saiu = pessoa('sofia', 'Sofia Mendes', 'colab', { status: 'desligado' });
    expect(filtrarPessoas([marina, saiu], '', null).map((p) => p.userId)).toEqual(['sa', 'sofia']);
  });
});

describe('linha travada', () => {
  it('super-admin e a própria pessoa travam; o resto não', () => {
    expect(travaDaPessoa(marina, contexto)).toEqual({ ehVoce: false, ehSuperAdmin: true, travada: true });
    expect(travaDaPessoa(rafael, contexto)).toEqual({ ehVoce: true, ehSuperAdmin: false, travada: true });
    expect(travaDaPessoa(carla, contexto)).toEqual({ ehVoce: false, ehSuperAdmin: false, travada: false });
  });

  it('o super-admin que é você tem as duas marcas', () => {
    expect(travaDaPessoa(marina, { usuarioAtual: 'sa', superAdminId: 'sa' })).toEqual({ ehVoce: true, ehSuperAdmin: true, travada: true });
  });

  it('sem sessão nem super-admin conhecidos, ninguém trava', () => {
    expect(travaDaPessoa(marina, { usuarioAtual: null, superAdminId: null }).travada).toBe(false);
  });
});

describe('trocas na tela', () => {
  it('escolher marca a linha; voltar ao gravado desmarca', () => {
    const uma = escolherPerfil({}, carla, 'gp');
    expect(uma).toEqual({ carla: 'gp' });
    expect(linhaAlterada(carla, uma)).toBe(true);
    expect(perfilNaTela(carla, uma)).toBe('gp');
    const volta = escolherPerfil(uma, carla, 'admin');
    expect(volta).toEqual({});
    expect(linhaAlterada(carla, volta)).toBe(false);
    expect(perfilNaTela(carla, volta)).toBe('admin');
  });

  it('pessoa sem perfil mostra nulo até escolher', () => {
    expect(perfilNaTela(semPerfil, {})).toBeNull();
    expect(perfilNaTela(semPerfil, escolherPerfil({}, semPerfil, 'colab'))).toBe('colab');
  });

  it('não mexe no objeto anterior', () => {
    const antes = { joao: 'admin' };
    escolherPerfil(antes, carla, 'gp');
    expect(antes).toEqual({ joao: 'admin' });
  });
});

describe('o que salvar', () => {
  it('só trocas de verdade, com o nome para a mensagem', () => {
    const alteracoes = { carla: 'gp', joao: 'admin', novo: 'colab' };
    expect(atribuicoesASalvar(alteracoes, todos, contexto)).toEqual([
      { userId: 'carla', roleId: 'gp', nome: 'Carla Souza' },
      { userId: 'joao', roleId: 'admin', nome: 'João Ávila' },
      { userId: 'novo', roleId: 'colab', nome: 'Novo Contratado' },
    ]);
  });

  it('ignora linha travada, troca igual ao gravado e pessoa que não está na lista', () => {
    const alteracoes = { sa: 'gp', eu: 'gp', carla: 'admin', fantasma: 'gp' };
    expect(atribuicoesASalvar(alteracoes, todos, contexto)).toEqual([]);
  });

  it('depois de salvar, só a recusada continua', () => {
    expect(manterSoAsRecusadas({ carla: 'gp', joao: 'admin' }, ['joao'])).toEqual({ joao: 'admin' });
    expect(manterSoAsRecusadas({ carla: 'gp' }, [])).toEqual({});
  });

  it('separa gravadas e recusadas, com a mensagem explicada', () => {
    const atribuicoes = [
      { userId: 'carla', roleId: 'gp', nome: 'Carla Souza' },
      { userId: 'joao', roleId: 'admin', nome: 'João Ávila' },
    ];
    const resultados: PromiseSettledResult<void>[] = [
      { status: 'fulfilled', value: undefined },
      { status: 'rejected', reason: { message: 'boom' } },
    ];
    expect(separarResultados(atribuicoes, resultados, (e) => `explicado: ${(e as Error).message}`)).toEqual({
      gravadas: ['carla'],
      falhas: [{ userId: 'joao', nome: 'João Ávila', mensagem: 'explicado: boom' }],
    });
  });
});

describe('exceção vigente (o mesmo corte de has_capability)', () => {
  it('sem prazo ou com prazo de hoje em diante vale; vencida ontem não', () => {
    expect(excecaoVigente(null, '2026-12-03')).toBe(true);
    expect(excecaoVigente('2026-12-03', '2026-12-03')).toBe(true);
    expect(excecaoVigente('2026-12-31', '2026-12-03')).toBe(true);
    expect(excecaoVigente('2026-12-02', '2026-12-03')).toBe(false);
  });
});

describe('selos de exceção', () => {
  const base = { tenant_id: 't', reason: 'r', updated_at: '', updated_by: null, nome: '', cargo: '', roleName: null, grantedByRole: false };
  const excecoes: OverrideWithPerson[] = [
    { ...base, user_id: 'carla', capability: 'financeiro:ver-margem', enabled: true, valid_until: '2026-12-06' },
    { ...base, user_id: 'carla', capability: 'folha:ver', enabled: false, valid_until: null },
    { ...base, user_id: 'joao', capability: 'financeiro:ver-margem', enabled: true, valid_until: '2026-12-01' },
    { ...base, user_id: 'joao', capability: 'desconhecida', enabled: true, valid_until: '2026-12-02' },
  ];
  const rotulos = new Map([
    ['financeiro:ver-margem', 'Ver margem'],
    ['folha:ver', 'Ver folha'],
  ]);

  it('agrupa por pessoa e tira a vencida; o último dia ainda vale', () => {
    const porPessoa = excecoesPorPessoa(excecoes, rotulos, '2026-12-02');
    expect(porPessoa.get('carla')).toEqual([
      { capability: 'financeiro:ver-margem', rotulo: 'Ver margem', prazo: '2026-12-06', concede: true },
      { capability: 'folha:ver', rotulo: 'Ver folha', prazo: null, concede: false },
    ]);
    expect(porPessoa.get('joao')).toEqual([{ capability: 'desconhecida', rotulo: 'desconhecida', prazo: '2026-12-02', concede: true }]);
  });

  it('texto do selo: capacidade e prazo; revogação começa com "Sem"', () => {
    expect(textoDoSelo({ capability: 'x', rotulo: 'Ver margem', prazo: '2026-12-06', concede: true })).toBe('Ver margem · até 06/12');
    expect(textoDoSelo({ capability: 'x', rotulo: 'Ver folha', prazo: null, concede: false })).toBe('Sem ver folha');
    expect(formatarPrazoCurto('2027-01-31')).toBe('31/01');
  });
});
