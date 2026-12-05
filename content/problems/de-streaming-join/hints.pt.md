## 1

Acompanhe um pagamento com carteira. A janela do pedido dele fecha no fim da janela mais 5 s. Quando o pagamento chega, e o que acontece com ele então? Depois pergunte o que uma janela mais longa custaria a você em atualidade e em estado.

## 2

Um pagamento com carteira chega cerca de 20 s depois do pedido na mediana e até 180 s no p99. Uma janela pequena perde quase todos eles: tudo bem enquanto as carteiras são 0,3% dos eventos, não quando são 30 vezes mais. Uma janela longa o bastante para esperar por eles quebra a meta de 45 s e guarda muito mais pedidos abertos no estado. O atraso permitido deixa um pagamento atrasado atualizar uma janela que já fechou, sem atrasar os outros resultados. Para a capacidade: 5.000 eventos por segundo a cerca de 800 por slot dão cerca de 6 slots ocupados, e 3 vezes isso durante a venda.

## 3

Mantenha o ALB, 2 App Servers Go e um Stream Apache Kafka com 32 partições. Use um Stream Processor Apache Flink com 8 instâncias (32 slots), Janela `tumbling`, Duração da janela de 10 s, Atraso do watermark de 5 s, Atraso permitido de 300 s e Estado por chave de 32 KB, com a Memória padrão.
