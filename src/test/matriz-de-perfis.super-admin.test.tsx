import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { MatrizDePerfis } from '@/components/settings/MatrizDePerfis';
import { capacidadesDoSuperAdmin } from '@/lib/configuracoes/matrizDePerfis';
import type { CapabilityDB } from '@/types/accessProfile';

/**
 * A coluna do super-admin mostra o que o atalho dele dá em `has_capability`: tudo, menos as
 * capacidades da plataforma (20261202215000), que ele só tem pelo perfil ou por exceção.
 */

const cap = (key: string, label: string, domain = 'configuracao'): CapabilityDB => ({ key, label, domain, description: null, is_sensitive: false });

function abrir(foraDoAtalho: ReadonlySet<string> = new Set()) {
  render(
    <MemoryRouter>
      <MatrizDePerfis
        roles={[]}
        groups={[
          { domain: 'configuracao', capabilities: [cap('configuracao:editar', 'Configurar a conta')] },
          { domain: 'plataforma', capabilities: [cap('plataforma:ler-uso', 'Ler uso da plataforma', 'plataforma')] },
          { domain: 'prospeccao', capabilities: [cap('prospeccao:gerar-insights', 'Gerar insights de IA', 'prospeccao')] },
        ]}
        gravado={new Map()}
        alteracoes={{}}
        onAlternar={vi.fn()}
        onAbrirPerfil={vi.fn()}
        bloquearGaveta={false}
        linkDasPessoas={() => '/'}
        superAdmin={{ rotulo: 'você', foraDoAtalho }}
      />
    </MemoryRouter>,
  );
}

const celula = (rotulo: string) => screen.getByRole('checkbox', { name: `${rotulo} · Super-admin` });

describe('Matriz de perfis: coluna do super-admin', () => {
  it('marca o que o atalho dá e desmarca as capacidades da plataforma, tudo travado', () => {
    abrir();
    expect(celula('Configurar a conta')).toBeChecked();
    expect(celula('Ler uso da plataforma')).not.toBeChecked();
    expect(celula('Gerar insights de IA')).not.toBeChecked();
    for (const nome of ['Configurar a conta', 'Ler uso da plataforma', 'Gerar insights de IA']) expect(celula(nome)).toBeDisabled();
  });

  it('marca a capacidade da plataforma que ele tem pelo perfil ou por exceção', () => {
    abrir(new Set(['plataforma:ler-uso']));
    expect(celula('Ler uso da plataforma')).toBeChecked();
    expect(celula('Gerar insights de IA')).not.toBeChecked();
  });
});

describe('capacidadesDoSuperAdmin: perfil e exceções, como has_capability', () => {
  const perfil = new Set(['plataforma:ler-uso']);
  const hoje = '2026-12-02';

  it('sem exceção, vale o perfil', () => {
    expect([...capacidadesDoSuperAdmin(perfil, [], hoje)]).toEqual(['plataforma:ler-uso']);
  });

  it('exceção dentro do prazo dá ou tira; vencida não conta', () => {
    const r = capacidadesDoSuperAdmin(
      perfil,
      [
        { capability: 'prospeccao:gerar-insights', enabled: true, valid_until: null },
        { capability: 'plataforma:ler-uso', enabled: false, valid_until: '2026-12-01' },
      ],
      hoje,
    );
    expect(r.has('prospeccao:gerar-insights')).toBe(true);
    expect(r.has('plataforma:ler-uso')).toBe(true);
    const tirada = capacidadesDoSuperAdmin(perfil, [{ capability: 'plataforma:ler-uso', enabled: false, valid_until: hoje }], hoje);
    expect(tirada.has('plataforma:ler-uso')).toBe(false);
  });
});

