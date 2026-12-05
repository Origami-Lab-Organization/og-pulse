# Refino — esteira de Fomento

> Proposta para decisão, de 05/12/2026. Não é história: é o desenho que o PM revisa e leva ao
> Victor Couto, uma decisão por vez. Parte do épico Fomento do [`README.md`](README.md) (ordem 4 do
> roadmap) e do refino de 25/11 ([`refino-fluxo-comercial-a-projeto.md`](refino-fluxo-comercial-a-projeto.md),
> épico 6). O que já foi decidido lá está mantido; o que muda está marcado como decisão na seção 5.

## 1. Resumo em 10 linhas

1. O fomento vendido a cliente segue o Pipeline de Oportunidades sem mudança e sai no **Ganho**, que
   já cria o projeto (US-0093). Serviço da linha Fomento: o projeto nasce no módulo Fomento, não no
   Portfólio de projetos.
2. O card do Fomento é uma unidade de trabalho dentro desse projeto: o **ano-base** na Lei do Bem e
   o **pleito** no Acesso a Capital. A ficha continua sendo a do projeto (equipe, horas, custos,
   parcelas, NF, P&L).
3. **Lei do Bem:** Levantamento → Apuração → FORMP&D → Parecer → Concluído. Um card por ano-base, no
   mesmo contrato. A renovação é registrada no card e abre o do ano seguinte, sem orçamento novo.
4. **Acesso a Capital:** Edital → Elaboração → Submissão → Resultado → Contratação → Liberação →
   Prestação de contas → Concluído. Um card por pleito. Consultoria de fomento e indicação entram
   neste quadro, com marca.
5. **Editais próprios:** quadro à parte, com a mesma estrutura de pleito: Radar → Elaboração →
   Submissão → Resultado → Contratação → Execução → Prestação de contas → Concluído. Não passa pelo
   Comercial.
6. No edital próprio, o projeto de execução nasce na Contratação, no Portfólio de projetos, ligado
   ao card do Fomento. Cada um mostra o essencial do outro.
7. Quem move é o GP (ou o admin). Nenhum card anda sozinho: mover pede o dado obrigatório da etapa,
   e o sino cobra os prazos (FORMP&D, submissão, prestação de contas).
8. Receita: a taxa de sucesso vira parcela do projeto a cada lançamento (benefício utilizado no
   período ou parcela liberada) × percentual em vigor. Daí em diante vale o que já existe: NF,
   recebimento, conciliação e P&L realizado.
9. Previsão: receita ponderada pela chance do serviço até o resultado; cheia depois do contrato,
   pelo cronograma. Repasse a parceiro é a comissão paga do orçamento, proporcional a cada parcela.
   Indicação é receita paga pelo parceiro.
10. Entrega em três fatias: (1) quadros de Lei do Bem e Acesso a Capital com os projetos atuais e o
    lançamento que gera parcela; (2) parecer, renovação, indicação e indicadores; (3) editais
    próprios.

## 2. Os pipes

### Como funciona na prática (o que sustenta as etapas)

- **Lei do Bem:** uso automático, sem aprovação prévia, por empresa no Lucro Real com regularidade
  fiscal. O cliente usa a exclusão dos dispêndios de PD&I na apuração do IRPJ e da CSLL do próprio
  ano-base. No ano seguinte, presta contas ao MCTI pelo FORMP&D: 31/07 pela regra, mas o do ano-base
  2024 foi prorrogado para 30/09/2025. O parecer do MCTI sai em lotes, bem depois, com cerca de 30
  dias para contestar.
- **Subvenção (FINEP, FAPs, Compete Minas):** chamada com prazo; enquadramento eliminatório;
  julgamento de mérito; resultado com recurso; contratação com documentos; liberação pelo cronograma,
  com as parcelas seguintes condicionadas à prestação de contas parcial; contrapartida; prestação
  de contas final depois do fim da vigência, no prazo do termo.
- **Crédito (BNDES, FINEP):** habilitação → solicitação → análise → contratação → acompanhamento,
  com o desembolso em etapas.
- **Consequência para o desenho:** dois anos-base da Lei do Bem andam ao mesmo tempo (enquanto se
  fecha um, já se levanta o seguinte, e o parecer chega depois). Prazo e número de parcelas mudam a
  cada edital e a cada ano: são campo do card, não regra fixa do sistema.

### 2a. Fomento vendido a cliente: do Pipeline ao Fomento

