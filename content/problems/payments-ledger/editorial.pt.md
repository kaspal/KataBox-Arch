# Solução comentada

## Para onde vai a carga

A 1.000 transferências/s, o livro-razão recebe 1.000 commits por segundo. O PostgreSQL gasta cerca de 5 ms em cada um, então cerca de 5 das suas 100 conexões ficam ocupadas: um primário tem espaço de sobra. Toda transferência também passa pelo stream e termina como uma escrita no DynamoDB, que usa três vezes a capacidade de uma leitura e é cobrada.

Um stream mantém uma mensagem por partição em andamento de cada vez. Uma mudança leva cerca de 2 ms de um projetor mais uma escrita no DynamoDB de cerca de 3 ms, então 1.000 mudanças por segundo mantêm cerca de 5 partições ocupadas, e o dobro durante uma rajada.

A velocidade não é a parte difícil. A parte difícil é que uma transferência respondida nunca pode se perder.

## O design de referência

Um Load Balancer (AWS ALB) envia as transferências para a Ledger API, 2 instâncias Go. Cada transferência recebe commit em um livro-razão PostgreSQL, e um segundo PostgreSQL é ligado a ele com uma conexão Replicar. Os dois são ligados a um stream Kafka de 32 partições por conexões de change data capture. 6 Celery Balance projectors, com tempo de serviço de 2 ms, consomem o stream e atualizam os saldos no DynamoDB. Isso custa cerca de US$ 2.891 por mês: o DynamoDB cerca de US$ 1.633, quase tudo o preço de 2,6 bilhões de escritas por mês a US$ 0,625 por milhão, e o Kafka US$ 153. O p95 até concluir é de cerca de 50 ms.

"Uma tempestade de novas tentativas" dobra o tráfego por 15 segundos a partir dos 20 segundos, e permite um p95 de 15 s. As mudanças extras esperam a vez no stream e nos projetores, e o p95 sobe para cerca de 230 ms.

"O primário do livro-razão falha no meio de uma transferência" derruba o primário PostgreSQL aos 20 segundos, de vez, em uma execução de seis minutos. Ele permite 10% de erros e 90% de disponibilidade, e nenhuma transferência perdida. As transferências falham até a réplica ser promovida, depois do tempo de failover padrão do PostgreSQL de 30 segundos: 30 de 360 segundos, cerca de 8% da execução. Esses clientes veem um erro e podem tentar de novo. Uma escrita que falhou nunca recebe commit, então não publica nada, e a réplica promovida continua publicando pela própria conexão de CDC. Nada se perde.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com um único livro-razão PostgreSQL e sem réplica, por cerca de US$ 2.631 por mês. Ela passa em "Um dia normal" e em "Uma tempestade de novas tentativas" com os mesmos números da referência.

Quando o primário morre não há nada para promover, então toda transferência falha dos 20 segundos até o fim da execução: cerca de 94% de erros. Nada confirmado se perde, mas o app de pagamentos fica fora do ar até alguém reconstruir o banco.

A lição: um erro que o cliente vê pode ser tentado de novo, mas uma transferência que foi confirmada e depois perdida não pode. O livro-razão precisa ser replicado, e os saldos são uma projeção que você sempre pode reconstruir a partir do log de mudanças dele.

## O que o simulador deixa de fora

Entrega exatamente uma vez e idempotência não são simuladas: uma transferência tentada de novo é simplesmente uma nova, sem chave para pegar a duplicata. A contabilidade de partidas dobradas também não é modelada. A replicação aqui é assíncrona, com a réplica 50 ms atrás, e mesmo assim o simulador não perde nenhuma transferência confirmada no failover. A replicação assíncrona real pode perder: as últimas transferências confirmadas antes da queda podem nunca chegar à réplica. É por isso que livros-razão reais replicam de forma síncrona, ou para um quórum, e pagam por isso com commits mais lentos.

## Coisas para testar

- Apague a conexão de CDC da réplica para o stream e execute "O primário do livro-razão falha no meio de uma transferência". As mudanças confirmadas depois da promoção não têm para onde ir.
- Volte o stream para 6 partições e execute "Uma tempestade de novas tentativas".
- Reduza o tempo de failover do livro-razão para 10 s e compare a taxa de erros.
