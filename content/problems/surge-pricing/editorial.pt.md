# Solução comentada

## Para onde vai a carga

No pico, chegam 2.400 consultas de preço por segundo e cerca de 100 eventos de demanda. As consultas são a carga, e elas fazem pouquíssimas perguntas diferentes: há 3.000 áreas, e o multiplicador de uma área só precisa mudar a cada poucos segundos. Calculá-lo de novo para cada passageiro repete a mesma contagem milhares de vezes.

Em SQL essa contagem custa cerca de 20 ms. 2.400 consultas por segundo a 20 ms mantêm cerca de 48 conexões ocupadas em média; um cartão PostgreSQL tem 100. Quando um show termina, chegam três vezes as consultas, e elas precisam de mais conexões do que um cartão tem.

Contar onde os eventos chegam inverte isso. Cerca de 100 eventos por segundo alimentam uma contagem de um minuto por área, atualizada a cada 10 segundos, e cada consulta de preço vira uma leitura de cache de um número que já está calculado.

## O design de referência

Um AWS ALB envia o tráfego a 2 App Servers Go. Uma consulta de preço lê o multiplicador da área em um Cache Dragonfly usado como armazenamento. Um evento de demanda é publicado em um Stream Apache Kafka; um Stream Processor Apache Flink (2 instâncias) o consome com uma janela deslizante de 60 s e deslocamento de 10 s, um watermark de 5 s e um atraso permitido de 60 s, e grava o resultado de cada área no Cache Dragonfly. Custa cerca de US$ 482 por mês: US$ 153 pelo Kafka, US$ 140 pelo Flink, US$ 140 pelos App Servers, US$ 25 pelo ALB e US$ 24 pelo Dragonfly.

Em "Uma sexta à noite normal" o p95 fica em cerca de 23,6 ms, sem erros e sem eventos perdidos. O Flink fica cerca de 2% ocupado, mesmo com uma janela deslizante fazendo seis vezes o trabalho por evento (60 s ÷ 10 s): 100 eventos por segundo é muito pouco para ele.

"A rede celular do estádio está sobrecarregada" envia dez vezes os eventos de celulares com sinal fraco. Menos de 0,1% dos eventos em janelas ficam atrasados. O p95 sobe para cerca de 5,2 s, porque os eventos, medidos até o resultado da sua janela, agora são uma parte maior do tráfego; o teste admite 30 s.

"Um show termina: três vezes as consultas de preço" triplica o tráfego a partir dos 20 s, por 30 s, e deixa as áreas populares mais quentes (Zipf 1,4). Cada consulta ainda é uma leitura de cache: o p95 se mantém em cerca de 23,6 ms, sem erros, e os App Servers ficam cerca de 28% ocupados.

Props alteradas em relação ao padrão:
- **Janela: Sliding** (padrão Nenhum). Uma contagem de um minuto, atualizada a cada 10 s (a duração da janela e o deslocamento padrão), mantém o preço dentro dos 10 segundos que o enunciado permite. Uma janela fixa de 60 s atualiza o preço uma vez por minuto, e os resultados dela saem até 65 s depois de um evento: no teste do sinal fraco o p95 desse design fica em cerca de 30,05 s, logo acima do limite.
- **Atraso permitido: 60 s** (padrão 0). Ele corresponde ao atraso de 60 s no p99 dos celulares com sinal fraco. Com 0, entre 3% e 10% dos eventos em janelas ficam atrasados mesmo em uma noite normal, porque o atraso mediano de 8 s dos celulares com sinal fraco passa do watermark de 5 s. Com 20 s, o teste do sinal fraco deixa entre 1% e 3% atrasados, acima do limite.
- **Dragonfly em vez de Redis.** Quando um deslocamento termina, o resultado de cada área é gravado de uma vez. O Redis atende um comando de cada vez e descarta parte de cada rajada da sua fila: o design ainda passa, com cerca de 0,001% de erros, mas descarta milhares de gravações em cada teste. O Dragonfly é multi-thread, pelo mesmo preço, e recebe as rajadas sem descartes.

Para o desafio de custo, um design de prova custa cerca de US$ 186, 38% da referência. Ele mantém a mesma forma e as mesmas configurações de janela com 1 App Server, um Cache Dragonfly de 0,5 GB, uma única instância Flink e o Amazon Kinesis com 1 shard em vez do Kafka: cerca de 100 eventos por segundo precisam de muito pouco, e o Kinesis cobra por shard. A referência mantém o Kafka e dois de cada para ter folga e poder perder uma instância.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum mantém tudo no PostgreSQL: o mesmo ALB e os mesmos App Servers, um job Flink sem janela que copia cada evento para o banco de dados, e consultas de preço que contam o último minuto da área em SQL. Custa cerca de US$ 718 e passa nos dois testes visíveis: em uma noite normal o p95 fica em cerca de 73 ms, e o banco de dados fica cerca de 62% ocupado.

Quando o show termina, três vezes as consultas gastam cada uma cerca de 20 ms no mesmo banco de dados. O banco de dados fica cerca de 80% ocupado ao longo do teste e cheio durante o pico, os App Servers esperam por ele até os slots se esgotarem (cerca de 81% ocupados), e cerca de 34,7% de todas as requisições falham, com um p95 de cerca de 322 ms.

Adicionar uma réplica de leitura e 4 App Servers passa, mas custa cerca de US$ 1.118, acima do orçamento. E cada uma dessas leituras ainda recalcula um número que muda a cada poucos segundos.

A lição é esta: quando muita gente lê um valor que poucos eventos mudam, calcule-o uma vez por mudança, onde os eventos chegam, e sirva o resultado como uma leitura simples. Uma janela dá forma à contagem (o último minuto, atualizado a cada 10 s) e o atraso permitido decide quanto tempo ela espera pelos celulares lentos.

## O que o simulador deixa de fora

O próprio multiplicador, uma função da demanda e dos motoristas livres, não é calculado: o simulador conta eventos por área e mede o tempo das gravações. Sistemas reais de preço dinâmico também suavizam o multiplicador entre áreas vizinhas e ao longo do tempo, para que ele não dê saltos. A atualização de um evento atrasado é gravada com o próximo resultado e não é medida nem cobrada separadamente. A contagem em SQL tem um tempo fixo por consulta; uma real cresce com o tráfego da área. Passageiros e motoristas no simulador são só requisições: o pareamento e a reserva estão em Corridas compartilhadas.

## Coisas para experimentar

- Defina a janela como Tumbling e rode "A rede celular do estádio está sobrecarregada". Compare o p95.
- Defina o atraso permitido em 0 e rode "Uma sexta à noite normal".
- Troque o cache para Redis e veja os descartes dele em cada teste.
