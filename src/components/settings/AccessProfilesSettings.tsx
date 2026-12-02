/**
 * Perfis de acesso (ADR-0027): duas visões do mesmo dado, Pessoas e Capacidades (US-0075).
 *
 * Pessoas abre primeiro: é a pergunta do dia a dia ("quem tem cada perfil?", "troca o perfil da
 * Carla"). Capacidades é a matriz da US-0069, sem mudança. A aba e o filtro por perfil moram na
 * URL (`?aba=capacidades`, `?perfil=<id>`), para o link do "N pessoas" funcionar e o voltar do
 * navegador respeitar a aba. As abas ficam em linha própria, abaixo do topo (padrão de 02/12/2026):
 * o topo fica só com o título, e as ações da aba aberta vão à direita da linha das abas.
 *
 * As alterações não salvas das duas abas moram aqui, e não em cada aba: a aba some da árvore na
 * troca, e o voltar do navegador troca de aba sem passar pelas abas. Com alteração pendente na
 * aba aberta, as abas ficam desativadas — salvar ou descartar antes.
 *
 * A tela não é a barreira. Toda alteração é conferida pelo banco: a policy de
 * `pessoa:editar-papel`, ninguém troca o próprio perfil, o super-admin travado e a invariante do
 * último administrador (20260902170000).
 */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncaixeDasAcoes } from '@/components/layout/AcoesDaPagina';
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

/** O sublinhado das abas de linha própria (o mesmo da página da empresa). */
const ABA =
  '-mb-px rounded-none border-b-2 border-transparent bg-transparent px-3 py-2.5 font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none';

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
      <Tabs value={aba} onValueChange={(v) => setParams(parametrosDosPerfis(v as AbaDosPerfis, null))}>
        {/* A linha das abas leva, à direita, as ações da aba aberta (Salvar, Descartar, "+ Novo perfil"). */}
        <div className="flex flex-wrap items-end gap-x-2 border-b">
          <TabsList aria-label="Visão dos perfis" className="flex h-auto flex-wrap justify-start gap-1 rounded-none bg-transparent p-0">
            {ABAS.map((a) => (
              <TabsTrigger key={a.valor} value={a.valor} disabled={Object.keys(pendentes).length > 0} className={ABA}>
                {a.rotulo}
              </TabsTrigger>
            ))}
          </TabsList>
          <EncaixeDasAcoes className="ml-auto py-1.5" />
        </div>
        <TabsContent value={AbaDosPerfis.PESSOAS} className="mt-4">
          <PessoasDosPerfis
            perfilFiltrado={lerFiltroDePerfil(params)}
            // Trocar o filtro substitui a entrada do histórico: o voltar leva à aba anterior, não ao filtro anterior.
            onFiltrar={(perfil) => setParams(parametrosDosPerfis(AbaDosPerfis.PESSOAS, perfil), { replace: true })}
            alteracoes={alteracoesDePerfil}
            onAlteracoes={setAlteracoesDePerfil}
          />
        </TabsContent>
        <TabsContent value={AbaDosPerfis.CAPACIDADES} className="mt-4">
          <CapacidadesDosPerfis alteracoes={alteracoesDaMatriz} onAlteracoes={setAlteracoesDaMatriz} />
        </TabsContent>
      </Tabs>
    </TooltipProvider>
  );
}