- **O Pipeline não muda.** Qualificação → … → Oportunidade qualificada (BANT 75 e serviço, US-0091)
  → Proposta (orçamento Enviado, US-0092) → Ganho (US-0093). O Sinal Lei do Bem e o fomento público
  da empresa continuam servindo de evidência na qualificação.
- **Sai no Ganho.** O Ganho já cria o projeto. Muda só o destino: se a linha do serviço tem
  `portfolio = 'fomento'`, o projeto nasce no quadro do Fomento, na primeira etapa.
- **O que leva** (tudo do orçamento aceito, já herdado pela US-0093):
  - cliente e CNPJ de faturamento;
  - serviço e modelo de receita;
  - percentual; benefício potencial (Lei do Bem) ou valor do pleito (Acesso a Capital); chance do
    serviço, que dá a receita ponderada;
  - parcelas da parte fixa, quando o modelo é Escopo fixo + Percentual;
  - comissão paga (repasse a parceiro); na indicação, o parceiro pagador e a empresa atendida;
  - GP, contatos como stakeholders, papéis e custos.
- **O diálogo do Ganho não ganha campo.** Ano-base e edital são informados pelo GP no primeiro
  passo do quadro.

| Serviço vendido | Onde o card nasce |
|---|---|
| Lei do Bem | Quadro Lei do Bem, card do ano-base do Ganho, em Levantamento, com a marca "A abrir" |
| Acesso a Capital | Quadro Acesso a Capital, card do pleito, em Edital |
| Consultoria de fomento | Quadro Acesso a Capital, com a marca "Consultoria", em Edital |
| Indicação a parceiro | Quadro Acesso a Capital, com a marca "Indicação", em Edital |

### 2b. Gestão do fomento do cliente

**Quem move:** o GP do projeto ou o admin. **O que dispara:** a pessoa move, e o Pulse pede o
obrigatório da etapa na hora (como o Ganho faz hoje). O Pulse só cria o card (Ganho, 1º de janeiro)
e cobra o que falta no sino. Cancelar usa a marca Cancelado do projeto (US-0095).

#### Quadro Lei do Bem (card = cliente × ano-base)

| Etapa | Entra quando | Sai quando | Obrigatório para avançar |
|---|---|---|---|
| **Levantamento** | O GP abre o ano-base, com o percentual e o benefício esperado | A lista de projetos de PD&I do ano está fechada | Nº de projetos elegíveis e dispêndio elegível |
| **Apuração** | Lista fechada | O benefício do ano está calculado e usado pelo cliente | Benefício apurado no ano. Zero leva a Concluído, com a marca "Sem benefício" |
| **FORMP&D** | Benefício apurado | O formulário foi enviado ao MCTI | Data de envio e recibo |
| **Parecer** | FORMP&D enviado | O parecer saiu e a contestação, se houve, terminou | Resultado (aprovado, aprovado em parte, reprovado) e valor glosado, se houver |
| **Concluído** | Parecer registrado | — | — |

- **O card guarda:** cliente, ano-base, GP, como o cliente recolhe (por mês ou por trimestre),
  percentual com vigência, benefício esperado, benefício utilizado por período, receita (prevista,
  faturada, recebida), projetos e dispêndio elegível, prazo do FORMP&D, envio e recibo, parecer.
- **Nascimento:** o primeiro card vem do Ganho. Os seguintes nascem em 1º de janeiro, se o contrato
  está em vigor, e ficam "A abrir" até o GP aprovar o percentual e o benefício esperado (decisão de
  25/11, mantida).
- **Benefício utilizado:** lançado em qualquer etapa, porque quem recolhe por trimestre usa o
  benefício durante o ano. Cada lançamento gera a parcela a faturar (seção 3).
- **Renovação:** registrada no card do ano que fecha, com o percentual do ano seguinte. Não há
  orçamento nem projeto novo. Orçamento novo só para expansão.
- **Prazo do FORMP&D:** uma data por ano-base, informada pelo admin, que vira pendência no sino.

#### Quadro Acesso a Capital (card = pleito)

