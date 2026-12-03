import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPABILITY_KEYS, CAPACIDADES_SO_DA_PLATAFORMA, hasAnyCapability } from '@/lib/access/capabilities';

describe('hasAnyCapability', () => {
  const granted = new Set(['financeiro:ler', 'prospeccao:ler']);

  it('sem exigência, todo mundo passa', () => {
    expect(hasAnyCapability(granted)).toBe(true);
    expect(hasAnyCapability([], undefined)).toBe(true);
  });

  it('exigência única: tem ou não tem', () => {
    expect(hasAnyCapability(granted, 'financeiro:ler')).toBe(true);
    expect(hasAnyCapability(granted, 'folha:ler')).toBe(false);
  });

  it('lista: qualquer uma basta', () => {
    expect(hasAnyCapability(granted, ['folha:ler', 'prospeccao:ler'])).toBe(true);
    expect(hasAnyCapability(granted, ['folha:ler', 'okr:editar'])).toBe(false);
    expect(hasAnyCapability(granted, [])).toBe(false);
  });

  it('aceita array como conjunto concedido', () => {
    expect(hasAnyCapability(['cliente:ler'], 'cliente:ler')).toBe(true);
    expect(hasAnyCapability([], 'cliente:ler')).toBe(false);
  });
});

describe('CAPABILITY_KEYS espelha o vocabulário seeded por migration', () => {
  // Se alguém criar capacidade nova só no banco, ou digitar errado aqui, este teste aponta.
  const dir = join(process.cwd(), 'supabase', 'migrations');
  const sql = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n');

  it.each(CAPABILITY_KEYS)('%s existe em alguma migration', (key) => {
    expect(sql).toContain(`'${key}'`);
  });

  it('não tem chave duplicada', () => {
    expect(new Set(CAPABILITY_KEYS).size).toBe(CAPABILITY_KEYS.length);
  });
});

describe('CAPACIDADES_SO_DA_PLATAFORMA espelha o atalho do super-admin no banco', () => {
  // A lista do front tem de ser a mesma do `_capability NOT IN (...)` da migration mais recente que
  // define has_capability (20261202215000 em diante). Uma capacidade nova só num dos lados aparece
  // marcada (ou desmarcada) errado na coluna do super-admin da matriz de perfis.
  const dir = join(process.cwd(), 'supabase', 'migrations');
  const ultima = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .filter((sql) => /CREATE OR REPLACE FUNCTION public\.has_capability\s*\(/.test(sql))
    .pop() ?? '';
  // Sem os comentários: o cabeçalho de uma migration futura pode repetir a lista antiga.
  const semComentarios = ultima.replace(/^\s*--.*$/gm, '');
  const naoVaoACliente = [...(semComentarios.match(/_capability\s+NOT IN\s*\(([^)]*)\)/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);

  it('a migration mais recente de has_capability tem a lista', () => {
    expect(naoVaoACliente.length).toBeGreaterThan(0);
  });

  it('o front e o banco listam as mesmas capacidades', () => {
    expect([...CAPACIDADES_SO_DA_PLATAFORMA].sort()).toEqual([...naoVaoACliente].sort());
  });
});
