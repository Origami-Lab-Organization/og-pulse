import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { RedirecionaAdminParaConfiguracoes } from '@/components/layout/RedirecionaAdminParaConfiguracoes';

/** US-0065, cenário 8: link salvo para /admin/... cai na mesma tela em /configuracoes/... */

function Onde() {
  const { pathname, search } = useLocation();
  return <div data-testid="onde">{pathname + search}</div>;
}

function abrir(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/*" element={<RedirecionaAdminParaConfiguracoes />} />
        <Route path="/configuracoes/*" element={<Onde />} />
        <Route path="/configuracoes" element={<Onde />} />
      </Routes>
    </MemoryRouter>,
  );
  return screen.getByTestId('onde').textContent;
}

describe('RedirecionaAdminParaConfiguracoes', () => {
  it.each([
    ['/admin/feriados', '/configuracoes/feriados'],
    ['/admin/centros-de-custo', '/configuracoes/centros-de-custo'],
    ['/admin/servicos/abc', '/configuracoes/servicos/abc'],
    ['/admin', '/configuracoes'],
    ['/admin/', '/configuracoes'],
  ])('%s → %s', (de, para) => {
    expect(abrir(de)).toBe(para);
  });

  it('preserva a busca da url (filtro de linha do catálogo)', () => {
    expect(abrir('/admin/servicos?linha=xyz')).toBe('/configuracoes/servicos?linha=xyz');
  });
});
