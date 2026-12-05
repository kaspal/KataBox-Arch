# Solução comentada

## Onde a quebra aparece

O canário envia eventos com um campo renomeado de 20 s a 50 s, em um quarto das mensagens de pedido. A 300 pedidos por segundo, isso dá 30 × 300 × 0,25 = 2.250 eventos quebrados. A pergunta é onde cada um é percebido.

Com uma Queue simples, longe da causa. O Orders service publica, a Queue aceita, e o pedido é respondido como sucesso. O problema começa do lado do outro time: um Invoice worker não consegue ler o evento, a Queue o reentrega três vezes (cada entrega custa ao worker os seus 100 ms), e então ele vai para a Dead-Letter Queue. Todo pedido quebrado termina lá, sem fatura, até o time de Faturamento encontrá-lo, corrigi-lo e reprocessá-lo. Nada se mexe nos dashboards do time de Pedidos.

Com o esquema verificado ao publicar, o evento quebrado nunca entra na Queue. Ele é recusado enquanto a requisição do pedido ainda espera a resposta, então o erro aparece no Orders service, durante o próprio canário dele, onde um rollback resolve. Os workers do time de Faturamento só veem eventos que batem com o contrato.

A recusa tem um preço: um pedido recusado é um erro. 2.250 pedidos recusados entre as 54.000 requisições do teste são cerca de 4,2%, acima do limite de 1%. Mas a quebra é por mensagem: uma instância canário a envia, uma antiga não. Uma nova tentativa do pedido recusado é uma requisição nova, e ela chega a uma instância antiga três vezes em quatro. Com 2 novas tentativas, um pedido só falha se as três tentativas forem quebradas: uma em 64, cerca de 140 pedidos, cerca de 0,26% do teste.

## O design de referência

Um AWS ALB envia as requisições da loja web a 2 App Servers Go (o Orders service) e 2 Generic Microservices (a Billing API). O Orders service publica cada pedido em uma Queue RabbitMQ com "Validar esquemas ao publicar (registro de esquemas)" ligado. 8 Invoice workers Celery a consomem e gravam as faturas em um Billing database PostgreSQL, que a Billing API lê. Uma Dead-Letter Queue continua ligada à Queue para falhas que não têm nada a ver com o contrato. As Novas tentativas da loja web estão em 2.

Ele custa cerca de US$ 1.195 por mês: US$ 560 pelos Invoice workers, US$ 260 pelo PostgreSQL, US$ 140 cada pelo Orders service e pela Billing API, US$ 70 pelo RabbitMQ e US$ 25 pelo ALB. A Dead-Letter Queue não custa nada enquanto fica vazia.

Em "Um dia normal" o p95 fica em cerca de 235 ms, sem erros: uma fatura é gravada algumas centenas de milissegundos depois do pedido. Os Invoice workers ficam cerca de 60% ocupados. São 8 porque 300 faturas por segundo, cada uma segurando um slot por cerca de 0,13 s com a escrita no banco, mantêm cerca de 38 slots ocupados, e 2 workers de 8 slots (o padrão) teriam só 16.

"O canário do time de Pedidos renomeia um campo em um quarto das mensagens por 30 s" recusa cerca de 2.980 publicações (os pedidos quebrados e as novas tentativas quebradas). Cerca de 0,26% das requisições falham, abaixo do limite de 1%, nada vai para a fila de mensagens mortas, nada se perde, e o p95 fica em cerca de 254 ms.

Por que as duas mudanças: sem as novas tentativas da loja web, a validação de esquemas sozinha dá cerca de 4,16% de erros no canário, porque todo pedido quebrado é respondido como falha. Novas tentativas sozinhas não ajudam uma Queue simples: a publicação dá certo, então não há o que tentar de novo, e os pedidos quebrados ainda vão para a Dead-Letter Queue.

Para o desafio de custo, a busca encontrou um design que passa em todos os testes por cerca de US$ 775 (65% da referência). O desafio é chegar a 65% do custo da referência: a referência mantém folga em todas as camadas, e outros produtos são mais baratos.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o design que os times tinham: os mesmos cards, uma Queue RabbitMQ simples com uma Dead-Letter Queue, e a loja web sem novas tentativas. Ela custa os mesmos US$ 1.195 e passa em "Um dia normal" com um p95 de cerca de 235 ms.

No canário ela não reporta erro nenhum. O Orders service publica os eventos quebrados e responde todo pedido como sucesso. Do lado do Faturamento, cada evento quebrado falha quatro vezes e vai para a fila de mensagens mortas: cerca de 2.269 pedidos terminam na Dead-Letter Queue, contra um limite de 0. As reentregas também custam aos Invoice workers cerca de 14 pontos de tempo ocupado (cerca de 74% em vez de 60%), e o p95 sobe para cerca de 385 ms. Sem a Dead-Letter Queue é pior: os mesmos 2.269 pedidos se perdem.

Adicionar novas tentativas a este design não muda nada: cerca de 2.269 pedidos ainda vão para a fila de mensagens mortas, porque a publicação nunca falhou.

A questão é esta: um contrato de dados só vale alguma coisa se for verificado onde os dados são produzidos. Um consumidor que encontra a quebra só pode tentar de novo e estacionar as mensagens, e a limpeza cai no time que não a causou. Verificada ao publicar, a quebra é um erro no próprio deploy do produtor, pequeno o bastante para tentar de novo e barulhento o bastante para fazer rollback.

## O que o simulador deixa de fora

O registro de esquemas aqui é uma propriedade da Queue: uma verificação ao publicar que não custa nada. Um registro real (Confluent Schema Registry, AWS Glue Schema Registry) é um serviço separado que a biblioteca cliente do produtor chama e guarda em cache; ele pode ficar lento ou fora do ar, e isso não é modelado. Regras de compatibilidade (backward, forward, full) também não são modeladas: uma mensagem simplesmente bate ou não com o contrato. O canário é modelado por mensagem, como uma parcela das publicações do Orders service, e não por instância; uma nova tentativa é um sorteio novo, que é como uma nova tentativa atrás de um Load Balancer costuma cair. O rollback do time de Pedidos é fixo em 30 s: o simulador não o deixa mais rápido quando os erros estão visíveis, que é o benefício real em produção. Reprocessar as mensagens mortas não é simulado.

## Coisas para tentar

- Desligue a validação de esquemas na referência e execute o canário. Para onde vão os pedidos quebrados, e o que o Orders service vê?
- Defina as Novas tentativas da loja web em 0 na referência. Compare a taxa de erros com o que a fórmula 2.250 ÷ 54.000 dá.
- Remova a Dead-Letter Queue da primeira tentativa e execute o canário de novo.
