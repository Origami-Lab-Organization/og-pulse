# US-0072 — Alíquota do Simples por mês

- **Status:** Pronto
- **Tipo:** história
- **Prontidão:** PRONTA (protótipo aprovado em 01/12/2026)
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, refino da US-0066 parte 3, 01/12/2026
- **Relacionadas:** US-0066 (área Tributação, só Simples Nacional), US-0033 (P&L realizado), US-0070
  (encargos com vigência); ADR-0036 (vigência)

## Descrição

**Como** admin de uma empresa no Simples Nacional,
**quero** registrar a alíquota real de cada mês e usar uma alíquota confiável nos orçamentos,
**para** o realizado sair certo e o preço de venda não subestimar imposto.

### Contexto

A alíquota efetiva do Simples muda todo mês: depende do anexo (pelo CNAE e, em consultoria, do fator
R = folha dos 12 meses ÷ faturamento dos 12 meses), da faixa do faturamento dos 12 meses e do
faturamento do mês. Até o Pulse ter módulo financeiro e fiscal completo, o caminho é simples e
informado pelo usuário: no fechamento do mês, o admin informa o faturamento e o valor do DAS, e o
Pulse calcula a alíquota efetiva (DAS ÷ faturamento). A reforma tributária muda nomes e alíquotas a
partir de 2027: nada fixo no código.

## Decisões

- **O mais simples agora** (Victor, 01/12/2026): hoje imposto só entra nos orçamentos. A pessoa informa a
  alíquota do mês, que os orçamentos usam; depois o admin ou quem cuida do financeiro lança o DAS do
  mês, enviando o PDF (o Pulse lê e preenche) ou informando os dados à mão. O PDF fica guardado, e a
  alíquota efetiva do DAS (valor ÷ receita bruta) passa a valer nos próximos orçamentos.
- **Onde:** área própria no menu lateral, dentro de Financeiro: Financeiro › Impostos. Em
  Configurações › Tributação ficam só os encargos da folha.
- **Só Simples Nacional** até 2027 (US-0066); a reforma tributária muda nomes e alíquotas: nada fixo
  no código.
- Cálculo pela fórmula do Simples (faixas, fator R) e P&L realizado por mês ficam para depois.

- **A alíquota efetiva também pode ser informada direto** (Victor, ao aprovar o protótipo): no
  lançamento do DAS ela sai do valor ÷ receita bruta, ou a pessoa digita.
- **Quem lança:** `financeiro:editar` (o admin tem); lê quem tem `financeiro:ler`. Sem capacidade nova.
  Revisto em 02/12/2026 (revisão do #137, Victor): `financeiro:editar` também é do Gerente, para os
  projetos dele, e deixava o Gerente mudar o imposto da conta inteira. Lançar o DAS e mudar a alíquota
  passa a ser de `impostos:editar` (20261202217000): o Admin tem; o perfil Administrativo, quando
  existir, também (US-0082).
- **Receita bruta:** a guia do DAS não traz; a pessoa digita, ou envia o extrato do PGDAS-D, que o Pulse
  também lê.

## Decisões pendentes

- Nenhuma.

## Implementação

Branch `feat/us-0066-padroes`. Migration `20261201160000_impostos_do_mes`.

- **Financeiro › Impostos** (`/financeiro/impostos`): à esquerda, a alíquota que os orçamentos usam hoje
  (versão vigente do Financeiro), com o lápis para informar à mão e a anterior embaixo; à direita, as
  guias do DAS do ano (apuração, vencimento, receita bruta, DAS, alíquota, PDF). "Lançar DAS" na barra.
- **Lançar DAS:** PDF opcional (lido no navegador com `pdfjs-dist`, por regra, sem IA — ADR-0042:
  apuração, vencimento, valor e, no extrato, a receita); campos editáveis; alíquota calculada ou
  informada; "Usar X% nos próximos orçamentos" grava uma versão nova do Financeiro a partir de hoje
  pela RPC `definir_aliquota_dos_orcamentos`. Lançar de novo a mesma apuração corrige.
- **Configurações › Tributação › Impostos** (`/configuracoes/impostos`, pedido do Victor ao testar):
  item obrigatório "Impostos" da Visão geral. Conta sem alíquota: a tela pede só a primeira alíquota.
  Com alíquota: a em uso, o gráfico "Alíquota e valor do DAS" dos últimos 12 DAS (alíquota em linha
  na escala da esquerda, valor em barras na da direita — o Victor pediu as duas no mesmo gráfico) e os
  meses lançados. O item "Financeiro" passa a contar só versão com margem líquida, porque a alíquota
  sozinha também cria versão.
- **Financeiro (Configurações):** o percentual de impostos fica só leitura, com o caminho para
  Financeiro › Impostos.
- **Leitura do PDF:** os padrões foram escritos pelo layout público da guia; falta provar com um DAS
  real da Origami.

## Contexto técnico

- Leitura do PDF por regra (sem IA, ADR-0042): a guia do DAS tem layout padrão da Receita.
- PDF em bucket privado por conta (dado financeiro não é público — boundaries.md).
- Os orçamentos leem `financial_settings.taxes_percent` (com vigência, ADR-0036): a alíquota do mês
  precisa chegar lá sem reescrever orçamentos antigos.
