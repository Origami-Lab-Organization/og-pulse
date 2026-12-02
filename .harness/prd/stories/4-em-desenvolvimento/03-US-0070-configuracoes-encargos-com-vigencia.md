# US-0070 — Encargos com vigência

- **Status:** Desenvolvida, aguardando teste do Victor
- **Tipo:** história
- **Prontidão:** PRONTA (refino de 01/12/2026)
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, refino da US-0066 parte 3, 01/12/2026
- **Relacionadas:** US-0066 (regime tributário); ADR-0036 (configuração financeira tem vigência)
- **Ordem no épico:** 3ª de 5 (73 → 71 → 70 → 67 → 68)

## Descrição

**Como** admin de uma empresa que mudou de regime ou de alíquota,
**quero** que os encargos novos valham a partir de uma data,
**para** o custo e a margem do que já passou não mudarem quando eu ajusto a folha.

### Contexto

Hoje há um perfil de encargos por conta (`payroll_profiles`, `UNIQUE(tenant_id)`). Levantado em
01/12/2026: o custo do passado já fica gravado (`employee_versions.total_monthly_cost_estimated` e
`cost_per_hour` dos meses de projeto), mas as telas de Folha (`payrollHistory`, `payrollAnalysis`) e a
rescisão recalculam todos os meses com o perfil de hoje. O Financeiro já resolveu isso (ADR-0036).

### Escopo

- Inclui:
  - **versões por data:** salvar encargos pede "Vale a partir de" (data); a mesma data atualiza a versão
    do dia, como no Financeiro; histórico das versões na tela de Encargos;
  - **passado fica:** cada mês da Folha usa a versão vigente no último dia do mês; a rescisão usa a
    versão vigente na data da rescisão;
  - **recálculo a partir da vigência:** ao salvar uma versão, o custo das pessoas é recalculado e
    entra numa versão do funcionário com início na data da vigência; os meses de projeto a partir dela
    são recalculados; os anteriores não mudam;
  - `escolher_regime_tributario` passa a criar uma versão com vigência, em vez de reescrever o perfil.
- Não inclui:
  - mudar as alíquotas padrão ou o cálculo dos encargos;
  - a Edge Function `recalculate-employee-costs` (sem chamador; fica sem uso).

## Critérios de aceite

**Cenário 1: versão nova não muda o passado**

- **Dado** encargos com INSS patronal 0% vigente desde 01/01/2026;
- **Quando** o admin salva 20% com vigência em 01/01/2027;
- **Então** a Folha de 2026 continua com 0%;
- **E** a Folha a partir de janeiro de 2027 usa 20%.

**Cenário 2: mesma data atualiza**

- **Dado** uma versão com vigência em 01/01/2027;
- **Quando** o admin salva de novo com a mesma data;
- **Então** a versão do dia é atualizada, sem criar outra.

**Cenário 3: custo de projeto**

- **Dado** projetos com horas em 2026 e 2027;
- **Quando** entra a versão de 01/01/2027;
- **Então** o custo por hora de 2026 não muda e o de 2027 é recalculado.

**Cenário 4: rescisão**

- **Dado** uma rescisão em 15/12/2026;
- **Então** as verbas usam a versão vigente em 15/12/2026.

**Cenário 5: histórico**

- **Dado** a tela de Encargos;
- **Então** mostra a versão vigente e as anteriores com a data de início.

## Decisões (refino de 01/12/2026, Victor)

- Vigência por data.
- O passado fica: recalcula só a partir da vigência.

## Decisões pendentes

- Nenhuma.

## Contexto técnico (levantado em 01/12/2026)

- **Banco:** `effective_from date` (default `1900-01-01` para a linha atual, depois `CURRENT_DATE`) e
  `created_by`; `UNIQUE(tenant_id, effective_from)` no lugar de `UNIQUE(tenant_id)`;
  `payroll_profile_at(tenant, data)` SETOF, SECURITY INVOKER, como `financial_settings_at`
  (`20260917140000_financial_settings_vigencia.sql:60`). Seed e `escolher_regime_tributario` ajustados.
  RLS mantida (leitura `parametro-folha:ler`, escrita `configuracao:editar`).
- **Front:** `payrollProfileService.getByTenantId` usa `.maybeSingle()` e quebraria com várias linhas —
  vira versão vigente hoje; `listVersions` e `saveVersion` (upsert `tenant_id,effective_from`);
  `usePayrollProfile()` mantém a assinatura (vigente hoje) e entra `usePayrollProfileVersions()`;
  `payrollHistory`/`payrollAnalysis` recebem um resolvedor por mês (`versaoVigenteEm`, fim do mês);
  `TerminationStep3Payroll` resolve pela data da rescisão.
- **Recálculo:** `calculateEmployeeCost` + versão do funcionário com `effective_from` na vigência +
  `recalculate_employee_cost_snapshots` (lê das versões, então o passado não muda). Corrigir
  `refreshEmployeeCostFields(…, undefined, …)` em `useEmployees.ts`, que hoje usa o padrão em vez do
  perfil da conta.
