# US-0070 — Encargos com vigência

- **Status:** Pronta para desenvolver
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