| Etapa | Entra quando | Sai quando | Obrigatório para avançar |
|---|---|---|---|
| **Edital** | Ganho | O edital ou a linha de crédito está escolhido | Financiador, edital ou linha, modalidade (subvenção, crédito, outro) e prazo de submissão |
| **Elaboração** | Edital escolhido | O pleito está pronto | Valor do pleito, contrapartida e quem escreve (Origami ou parceiro) |
| **Submissão** | Pleito pronto | O pleito foi protocolado | Data e protocolo |
| **Resultado** | Protocolado | O resultado final saiu, depois de diligência e recurso | Aprovado, com o valor aprovado, ou Não aprovado, com o motivo (vai a Concluído com a marca) |
| **Contratação** | Aprovado | O contrato ou termo foi assinado | Data da assinatura, valor contratado e cronograma de liberação |
| **Liberação** | Contrato assinado | A última parcela foi liberada | Cada parcela liberada lançada, com data e valor |
| **Prestação de contas** | Última liberação | A prestação final foi entregue | Data da entrega, ou "Fora do escopo" |
| **Concluído** | Prestação entregue | — | — |

Nomes curtos das colunas de 25/11: Edital = Busca do edital; Elaboração = Elaboração do pleito;
Liberação = Liberação das parcelas. **Contratação** é nova (decisão D10).

- **O card guarda:** cliente, financiador, edital, modalidade, quem escreve, parceiro e o papel
  dele, valor do pleito, aprovado e contratado, contrapartida, prazo de submissão, protocolo,
  cronograma de liberação (previsto × liberado), percentual da Origami, receita (prevista, faturada,
  recebida), repasse (previsto, pago) e a próxima prestação de contas.
- **Mais de um pleito no contrato:** cada pleito é um card do mesmo projeto. Pleito não aprovado
  fecha com a marca, e o GP abre outro (decisão D3).

#### Consultoria de fomento e indicação

- **Consultoria de fomento** (escrever o pleito por escopo fixo): card no quadro Acesso a Capital,
  com a marca "Consultoria". As parcelas com data vêm do Ganho, como em qualquer escopo fixo. Vai
  para Concluído depois do Resultado; com taxa de sucesso, segue até a Liberação (decisão de 25/11,
  mantida).
- **Indicação** (o parceiro conduz e paga a comissão): card no mesmo quadro, com a marca
  "Indicação", a empresa atendida e o parceiro pagador. Só acompanhamento financeiro, sem equipe
  nem horas. O GP move o card com a notícia do parceiro.

### 2c. Editais próprios

Quadro à parte, dentro do Fomento. Não há Oportunidade, orçamento nem Ganho. O pleito é o mesmo
objeto do Acesso a Capital, com a própria empresa como proponente.

**Quem move:** o responsável pelo edital ou o admin.

| Etapa | Entra quando | Sai quando | Obrigatório para avançar |
|---|---|---|---|
| **Radar** | Alguém cadastra o edital | A triagem decidiu | Financiador, edital, link, valor e prazo. Decisão: "Vamos", com responsável, ou "Não vamos", com motivo de lista fechada (vai para uma aba, como os Cancelados) |
| **Elaboração** | "Vamos" | O pleito está pronto | Valor do pleito e contrapartida |
| **Submissão** | Pleito pronto | Protocolado | Data e protocolo |
| **Resultado** | Protocolado | Resultado final | Aprovado, com valor, ou Não aprovado, com motivo |
| **Contratação** | Aprovado | Termo assinado | Assinatura, valor, vigência, cronograma de liberação e o **projeto de execução criado** |
| **Execução** | Projeto criado | O projeto concluiu e a última parcela foi liberada | Liberações lançadas e prestações parciais entregues |
| **Prestação de contas** | Fim da vigência | A prestação final foi entregue | Data da entrega e aceite do financiador |
| **Concluído** | Prestação aceita | — | — |

- **O card guarda:** financiador, edital, modalidade, link, prazo, responsável, valores (pleito,
  aprovado, contratado), contrapartida, protocolo, vigência, cronograma de liberação, datas das
  prestações de contas e o projeto de execução ligado.
- **Triagem:** motivos de "Não vamos": sem aderência, não elegível, contrapartida alta, sem equipe
  ou prazo, outro.
- **Projeto de execução:** nasce na Contratação, criado pelo admin a partir do card (nome, GP,
  datas, valor e parcelas do cronograma). É um projeto de Dev. de Software da linha Projetos
  (decisão de 25/11), no Portfólio de projetos, com as fases de sempre.
- **Horas antes do contrato:** vão para uma atividade interna, como a pré-venda (decisão D5).

| O card do Fomento mostra do projeto | O card do projeto mostra do Fomento |
|---|---|
| Fase, GP e data de fim | Financiador e edital |
| Horas e custo realizados × valor contratado | Valor contratado, liberado e a liberar |
| | Próxima prestação de contas, no sino |

### O que se reaproveita e o que é novo

