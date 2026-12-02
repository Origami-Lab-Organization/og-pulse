import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { MatrizDePerfis } from '@/components/settings/MatrizDePerfis';
import type { CapabilityDB } from '@/types/accessProfile';

/**
 * A coluna do super-admin mostra o que o atalho dele dá em `has_capability`: tudo, menos as
 * capacidades da plataforma (20261202215000), que ele só tem pelo perfil ou por exceção.
 */

const cap = (key: string, label: string, domain = 'configuracao'): CapabilityDB => ({ key, label, domain, description: null, is_sensitive: false });

function abrir() {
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
        superAdmin={{ rotulo: 'você' }}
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
});
