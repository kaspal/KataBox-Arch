# Solução comentada

## Para onde vai a carga

No pico, 6.400 requisições por segundo leem os 100 primeiros e 1.600 enviam uma pontuação. Os dados em si são minúsculos: 50 rankings de 100 entradas cada. O que torna isso difícil é a frequência com que esses poucos dados são acessados, e o tamanho de cada leitura. Toda leitura retorna 32 KB.

Um SQL Database paga por esse tamanho. Um resultado maior leva mais tempo, cerca de 1,5 vez uma consulta pequena aqui, e segura uma conexão o tempo todo. O PostgreSQL tem 100 conexões, e toda escrita também precisa de uma.

## O design de referência

Um Load Balancer distribui o tráfego entre quatro App Servers Go. Eles leem e gravam em um Cache Redis usado como armazenamento, sem TTL, então toda leitura é respondida pelo próprio Redis e nada expira. O Redis executa cada comando em cerca de 0,01 ms em uma única thread, por volta de 100.000 operações por segundo, muito acima do que este jogo pede.

Uma aresta Replicate liga o primário a uma réplica, o que forma um cluster com um tempo de failover de 2 s. Quatro App Servers deixam folga para o tráfego dobrar. O design custa cerca de US$ 329 por mês.

## Por que a primeira tentativa quebra

Uma primeira tentativa natural mantém os mesmos quatro App Servers e usa o PostgreSQL como armazenamento. Em um dia normal ela passa com um p95 perto de 35 ms.

O teste oculto "O torneio termina" é onde ela falha. Por 20 s, os envios de pontuação vão a cinco vezes o ritmo habitual e todo o tráfego dobra. As consultas pesadas dos 100 primeiros e a enxurrada de escritas disputam as mesmas 100 conexões. Elas acabam, as requisições ficam na fila, e cerca de 33% falham. O Redis aguenta a mesma rajada sem esforço.

O outro teste oculto, "O armazenamento reinicia", derruba o primário do armazenamento por 10 s e permite até 8% de erros. As verificações de saúde percebem o primário morto em 2 a 4 s, e a réplica é promovida depois do failover de 2 s. As requisições só falham nesse intervalo: cerca de 2,7% de erros no total. Sem uma réplica, o armazenamento some pelos 10 s inteiros.

## Coisas para tentar

- Remova a réplica e execute o teste de reinício de novo. Compare a taxa de erros com o limite de 8%.
- Reduza para dois App Servers e observe o fim do torneio.
- Mantenha o PostgreSQL, mas coloque um Cache com um TTL curto na frente das leituras dos 100 primeiros. Veja o que ainda chega ao banco de dados quando o torneio termina.