| Reaproveita | Como |
|---|---|
| Pipeline, BANT, orçamento e Ganho | Sem mudança. O Ganho só muda o destino, pela linha do serviço |
| Projeto e a ficha dele | O card do Fomento aponta para o projeto: equipe, horas, custos, parcelas, NF, conciliação e P&L |
| Catálogo | `service_lines.portfolio = 'fomento'` decide o módulo; o serviço diz o quadro |
| Parcelas e comissões | A taxa de sucesso gera parcela do projeto; o repasse, comissão por parcela |
| Cancelado, sino e filtros por linha e serviço | US-0095, US-0037 e US-0048 |

| Novo | Motivo |
|---|---|
| Etapas do Fomento | As fases do Portfólio (Planejamento → Entrega de Valor → Encerramento) não descrevem um ano-base nem um pleito |
| Card filho do projeto (ano-base, pleito) | Dois anos-base do mesmo contrato andam ao mesmo tempo; um contrato pode ter mais de um pleito |
| Lançamento de sucesso (benefício utilizado, parcela liberada) | A receita depende de um fato, não de uma data: a parcela só existe depois dele |
| Edital e pleito próprio | Não há cliente, Oportunidade nem Ganho |

## 3. Receita e financeiro

| Caso | Previsão | Vira parcela a faturar quando | Repasse |
|---|---|---|---|
| **Lei do Bem** (percentual) | Benefício esperado × percentual × chance, nos períodos em que o cliente recolhe | O GP lança o benefício utilizado do período: valor × percentual em vigor no mês | — |
| **Acesso a Capital** (percentual) | Até contratar: valor do pleito × percentual × chance. Depois: cronograma × percentual, cheia | O GP lança a parcela liberada: valor × percentual | Comissão paga do orçamento, proporcional à parcela, devida quando a Origami recebe |
| **Indicação** | Pleito × percentual do parceiro × percentual da Origami | O GP lança a parcela liberada que o parceiro informa: valor × os dois percentuais | — (o parceiro é quem paga) |
| **Parte fixa e Consultoria** | Parcelas com data, do Ganho | Já nascem no Ganho | Como hoje |
| **Edital próprio** | Cronograma de liberação | A liberação é lançada, no projeto de execução, sem NF | — |

- **Depois da parcela, nada muda:** NF emitida, recebida, conciliação com o Conta Azul pelo CNPJ de
  faturamento e P&L realizado pela receita recebida (US-0033, US-0093).
- **Gerado × recebido:** o card mostra o que a Origami gerou (benefício utilizado, valor liberado)
  e o que recebeu (decisão de 24/11).
- **P&L do projeto:** o projetado usa a previsão acima; o realizado, as parcelas recebidas. Horas e
  custos são os do projeto, e a margem é por contrato.
- **Quem fatura define o modelo, sem estrutura nova:** a Origami fatura o cliente e paga o parceiro
  = Percentual + comissão paga (custo). O parceiro fatura e paga a Origami = Comissão por indicação.
- **Portfólio:** os projetos de Fomento saem dos indicadores do Portfólio de projetos. O Fomento
  ganha os seus: potencial em carteira, receita ponderada, faturado e recebido.
- **Edital próprio:** subvenção entra como receita do projeto de execução. Crédito é dívida: o Pulse
  só acompanha valor e parcelas (decisão D8).

## 4. Respostas para "Para refinar"

| Item do README | Recomendação | Porquê |
|---|---|---|
| Lei do Bem: um card por ano-base ou o mesmo card renovado? | **Um card por ano-base, dentro do mesmo projeto.** A renovação é um registro no card do ano que fecha e abre o seguinte | Dois anos-base andam juntos e têm benefício, percentual e receita próprios; um card só não fica em duas colunas. As duas decisões de 25/11 passam a valer: o contrato é o mesmo (terceira rodada) e cada ano tem seu card (quinta e sexta) |
| Em que etapa a Oportunidade sai e o que leva? | **No Ganho**, com tudo do orçamento aceito (lista na 2a) | A US-0093 já cria o projeto e já declara o pipe Fomento para clientes. Uma regra só de saída para Projetos e Fomento, sem passagem paralela |
| Quais etapas tem cada quadro e quem move? | Tabelas da 2b. **Move o GP do projeto ou o admin** | Mantém as colunas de 25/11 e acrescenta duas: Parecer (há prazo para contestar) e Contratação (passam meses entre o resultado e o dinheiro) |
| Fomento próprio: o card de execução nasce junto? O que um mostra do outro? | **Não. Nasce na Contratação.** Tabela da 2c | Antes do contrato não há o que executar, e a maioria dos editais triados não vira projeto |
| Como a receita entra no financeiro e no P&L? | **Pelas parcelas do projeto**, geradas a cada lançamento de sucesso (seção 3) | Usa NF, recebimento, conciliação e P&L que já existem. O novo é só o fato que cria a parcela |

