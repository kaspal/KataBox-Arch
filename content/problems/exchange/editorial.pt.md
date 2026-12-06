# Solução comentada

## Para onde vai a carga

Toda requisição é uma ordem: 10.000 por segundo. Um matcher gasta 0,5 ms em cada uma e a escreve no livro de ofertas Redis. Do momento em que o stream entrega uma ordem até o matcher terminar, passam cerca de 3 ms: o salto, o casamento e a ida e volta ao Redis.

Um stream entrega uma mensagem por partição de cada vez, então uma partição casa cerca de 330 ordens por segundo. 48 partições casam cerca de 16.000 por segundo, e 128 cerca de 42.700. Uma instância Go do gateway segura 64 requisições a 5 ms cada, cerca de 12.800 por segundo. Na abertura, chegam quatro vezes as ordens, 40.000 por segundo: isso exige pelo menos 4 instâncias de gateway e cerca de 120 partições.

## O design de referência

O Order gateway, 6 instâncias Go atrás de um Network Load Balancer, publica cada ordem em um stream Kafka, o Order log, com 128 partições. Dois cartões de matchers Celery o consomem, Matchers A e Matchers B, cada um com 12 instâncias na concorrência padrão do Celery, 8: 96 vagas por cartão, 192 no total. Os dois escrevem em um livro de ofertas Redis com TTL de 86.400 segundos. Isso custa cerca de US$ 2.314 por mês, principalmente os matchers: 24 instâncias a US$ 70 são US$ 1.680. 10.000 ordens por segundo são cerca de 26 bilhões de mensagens por mês, mas o Kafka (Amazon MSK) é cobrado por broker, não por mensagem: o stream é um broker a US$ 153. Em uma sessão normal o p95 é de cerca de 19 ms, com o gateway e os matchers cerca de 16% ocupados.

"O mercado abre" roda quatro vezes o tráfego por 10 segundos, a partir dos 20 segundos, e permite um p95 de 1 s e um p99 de 3 s. 40.000 ordens por segundo cabem abaixo do teto de 128 partições, e 6 instâncias de gateway aguentam cerca de 76.800 por segundo, então não se forma fila acumulada: o p95 continua em cerca de 19 ms.

"Um matcher morre" derruba o primeiro cartão Worker, Matchers A, aos 20 segundos e para sempre, em uma execução de 90 segundos, e permite um p95 de 100 ms e um p99 de 1 s. Matchers B pega todas as ordens novas na hora; as 96 vagas dele casam cerca de 32.000 por segundo. O punhado de ordens que A segurava continua atribuído a ele até o timeout de sessão do stream (o padrão do Kafka, 45 segundos) acabar, e depois vai para B. Elas são algumas dezenas de cerca de 900.000, muito menos que 1 em 100, então nem o p95 (cerca de 19 ms) nem o p99 (cerca de 26 ms) se mexem.

## Por que a primeira tentativa falha

Uma primeira tentativa comum usa 3 instâncias de gateway, 48 partições e um cartão de matchers com 8 instâncias: 64 vagas, por cerca de US$ 984 por mês. Ela passa em "Uma sessão normal" com o mesmo p95 de cerca de 19 ms; os matchers ficam cerca de 47% ocupados.

Na abertura, ela fica curta duas vezes. 3 instâncias de gateway aguentam cerca de 38.400 ordens por segundo, um pouco abaixo das 40.000 que chegam, e 48 partições casam só cerca de 16.000. A fila acumulada cresce durante os 10 segundos inteiros: cerca de 16% das ordens falham e o p95 chega a cerca de 6,4 s.

Quando o único cartão de matchers dela morre, nada é casado a partir dos 20 segundos: cerca de 67% das ordens contam como erros e o p95 chega a cerca de 99 segundos. Nenhuma ordem se perde; o stream guarda todas.

## O que o simulador deixa de fora

Bolsas reais casam cada ativo em uma única thread em memória, em ordem estrita de preço e tempo, normalmente sem um broker no caminho, e as latências delas são em microssegundos. Os milissegundos do simulador mostram a forma do design, não os números absolutos. Justiça e ordenação dentro de um ativo também não são simuladas. O timeout de sessão é um compromisso real (longo demais e as ordens de um consumidor morto esperam; curto demais e um consumidor que só está lento por um momento é expulso do grupo), mas aqui ele atrasa ordens de menos para aparecer nos percentis.

## Coisas para testar

- Junte os dois cartões de matchers em um cartão de 24 instâncias e execute o teste do matcher de novo. Mesmas vagas, mesmo custo, resultado diferente.
- Junte os dois cartões de matchers em um cartão de 24 instâncias e execute "Um matcher morre". Mesmas vagas, mesmo custo, um resultado muito diferente.
- Mantenha 128 partições, mas reduza o gateway para 3 instâncias. Veja qual parte da abertura ainda quebra.
