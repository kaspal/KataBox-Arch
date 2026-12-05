# Solução comentada

## Para onde vai a carga

Com 3.000 requisições por segundo, 60% são pontuações e 40% são eventos: 1.800 pontuações e 1.200 eventos por segundo. Cada pontuação espera cerca de 20 ms pelo modelo, então 1.800 × 0,02 s mantém cerca de 36 pontuações em andamento no modelo, e o mesmo número de slots da API ocupados esperando por ele. É um trabalho leve para duas GPUs.

Os testes ocultos mudam esses números. Na Black Friday, o tráfego triplica por 30 segundos: 5.400 pontuações por segundo, cerca de 108 em andamento, e 3.600 eventos por segundo, 150 por segundo para cada uma das 24 partições. Quando o modelo fica 80 ms mais lento, uma pontuação leva cerca de 100 ms: sozinho isso já passa do p95 de 60 ms, e 1.800 × 0,1 s mantém cerca de 180 pagamentos esperando ao mesmo tempo. A questão é quanto tempo a API está disposta a esperar.

## O design de referência

Os servidores parceiros (B2B) mandam toda requisição a um AWS ALB, que a distribui entre 6 instâncias de API Go com Timeout da chamada de 30 ms. Para uma pontuação, a API lê as características do cartão em um cache Redis com 16 GB de Memória e depois chama um card Model Inference NVIDIA Triton com 2 instâncias e Tipo de modelo em Classificador. Para um evento, a API publica em um stream Apache Kafka com 24 Partições; o Apache Flink, com 2 instâncias, o consome e grava as características atualizadas no mesmo Redis. Isso custa cerca de US$ 2.401 por mês, e as GPUs são a maior parte: o Triton custa US$ 1.468, a API US$ 420, o Redis US$ 195, o Kafka US$ 153, o Flink US$ 140 e o ALB US$ 25. Em um dia normal, o p95 é de cerca de 28 ms, sem erros, e as GPUs ficam cerca de 13% ocupadas.

"O servidor do modelo fica lento" acrescenta 80 ms a toda chamada ao modelo a partir dos 20 segundos, por 30 segundos. Com o Timeout da chamada, a API para de esperar depois de 30 ms: uma pontuação atrasada é descartada e as regras decidem, então o pagamento ainda é bem-sucedido. O p95 sobe para cerca de 44 ms, sem erros.

"Black Friday" triplica o tráfego a partir dos 15 segundos, por 30 segundos. Há espaço para isso em todo lugar: o p95 fica em cerca de 28 ms, sem erros.

Não há desafio de custo para este problema. As duas GPUs são mais da metade da conta, e o design mais barato encontrado que passa em todos os testes ainda ficou em cerca de 84% da referência, acima do teto do desafio.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é exatamente o mesmo design sem Timeout da chamada. Custa os mesmos US$ 2.401, passa em "Um dia normal" com um p95 de cerca de 28 ms e também passa em "Black Friday".

Quando o modelo fica lento, ela quebra: cerca de 8,7% de erros e um p95 de cerca de 1,6 s. Sem limite, todo pagamento espera os 80 ms extras pela sua pontuação. Cada pagamento em espera segura um slot da API, os slots enchem, as requisições novas ficam na fila atrás deles, e muitas falham. O passo do modelo sempre foi opcional, mas nada dizia à API para desistir dele.

A lição é esta: uma chamada de ML em linha precisa de um orçamento de latência. Um timeout com uma alternativa por regras mantém o checkout rápido quando o modelo está lento. Fora isso, os dois designs são idênticos; uma configuração faz a diferença.

## O que o simulador deixa de fora

A precisão do modelo não é simulada, nem a qualidade da alternativa por regras: um pagamento decidido pelas regras conta o mesmo que um pontuado pelo modelo. O frescor das características, quão tarde as atualizações do Flink chegam ao Redis, não é medido. Valores de pagamento e chargebacks também não são simulados.

## Coisas para experimentar

- Remova o Timeout da chamada e execute "O servidor do modelo fica lento" de novo. Observe os slots da API encherem enquanto o modelo está lento.
- Defina o Timeout da chamada como 15 ms, abaixo dos 20 ms habituais do modelo, e execute "Um dia normal". Quantos pagamentos agora são decididos pelas regras?
- Reduza o Triton para 1 instância e execute "Black Friday". Observe quão ocupada a GPU fica e se o p95 se mexe.