## 5. Decisões para o Victor

| # | Pergunta | Opções (**recomendada** em negrito) |
|---|---|---|
| D1 | Lei do Bem: como fica o card a cada ano? | **A) Um card por ano-base, no mesmo projeto** · B) Um projeto novo por ano-base · C) Um card só, renovado |
| D2 | Em que ponto o fomento do cliente sai do Pipeline? | **A) No Ganho, como em Projetos** · B) Antes, em Proposta |
| D3 | Cliente com mais de um pleito no mesmo contrato: | **A) Um card por pleito** · B) Um card por contrato, que volta para Edital |
| D4 | Edital próprio: quando nasce o projeto de execução? | **A) Na Contratação** · B) No Resultado aprovado · C) Junto com o card, na triagem |
| D5 | Horas de escrever o pleito próprio, antes do contrato: | **A) Atividade interna** · B) No projeto de execução, criado antes |
| D6 | Quando a taxa de sucesso vira parcela a faturar? | **A) A cada lançamento (benefício utilizado, parcela liberada)** · B) De uma vez (fim do ano-base, assinatura do contrato) |
| D7 | Previsão de receita antes do resultado: | **A) Ponderada pela chance do serviço** · B) Cheia · C) Nenhuma, até contratar |
| D8 | Dinheiro do edital próprio no P&L: | **A) Subvenção é receita do projeto; crédito só é acompanhado** · B) Nada entra como receita · C) Tudo entra |
| D9 | Parecer do MCTI na Lei do Bem: | **A) Coluna Parecer, antes de Concluído** · B) Conclui no envio do FORMP&D; o parecer vira marca |
| D10 | Coluna Contratação, entre Resultado e Liberação: | **A) Sim, nos dois quadros de pleito** · B) Não, fica dentro de Resultado |
| D11 | Quem move os cards? | **A) O GP do projeto ou o admin; no edital próprio, o responsável** · B) Qualquer pessoa da equipe |
| D12 | Migração dos ativos de Lei do Bem: quais anos-base ganham card? | **A) 2026 e os anteriores com FORMP&D ou parecer pendente** · B) Só de 2026 em diante |

### Respostas do Victor Couto (05/12/2026)

| # | Resposta |
|---|---|
| D1 | Um card por ano-base, no mesmo projeto. **Pediu protótipo antes de seguir** ([`prototipos/esteira-de-fomento.html`](prototipos/esteira-de-fomento.html)). |
| D2 | No Ganho, como em Projetos. |
| D3 | Um card por pleito. |

**Direção nova (05/12/2026):** separar o "comercial" do Fomento, que é a busca de editais. Vender
fomento a cliente continua no Comercial (Oportunidades). O protótipo desenha assim, a confirmar:

- **Fomento › Editais:** a busca. Um quadro só, Radar → Elaboração → Submissão → Resultado, com os
  pleitos próprios e os dos clientes que contrataram Acesso a Capital (filtro por proponente). O
  Resultado aprovado faz o papel do Ganho: o card sai de Editais e entra no Portfólio.
- **Fomento › Portfólio:** o que está contratado. Lei do Bem por ano-base (Levantamento → Apuração →
  FORMP&D → Parecer → Concluído) e Acesso a Capital por pleito (Contratação → Liberação → Prestação
  de contas → Concluído).
- **Em aberto:** Lei do Bem e Acesso a Capital na mesma tela, com um quadro para cada, ou em duas
  telas do menu. O protótipo mostra as duas formas. Recomendação: mesma tela.
- **Muda na seção 2:** o quadro "Editais próprios" deixa de ser à parte; o pleito próprio usa os
  mesmos dois quadros, com a marca de proponente.

## 6. Épico e histórias, na ordem de entrega

Épico **Fomento** (ordem 4 do roadmap). Cada linha é uma história pequena; os números de US são
dados ao escrever.

