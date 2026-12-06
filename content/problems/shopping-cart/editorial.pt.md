# Solução comentada

## Para onde vai a carga

A 6.000 rps, 3.600 requisições por segundo são visualizações de carrinho, 1.800 são mudanças no carrinho e 600 são finalizações de compra. As visualizações podem vir de um cache; as 2.400 escritas por segundo precisam chegar ao primário do PostgreSQL.

A multidão cai na camada de aplicação. Cada requisição ocupa uma vaga do app por pelo menos os seus 40 ms de trabalho, mais o tempo que espera pelo cache ou pelo banco de dados. Quando a liquidação começa, o tráfego sobe para 5 vezes o pico, 30.000 rps, e o grupo de autoscaling adiciona instâncias para acompanhar. Uma instância Spring Boot com concorrência 200 tem um pool de 200 threads, e cada thread que fala diretamente com o PostgreSQL mantém uma conexão aberta. Então cada instância que o grupo adiciona traz mais 200 conexões, e o PostgreSQL aceita no máximo 1.700. 8 instâncias mantêm 1.600 conexões; uma 9ª leva a 1.800, acima do limite.

Então a pergunta não é só quantas instâncias do app você precisa, mas quantas conexões com o banco de dados elas trazem junto.

## O design de referência

Um AWS ALB envia os compradores para App Servers Spring Boot com concorrência 200 e 40 ms de trabalho por requisição, dentro de um AWS Auto Scaling Group com mínimo de 6 instâncias, máximo de 24, utilização-meta de 60% e atraso para escalar de 20 s. As visualizações de carrinho seguem o padrão cache-aside por um Cache Redis com 8 GB de memória e TTL de 600 s. Toda chamada ao banco de dados passa por um Connection Pooler PgBouncer em modo por transação com 800 conexões com o banco de dados, até um PostgreSQL com 2 shards.

Isso custa cerca de US$ 1.093 por mês em um dia normal: US$ 520 do PostgreSQL, US$ 420 dos App Servers, US$ 98 do Redis, US$ 30 do PgBouncer e US$ 25 do ALB. Durante a liquidação sobe para cerca de US$ 1.263 conforme o grupo escala, ainda bem abaixo do orçamento de US$ 1.800. Em "Uma tarde normal" o p95 fica em cerca de 117 ms, sem erros, e os App Servers ficam cerca de 40% ocupados.

O pool é o que deixa a camada de aplicação crescer. Não importa quantas instâncias o grupo execute, o PostgreSQL vê no máximo as 800 conexões do PgBouncer. No modo por transação, uma conexão é emprestada a uma requisição só durante a sua transação e depois volta ao pool, então 800 conexões atendem muito mais threads do app, a maioria das quais está fazendo outra coisa a cada momento.

"A liquidação começa" sobe o tráfego de 1 a 5 vezes o pico ao longo de 180 s. O grupo continua adicionando instâncias, o pool fica em 800, e o p95 fica em cerca de 117 ms, sem erros.

"Uma oferta relâmpago ao meio-dia" sobe o tráfego de uma vez para 2,5 vezes o pico aos 20 s e o mantém assim pelo resto da execução de 120 s. O piso de 6 instâncias tem folga suficiente para aguentar o degrau enquanto o grupo cresce atrás dele: o p95 fica em cerca de 117 ms, sem erros.

Não há desafio de custo neste problema. O design mais barato que encontramos que passa em todos os testes custou cerca de 93% da referência: o banco de dados é quase metade da conta, e toda escrita precisa dele.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design sem o pool: os App Servers se conectam diretamente ao PostgreSQL, e o mínimo do grupo é de 4 instâncias. Custa cerca de US$ 923 por mês. Passa em "Uma tarde normal": 4 × 200 = 800 conexões, bem abaixo de 1.700.

Também passa em "Uma oferta relâmpago ao meio-dia", com um p95 de cerca de 138 ms: a 2,5 vezes o pico, o grupo só precisa de cerca de 7 instâncias, 1.400 conexões.

"A liquidação começa" é onde ela quebra. A partir de cerca de 120 s, o grupo passa de 8 instâncias, e 9 × 200 = 1.800 conexões é mais do que as 1.700 do PostgreSQL. O banco de dados recusa as novas conexões, e as requisições que precisavam delas falham: 3% por segundo no começo, depois 9%. Ao longo de toda a execução, 4,0% das requisições falham, acima do limite de 1%. Escalar, justamente o que deveria aguentar a liquidação, é o que a quebra.

A lição é esta: fazer autoscaling da camada de aplicação multiplica as conexões com o banco de dados. Um pool como o PgBouncer ou o RDS Proxy mantém um conjunto fixo de conexões com o banco de dados, não importa quantas instâncias do app existam, e o pooling por transação compartilha cada conexão entre muitas requisições.

## O que o simulador deixa de fora

A persistência do Redis não é simulada, nem a perda de carrinhos quando o Redis falha; aqui toda mudança no carrinho é gravada no PostgreSQL. Sessões e verificações de estoque na finalização da compra não são modeladas. O próprio pool nunca falha, prepared statements no modo por transação não causam problemas, e abrir uma conexão não leva tempo.

## Coisas para testar

- Remova o cartão do PgBouncer, ligue os App Servers diretamente ao PostgreSQL e execute a liquidação. Observe a taxa de erros quando o grupo passar de 8 instâncias.
- Baixe as Conexões com o banco de dados do pool para 200 e execute a liquidação de novo. O pool vira uma fila na frente do PostgreSQL?
- Sem pool, defina o Máximo de instâncias do grupo como 8. Os erros de conexão desaparecem, e o que acontece com o p95 no lugar deles?
