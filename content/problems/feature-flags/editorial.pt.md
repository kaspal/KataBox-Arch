# Solução comentada

## Para onde vai a carga

A 60.000 requisições/s com 99,9% de leituras, cerca de 59.940 requisições/s são leituras de flags e só umas 60 são mudanças. Com 20.000 flags, cada flag muda em média uma vez a cada 333 segundos, enquanto os populares são lidos milhares de vezes por segundo. Os 20.000 flags de 1 KB cabem em uns 20 MB. É o formato perfeito para um cache: pequeno, quente e raramente alterado.

Sem ele, cada leitura é uma consulta ao banco de dados. Um membro do PostgreSQL trabalha 100 consultas por vez a cerca de 5 ms cada, umas 20.000 por segundo, então mesmo um primário e uma réplica juntos ficam muito abaixo de 60.000. Os App Servers também sentem: cada um segura seu slot enquanto espera o cache e o banco de dados, então um banco de dados lento enche os slots deles.

## O design de referência

Um Load Balancer ALB distribui o tráfego entre 10 App Servers Go, a Flags API. Cada um lê primeiro um Cache Redis, com o TTL definido em 3 segundos; uma falha de cache lê o PostgreSQL e preenche o cache. O PostgreSQL roda como um primário e uma réplica ligados por uma aresta Replicate; as mudanças vão para o primário. Isso custa cerca de US$ 1.269 por mês, com um p95 perto de 20 ms e cerca de 1% de leituras desatualizadas em um dia normal, a maioria pelo atraso da réplica.

O TTL é a lição. Com 3 segundos, um flag em cache nunca fica mais de 3 segundos atrás da sua última mudança, e o banco de dados ainda vê só um pequeno fluxo de falhas de cache. "Uma tempestade de mudanças" multiplica as mudanças por 5, para cerca de 300 por segundo, então cada flag muda mais ou menos uma vez por minuto. Mais leituras caem na janela logo após uma mudança, e as leituras desatualizadas sobem para cerca de 2,4%, ainda abaixo do limite de 5%. Com 5 segundos chegariam a cerca de 5,4%, logo acima. "O banco de dados de configuração cai por 20 s" derruba o primário do PostgreSQL aos 20 segundos por 20 segundos, permitindo 1% de erros e 99% de disponibilidade. O cache continua respondendo pelos flags que guarda, então só algumas falhas de cache e as mudanças falham: cerca de 0,17% das requisições.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design sem o cache: o ALB, 10 App Servers Go e o PostgreSQL primário e a réplica. Cada leitura vira uma consulta. Os dois membros não aguentam 60.000 consultas por segundo, os slots dos App Servers se acumulam esperando por eles, e cerca de 49% das requisições falham mesmo em "Um dia normal", com um p95 perto de 205 ms. A tempestade de mudanças não é melhor, e com o primário fora cerca de 59% falham. Suas leituras quase nunca são desatualizadas, já que não há cópia em cache para envelhecer, só um pouco de atraso da réplica, mas metade delas nunca chega.

## O que experimentar

- Volte o TTL para o padrão de 300 segundos e rode "Uma tempestade de mudanças". Uma mudança agora leva minutos para aparecer, e o limite de leituras desatualizadas falha.
- Defina o TTL em 1 segundo e rode "O banco de dados de configuração cai por 20 s". Mais falhas de cache chegam ao banco de dados, e mais delas falham enquanto ele está fora.
- Reduza os App Servers para 5 e veja se o p95 se mantém.
