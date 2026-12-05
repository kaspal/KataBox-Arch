# Solução comentada

## Para onde vai a carga

Com 4.000 requisições/s, cerca de 3.200 são visualizações de produtos e cerca de 800 são pedidos. Com Zipf 1,1 sobre 50.000 produtos, um cache responde à maioria das visualizações de produtos.

Os pedidos são onde o tempo vai. Guardar o pedido leva milissegundos; a cobrança leva cerca de 300 ms na mediana e até 1,5 s na cauda. Quem faz essa chamada segura uma vaga durante todo esse tempo. Só pela mediana, 800 pedidos por segundo × 0,3 s mantêm cerca de 240 vagas ocupadas. Quando o provedor soma 2,5 s, cada cobrança leva cerca de 2,8 s, e os mesmos 800 pedidos por segundo precisam de cerca de 2.240 vagas.

## O design de referência

Um Load Balancer (AWS ALB) envia os compradores para 4 instâncias Go da Shop API, com a concorrência padrão de 64: 256 vagas. As visualizações de produtos passam em cache-aside por um Cache Redis com TTL de 60 s até o PostgreSQL, um primário e uma réplica. Um pedido é escrito no primário, depois publicado em uma Queue SQS com max_retries em 8 e uma Fila de mensagens mortas atrás dela. 12 workers de pagamento Celery, cada um com concorrência de 64, a consomem: 768 vagas. A resposta ao comprador sai assim que o pedido é guardado e posto na fila, então o p95 é de cerca de 43 ms. Isso custa cerca de US$ 4.227 por mês.

"O provedor de pagamentos fica lento" soma 2,5 s a cada chamada de pagamento a partir dos 15 segundos, por 30 segundos. As 768 vagas dos workers são menos que as 2.240 de que as cobranças lentas precisam, então uma fila acumulada se forma na Queue e se esvazia quando o provedor se recupera. Os App Servers nunca esperam o provedor, então o p95 continua em cerca de 42 ms. "Tempestade de cliques duplos (pedidos ×2)" dobra o tráfego de pedidos durante a execução inteira, para cerca de 1.600 pedidos por segundo. Cada um ainda é uma escrita rápida e uma publicação: o p95 é de cerca de 45 ms. A conta sobe para quase US$ 7.000 com as mensagens extras.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é a mesma loja sem fila: 6 instâncias Go, 384 vagas, e cada uma chama o provedor de pagamentos em linha. Custa cerca de US$ 989 por mês e passa em "Um dia normal" com p95 de cerca de 500 ms, porque todo pedido espera a cobrança. Os App Servers já ficam cerca de 89% ocupados.

Os dois testes ocultos passam disso. Quando o provedor fica lento, as cobranças precisam de cerca de 2.240 vagas e há 384. Quando os pedidos dobram, 1.600 cobranças por segundo precisam de cerca de 480 vagas só pela mediana, mais que as 384 que existem. Nos dois testes, cerca de 40% de todas as requisições são descartadas, inclusive as visualizações de produtos: elas esperam pelas mesmas vagas de App Server, e toda vaga está presa em um pagamento.

A fila não é de graça. Só o SQS custa cerca de US$ 2.537 por mês aqui, mais que o dobro da conta inteira da primeira tentativa, e os workers somam US$ 840. O que ela compra é isolamento: um provedor lento enche uma fila em vez da loja.

## O que o simulador deixa de fora

Um clique duplo no simulador realmente cria dois pedidos; o teste mede a carga extra, não a deduplicação. Um checkout real envia uma chave de idempotência para que uma repetição seja cobrada uma vez. A correção da reserva de estoque com pedidos concorrentes também não é simulada: nada verifica se há venda acima do estoque.

## Coisas para testar

- Apague a fila da referência e execute "O provedor de pagamentos fica lento". Veja as visualizações de produtos falharem junto com os pedidos.
- Reduza os workers de pagamento para 4 instâncias e execute o mesmo teste. O p95 do comprador quase não se mexe; olhe a profundidade da fila em vez disso.