| Ordem | Fatia | História |
|---|---|---|
| 1.1 | Mínimo para usar | Menu Fomento com os quadros Lei do Bem e Acesso a Capital, as etapas e o card (ano-base ou pleito) ligado ao projeto: o GP move, e o card abre a ficha do projeto |
| 1.2 | | Os ativos de Fomento ganham o seu card e saem do Portfólio de projetos. O histórico não se move: o projeto é o mesmo |
| 1.3 | | Passagem Comercial → Fomento: o Ganho de serviço de Fomento cria o card na primeira etapa do quadro certo |
| 1.4 | | Lei do Bem: o GP abre o card de um ano-base, com o percentual e o benefício esperado |
| 1.5 | | Lei do Bem: lançar o benefício utilizado, que gera a parcela a faturar |
| 1.6 | | Acesso a Capital: dados do pleito e o obrigatório de cada etapa, até o Resultado |
| 1.7 | | Acesso a Capital: contratação, cronograma e parcela liberada, que gera a parcela a faturar e o repasse |
| 2.1 | Fechar o ciclo | Lei do Bem: o card nasce sozinho em 1º de janeiro, e a renovação é registrada no card |
| 2.2 | | Lei do Bem: prazo do FORMP&D, envio e parecer, com pendência no sino |
| 2.3 | | Indicação: card só financeiro, com atendida, pagador e parcelas por liberação (hoje o Ganho cria uma parcela só) |
| 2.4 | | Consultoria de fomento no quadro, concluída depois do Resultado |
| 2.5 | | Indicadores do Fomento e previsão no P&L: potencial, ponderada, faturado e recebido |
| 3.1 | Editais próprios | Radar: cadastrar o edital e triar ("Vamos" ou "Não vamos", com motivo) |
| 3.2 | | Pleito próprio, da Elaboração ao Resultado |
| 3.3 | | A Contratação cria o projeto de execução, e os dois cards mostram um ao outro |
| 3.4 | | Liberações e prestações de contas do edital próprio |

**Depois, com feedback e métricas:** aviso automático de parecer pelos lotes do MCTI que o Pulse já
carrega (`fomento-publico.md`); busca automática de editais; edital do Radar oferecido a cliente,
abrindo Oportunidade; prestação de contas por rubrica; taxa de aprovação e tempo por etapa.

## Pontos de atenção

- **1º de janeiro de 2027:** o card do ano-base 2027 nasce em menos de um mês. Até a 2.1 entrar, o
  GP abre o card de 2027 à mão (1.4).
- **Trava da US-0093:** projeto criado pelo Ganho só aceita parcela nova por aditivo. O lançamento
  de sucesso precisa de um caminho próprio no banco. ADR antes do código.
- **Capacidades:** definir na matriz quem vê e quem edita o Fomento. O edital próprio não tem
  projeto até a Contratação, então `projeto:editar` não basta.
- **Pagador do edital próprio:** hoje projeto faturável exige cliente (ADR-0049). Para a subvenção
  entrar como receita do projeto de execução, o financiador precisa ser o pagador; senão o projeto
  fica interno e a subvenção aparece só no card do Fomento. Decidir junto com a D8.
- **Produto vendido a outras contas:** o tipo de quadro (por ano-base, por pleito) fica no serviço
  do catálogo, não no nome "Lei do Bem". "Editais próprios" serve a qualquer conta.
- **Meu Ninho:** no refino de 25/11 é exemplo de Consultoria de fomento (pleito para a FINEP); no
  pedido deste refino, é edital da própria Origami. Confirmar antes da migração.
- **Subvenção da FINEP** (ativo listado na US-0094): confirmar se é pleito de cliente ou edital
  próprio.
- **Planejamento guiado (US-0039) e linha de base (US-0094)** em projeto de Fomento: fora desta
  proposta. Decidir ao escrever a 1.1.

## Fontes

Consultadas por busca em 05/12/2026; servem para fundamentar etapas e marcos, não como regra do
sistema.

- [MCTI — Lei do Bem](https://www.gov.br/mcti/pt-br/acompanhe-o-mcti/lei-do-bem) e
  [publicação de lote do ano-base 2023, com o prazo de contestação](https://www.gov.br/mcti/pt-br/acompanhe-o-mcti/lei-do-bem/arquivo/pdf/Publicacao11LOTEAB2023.pdf)
- [Agência Gov — FORMP&D do ano-base 2024 até 30/09/2025](https://agenciagov.ebc.com.br/noticias/202509/empresas-devem-comprovar-investimentos-em-inovacao-ate-30-de-setembro)
- [BNDES — etapas do financiamento](https://www.bndes.gov.br/wps/portal/site/home/financiamento/guia/etapas)
- [FAPEMIG — FAQ do Compete Minas 2025](https://fapemig.br/media/FAQ_Compete_Minas-2025.pdf)