- **Restrições:** ADR-0036; custo e salário não são públicos; complexidade ≤ 7.
- **Provas esperadas:** cenários 1 a 5 com a Folha de 2026 conferida antes e depois.

## Decisões tomadas no desenvolvimento

- **Recálculo só do mês da vigência em diante.** `recalculate_employee_cost_snapshots` refaz todos os
  meses da pessoa e, no ensaio, mudava meses de 2026 que estavam defasados (ex.: pessoa desligada em
  06/2026 com custo gravado até 2029). Para o passado não mudar de jeito nenhum, a RPC nova refaz o
  custo por hora só a partir do mês da vigência (`recalcular_custo_por_hora_desde`). Vigência no meio
  do mês: aquele mês é refeito, ponderado pelos dias de cada versão.
- **Gravação das versões do funcionário no banco.** Em produção `employee_versions` não tem as colunas
  que o cadastro grava desde 20260721200000/210000 (`valor_contrato_pj`, `dividendos`, `nome`,
  `breakdown_json`…), embora essas migrations constem como aplicadas; nenhuma versão foi criada desde
  15/07/2026. Por isso o recálculo não usa `employeeVersionService.createVersion`: a RPC
  `aplicar_encargos_nas_versoes` copia a linha inteira da versão (o que existir na tabela) e troca só o
  custo. O problema das colunas fica relatado, fora desta história.
- **Pessoa sem versão** (cadastrada depois de 15/07/2026, pelo problema acima) não tem o custo de projeto
  recalculado; o cadastro (`employees`) é atualizado quando a vigência é hoje ou antes.
- **Encargos de cada versão:** a versão partida na vigência usa a versão salva; as que começam depois
  usam a versão dos encargos vigente no início delas (se já houver uma posterior, ela vale).
- **Regime tributário** grava a versão de hoje (Brasília) a partir da vigente; não dispara o recálculo
  (antes também não recalculava; hoje a tela não chama a RPC).
- **Folha sem versão no mês** (não acontece: a linha antiga retroage a 1900) cai nos encargos de hoje.
- Exclusão de versão não entra na tela (ADR-0036: corrigir é gravar outra); a policy de DELETE ficou como
  estava.

## Implementação

Branch `feat/us-0070-encargos-vigencia`. Migration `20261202120000_encargos_com_vigencia` (aplicada em
produção em 02/12/2026; rollback em `supabase/rollback/20261202120000_encargos_com_vigencia_rollback.sql`,
que mantém só a versão vigente).

- **Banco:** `payroll_profiles.effective_from` (as 3 linhas atuais em 1900-01-01) e `created_by`;
  `UNIQUE(tenant_id, effective_from)`; `payroll_profile_at(tenant, data)` (INVOKER, RLS de leitura
  mantida); semente da conta nova em 1900-01-01; `escolher_regime_tributario` grava a versão do dia;
  `aplicar_encargos_nas_versoes` (definer, `assert_tenant_access` + `configuracao:editar`).
- **Front:** `payrollProfileService` lê a versão vigente (`getVigenteEm`), lista (`listVersions`) e
  grava (`saveVersion`, upsert por `tenant_id,effective_from`); `usePayrollProfile()` mantém a
  assinatura (vigente hoje); `usePayrollProfileVersions()`; `useSalvarVersaoDeEncargos()` grava e
  recalcula (`recalculoDeEncargosService`: `calculateEmployeeCost` por versão do funcionário, só as que
  mudam). `buildPayrollHistory`/`buildCashPayrollHistory` recebem um resolvedor por mês (versão vigente
  no último dia do mês); a rescisão (`TerminationStep3Payroll`) usa a versão da data dela;
  `refreshEmployeeCostFields` sem perfil passa a usar os encargos da conta vigentes na data (antes caía
  no padrão).
- **Tela** `/configuracoes/encargos`: "Vale a partir de" + "Salvar nova versão" na barra; campos
  alterados marcados; cartão "Versões" com "Ao salvar", "Agendada", "Vigente", "Anterior" e "Desde o
  início".
- **Provas** (ensaio em produção numa transação desfeita, Origami, como admin):
  - C1: versão de 01/01/2027 com INSS 20% → `payroll_profile_at` dá 0 em 31/12/2026 e 0,20 em 31/01/2027.
  - C2: salvar de novo em 01/01/2027 (25%) → continua com 2 versões; 2027 com 0,25.
  - C3: custo do Guilherme a partir de 01/01/2027 → versão partida (2026-01-28→2027-01-01 a 13.000;
    2027-01-01→∞ a 13.600); de novo na mesma data → atualiza, sem versão nova; custo por hora: 0 de 29
    meses de 2026 mudaram, 56 de 56 de 2027 mudaram (85,53 → 94,44).
  - C4: versão vigente em 15/12/2026 → a de 1900 (INSS 0).
  - C5: conferir na tela (versões com data de início).
  - Regime "simples" → versão de 02/12/2026 com `created_by`, a de 1900 intacta.
  - RLS: colaborador vê 0 versões, 42501 ao recalcular e ao gravar versão.
