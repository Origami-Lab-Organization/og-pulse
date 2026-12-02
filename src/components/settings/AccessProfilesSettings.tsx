/**
 * Perfis de acesso (ADR-0027): duas visões do mesmo dado, Pessoas e Capacidades (US-0075).
 *
 * Pessoas abre primeiro: é a pergunta do dia a dia ("quem tem cada perfil?", "troca o perfil da
 * Carla"). Capacidades é a matriz da US-0069, sem mudança. A aba e o filtro por perfil moram na
 * URL (`?aba=capacidades`, `?perfil=<id>`), para o link do "N pessoas" funcionar e o voltar do
 * navegador respeitar a aba.
 *
 * As alterações não salvas das duas abas moram aqui, e não em cada aba: a aba some da árvore na
 * troca, e o voltar do navegador troca de aba sem passar pelo controle. Com alteração pendente na
 * aba aberta, o controle de abas fica desativado — salvar ou descartar antes.
 *
 * A tela não é a barreira. Toda alteração é conferida pelo banco: a policy de
 * `pessoa:editar-papel`, ninguém troca o próprio perfil, o super-admin travado e a invariante do
 * último administrador (20260902170000).
 */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';
import { useCapabilities, useRoleCapabilities } from '@/hooks/useAccessProfiles';
import { CapacidadesDosPerfis } from './CapacidadesDosPerfis';
import { PessoasDosPerfis } from './PessoasDosPerfis';
import { lerAba, lerFiltroDePerfil, parametrosDosPerfis } from '@/lib/configuracoes/pessoasDosPerfis';
import { AbaDosPerfis, type AlteracoesDePerfil } from '@/types/accessProfile';
import type { AlteracoesDaMatriz } from '@/types/configuracaoTelas';

const ABAS = [
  { valor: AbaDosPerfis.PESSOAS, rotulo: 'Pessoas' },
  { valor: AbaDosPerfis.CAPACIDADES, rotulo: 'Capacidades' },
];

export function AccessProfilesSettings() {
  // Os dados da matriz já vêm ao abrir a página: trocar para Capacidades não espera a rede.
  useCapabilities();
  useRoleCapabilities();
  const [params, setParams] = useSearchParams();
  const aba = lerAba(params);
  const [alteracoesDePerfil, setAlteracoesDePerfil] = useState<AlteracoesDePerfil>({});
  const [alteracoesDaMatriz, setAlteracoesDaMatriz] = useState<AlteracoesDaMatriz>({});
  const pendentes = aba === AbaDosPerfis.PESSOAS ? alteracoesDePerfil : alteracoesDaMatriz;

  return (
    <TooltipProvider>
      <AcoesDaPagina>
        <ControleSegmentado
          valor={aba}
          opcoes={ABAS}
          onChange={(v) => setParams(parametrosDosPerfis(v as AbaDosPerfis, null))}
          rotuloAcessivel="Visão dos perfis"
          disabled={Object.keys(pendentes).length > 0}
        />
      </AcoesDaPagina>
      {aba === AbaDosPerfis.PESSOAS ? (
        <PessoasDosPerfis
          perfilFiltrado={lerFiltroDePerfil(params)}
          // Trocar o filtro substitui a entrada do histórico: o voltar leva à aba anterior, não ao filtro anterior.
          onFiltrar={(perfil) => setParams(parametrosDosPerfis(AbaDosPerfis.PESSOAS, perfil), { replace: true })}
          alteracoes={alteracoesDePerfil}
          onAlteracoes={setAlteracoesDePerfil}
        />
      ) : (
        <CapacidadesDosPerfis alteracoes={alteracoesDaMatriz} onAlteracoes={setAlteracoesDaMatriz} />
      )}
    </TooltipProvider>
  );
}
