# Pattern: Troubleshooting

## Fluxo rapido

1. Reproduzir o problema localmente ou identificar o fluxo afetado.
2. Ler componentes/hooks/migrations envolvidos antes de alterar.
3. Confirmar se ha policy RLS, role ou tenant envolvido.
4. Corrigir com menor escopo possivel.
5. Rodar verificacoes proporcionais ao risco.
6. Registrar ADR se a solucao mudar arquitetura, permissao ou regra central.

## Comandos uteis

- `rg "termo" src supabase`
- `npm run lint`
- `npm run test`
- `npm run build`

## Checklist de debug

- O usuario tem role correta?
- A query inclui contexto de tenant/projeto/usuario?
- A policy permite select/insert/update/delete esperado?
- O cache do TanStack Query foi invalidado apos mutation?
- A migration existe e esta na ordem correta?

## Trocar o super-admin de uma conta (suporte da Origami)

O super-admin (US-0066, ADR-0058) só muda de duas formas: por ele mesmo, em Minha conta
(RPC `transferir_super_admin`), ou pelo suporte da Origami. O suporte entra quando ele sai da empresa
sem transferir, ou quando a conta ainda não tem super-admin.

1. Confirmar o pedido por escrito com o responsável legal da empresa cliente.
2. Achar a conta e a pessoa (precisa ter conta ativa e perfil com "Gerir perfis"):
   `select e.nome, e.auth_id from employees e where e.tenant_id = '<tenant>' and e.status = 'ativo' and e.system_role = 'admin';`
3. Gravar numa sessão direta no banco, sem claims (SQL Editor ou `supabase db query --linked`):
   `update tenants set super_admin_user_id = '<auth_id>' where id = '<tenant>';`
   A trava `trg_tenants_guarda_super_admin` deixa passar só sessão direta, service role ou a RPC.
4. Recalcular o papel de exibição do antigo e do novo:
   `update employees set system_role = system_role_for_user(auth_id, tenant_id), is_gerente = system_role_for_user(auth_id, tenant_id) in ('admin','manager') where tenant_id = '<tenant>' and auth_id in ('<antigo>', '<novo>');`
5. Registrar no chamado quem pediu, quando e o `auth_id` anterior.
