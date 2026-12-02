/**
 * Um PostgREST falso para testes de serviço: grava cada consulta (tabela e cadeia de chamadas) e
 * responde o que o teste combinou para a tabela ou para a função (rpc).
 *
 * Uso:
 *   vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
 *   beforeEach(() => supabaseFalso.limpar());
 *   supabaseFalso.responder('company_holidays', { data: [], error: null });
 */

interface RespostaFalsa {
  data?: unknown;
  error?: { message: string; code?: string } | null;
  count?: number | null;
}

type Chamada = [string, ...unknown[]];

interface ConsultaGravada {
  tabela: string;
  chamadas: Chamada[];
}

type Responder = RespostaFalsa | ((consulta: ConsultaGravada) => RespostaFalsa);

/** A cadeia do supabase-js é "thenable": o `await` chama `then`, e aí a resposta sai. */
const AO_AGUARDAR = 'then';

const consultas: ConsultaGravada[] = [];
const rpcs: Array<{ nome: string; args: unknown }> = [];
const respostas = new Map<string, Responder>();

function resolver(chave: string, consulta: ConsultaGravada): RespostaFalsa {
  const r = respostas.get(chave) ?? { data: null, error: null };
  const resposta = typeof r === 'function' ? r(consulta) : r;
  return { error: null, ...resposta };
}

function cadeia(consulta: ConsultaGravada): unknown {
  const proxy: unknown = new Proxy(
    {},
    {
      get(_alvo, prop) {
        if (prop === AO_AGUARDAR) {
          return (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) =>
            Promise.resolve(resolver(consulta.tabela, consulta)).then(ok, falha);
        }
        return (...args: unknown[]) => {
          consulta.chamadas.push([String(prop), ...args]);
          return proxy;
        };
      },
    },
  );
  return proxy;
}

function from(tabela: string) {
  const consulta: ConsultaGravada = { tabela, chamadas: [] };
  consultas.push(consulta);
  return cadeia(consulta);
}

async function rpc(nome: string, args?: unknown) {
  rpcs.push({ nome, args });
  return resolver(`rpc:${nome}`, { tabela: `rpc:${nome}`, chamadas: [['rpc', args]] });
}

/** As chamadas de um tipo (`eq`, `update`, …) feitas numa consulta. */
export function chamadasDe(consulta: ConsultaGravada | undefined, metodo: string): unknown[][] {
  return (consulta?.chamadas ?? []).filter((c) => c[0] === metodo).map((c) => c.slice(1));
}

export const supabaseFalso = {
  client: { from, rpc },
  consultas,
  rpcs,
  /** Resposta para uma tabela, ou para `rpc:<nome>`. Uma função recebe a consulta gravada. */
  responder(chave: string, resposta: Responder) {
    respostas.set(chave, resposta);
  },
  daTabela(tabela: string): ConsultaGravada[] {
    return consultas.filter((c) => c.tabela === tabela);
  },
  limpar() {
    consultas.length = 0;
    rpcs.length = 0;
    respostas.clear();
  },
};
