# Solução comentada

## Para onde vai a carga

Com 50 requisições por segundo, cerca de 39 são arquivos normais, 1 é um arquivo gigante e 10 são consultas de status. O upload é barato: o App Server escreve o arquivo no S3, publica uma mensagem e responde. O trabalho está nos Workers, que seguram uma vaga enquanto interpretam o arquivo (100 ms), o leem do S3 (50 ms) e escrevem as linhas no PostgreSQL (cerca de 25 ms para 256 KB). Com saltos e caudas lentas, um arquivo normal segura uma vaga por cerca de 0,2 s, e um gigante por 25 vezes isso, cerca de 5 s. Um dia normal mantém cerca de 39 × 0,2 + 1 × 5 ≈ 13 vagas ocupadas.

Os testes ocultos mudam as duas metades. "Um parceiro envia um mês de arquivos gigantes" multiplica os arquivos gigantes por 20, para 20 por segundo durante o minuto inteiro: cerca de 39 × 0,2 + 20 × 5 ≈ 108 vagas ocupadas, oito vezes um dia normal. "O primário do banco de dados morre" derruba o primário do PostgreSQL aos 20 segundos de uma execução de 2 minutos, e ele nunca volta. Toda escrita falha até uma réplica ser promovida, cerca de 30 segundos depois, e todo arquivo que chega nesse tempo precisa esperar.

## O design de referência

O servidor do parceiro chama 2 App Servers Go. Eles escrevem cada arquivo no Amazon S3, publicam uma mensagem em uma Queue Amazon SQS e leem o PostgreSQL para as consultas de status. A fila tem "Máximo de novas tentativas" em 8: as esperas somam 1 + 2 + 4 + 8 + 16 + 32 + 32 + 32 = 127 segundos, muito mais que um failover. Uma Fila de mensagens mortas está conectada a partir da fila com Publicar. 16 Workers Celery com concorrência de 8 (128 vagas) consomem a fila, leem o arquivo do S3 e escrevem no PostgreSQL. O PostgreSQL está conectado com Replicar a um segundo PostgreSQL, com o tempo de failover padrão de 30 s. Isso custa cerca de US$ 2.472 por mês: US$ 1.120 dos Workers, US$ 566 do S3, US$ 126 do SQS, US$ 140 dos App Servers e US$ 260 de cada PostgreSQL. Um dia normal tem p95 de cerca de 489 ms, sem erros e sem arquivos perdidos.

Durante os arquivos gigantes, os Workers ficam cerca de 87% ocupados e o p95 é de cerca de 7,2 s, principalmente o trabalho dos próprios arquivos gigantes. O mês custa mais nesse ritmo (US$ 2.826), já que o S3 e o SQS cobram por requisição.

"O primário do banco de dados morre" permite um p95 de 45 s, 2% de erros e 98% de disponibilidade. Por cerca de 2 segundos, até os health checks perceberem, as leituras de status ainda vão para o primário morto e algumas falham; depois a réplica as atende. As escritas falham até a réplica ser promovida, cerca de 30 segundos depois da queda. Cada arquivo que falhou volta para a fila e é tentado de novo: os primeiros a falhar, aos 20 s, passam na nova tentativa aos 51 s, cerca de 31 s atrasados. O p95 é de cerca de 31,9 s, com 0,149% de erros e nenhum arquivo perdido. A Fila de mensagens mortas continua vazia: remova-a e execute o teste de novo, e mesmo assim nada se perde.

Não há desafio de custo para este problema: a busca encontrou um design a 90% do custo da referência, não abaixo dos 80% de que um desafio precisa.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é o mesmo caminho com 3 Workers Celery (24 vagas), as 3 novas tentativas padrão da fila, nenhuma Fila de mensagens mortas e um PostgreSQL. Custa cerca de US$ 1.302 por mês e passa em "Um dia normal" com o mesmo p95 de cerca de 489 ms; os Workers dela ficam 57% ocupados.

Com os arquivos gigantes, 24 vagas enfrentam cerca de 108 vagas de trabalho. Os Workers ficam 99% ocupados, a fila cresce o minuto inteiro, e o p95 passa de um minuto.

Quando o primário morre, não há nada para promover. Toda consulta de status falha dali em diante, com 16,9% de erros. Todo arquivo falha na escrita, é tentado de novo depois de 1, 2 e 4 segundos, e então se perde. Os Workers continuam 93% ocupados com escritas que não podem dar certo, a fila se acumula atrás deles, e no fim 1.794 arquivos se perdem e o p95 passa de um minuto. Mesmo com uma réplica, 3 novas tentativas não bastam: 7 segundos de espera acabam muito antes de um failover de 30 segundos terminar, e cerca de 380 arquivos se perdem. Uma Fila de mensagens mortas também não a salva: os mesmos 380 arquivos esperam na Fila de mensagens mortas, e o teste falha por causa deles, porque um arquivo na fila de mensagens mortas é um arquivo não carregado.

A lição é esta: uma fila não deixa o trabalho seguro sozinha. As novas tentativas precisam durar mais que a falha que você espera, o banco de dados precisa de uma cópia que possa assumir, e os Workers precisam de espaço para os maiores arquivos, não para o médio.

## O que o simulador deixa de fora

O avaliador conta os arquivos que acabam na Fila de mensagens mortas, mas reenviá-los não é simulado: na vida real, alguém precisa encontrar cada um e enviá-lo de novo.

Interpretar e carregar são um único passo do Worker aqui: um carregador real faria streaming do arquivo, o escreveria em lotes e tornaria cada lote idempotente, para que uma nova tentativa não insira as mesmas linhas duas vezes. Linhas duplicadas, cargas parciais e arquivos malformados não são simulados. Um arquivo gigante é modelado como 25 vezes o trabalho em cada passo, não como um arquivo de um tamanho específico. O conteúdo das linhas nunca é verificado.

## Coisas para testar

- Mantenha 8 novas tentativas, mas remova a réplica, e execute "O primário do banco de dados morre". Depois reduza o "Máximo de novas tentativas" para 5 (31 s de espera) e depois para 4, com a réplica de volta.
- Reduza os Workers para 12 e execute os arquivos gigantes de novo. Depois tente um grupo de escalonamento automático.
- Defina o tempo de failover do PostgreSQL em 10 s e veja como o p95 do failover muda.
