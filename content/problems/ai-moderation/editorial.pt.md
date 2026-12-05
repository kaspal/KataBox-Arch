# Solução comentada

## Para onde vai a carga

Com 1.500 publicações por segundo, cada publicação passa pelo classificador uma vez. Uma publicação típica tem cerca de 40 tokens: o Triton leva cerca de 5 ms para começar e lê o texto a cerca de 5.000 tokens por segundo, então uma verificação leva cerca de 5 + 8 = 13 ms (cerca de 23 ms para uma publicação longa de 90 tokens). Assim, 1.500 × 0,013 s mantém cerca de 20 publicações em andamento. Uma instância de GPU tem 64 Slots de lote, então em um dia normal ela fica cerca de um terço ocupada.

Os testes ocultos mudam isso. "Uma publicação viraliza" multiplica o tráfego por 5 a partir dos 15 segundos, por 30 segundos: 7.500 publicações por segundo, cerca de 98 em andamento, mais do que os 64 slots de uma instância. "Um servidor do modelo é perdido" derruba o primeiro card Model Inference aos 20 segundos, e ele não volta. Toda publicação enviada a esse card não tem para onde ir.

## O design de referência

Um AWS ALB manda as publicações para 4 App Servers Go. Eles chamam dois cards Model Inference NVIDIA Triton, cada um com 2 Instâncias, Tipo de modelo em Classificador e os 64 Slots de lote por GPU padrão, e distribuem as chamadas entre os dois. Isso custa cerca de US$ 3.241 por mês: US$ 1.468 por card Triton, US$ 280 pelos App Servers e US$ 25 pelo ALB. As GPUs são a maior parte da conta. Um dia normal tem um p95 de cerca de 36 ms sem erros, e cada card Triton fica cerca de 8% ocupado.

As 2 instâncias de cada card não estão lá para o dia normal. Cada card tem 128 slots, o suficiente para levar sozinho o pico viral inteiro (cerca de 98 publicações em andamento). Durante "Uma publicação viraliza", os dois cards o dividem, e o p95 fica em cerca de 37 ms sem erros.

"Um servidor do modelo é perdido" permite 3% de erros e 97% de disponibilidade. O design falha em cerca de 1,7% das publicações, todas nos 2 segundos, mais ou menos, antes de os health checks perceberem o card morto: até lá, metade das chamadas ainda vai para ele. Depois disso, toda chamada vai para o outro card, que leva a carga inteira com cerca de um terço dos slots, e o p95 fica em cerca de 36 ms.

Para o desafio de custo, um design de prova fica em 53% do custo da referência, abaixo da meta de 55%. Ele mantém dois cards Triton, com uma instância cada, e 3 App Servers. Juntos, os dois cards de uma instância ainda têm 128 slots para o pico, e qualquer um deles leva sozinho um dia normal; do que ele abre mão é da folga para perder um card durante um pico.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é a mesma borda e os mesmos App Servers com um único card NVIDIA Triton com 1 instância. Em um dia normal ele fica cerca de um terço ocupado e parece superdimensionado. Custa cerca de US$ 1.039 e passa em "Um dia normal" com um p95 de cerca de 36 ms.

Quando uma publicação viraliza, cerca de 98 publicações querem um slot ao mesmo tempo e a instância tem 64. O resto espera na fila, a fila enche, e publicações são descartadas: cerca de 32% de erros na execução (cerca de 40% de cada segundo do pico), com um p95 de cerca de 519 ms. Uma segunda instância nesse card levaria o pico.

Quando o servidor do modelo é perdido, não há um segundo. Toda publicação a partir dos 20 segundos falha: cerca de 67% de erros na execução. Mais instâncias no mesmo card não ajudariam, porque o card inteiro se foi.

A lição é esta: uma camada de GPU que parece ociosa em um dia médio está dimensionada para a média. Dimensione-a para o pico repentino, e divida-a em pelo menos dois servidores de modelo para que perder um seja um soluço curto.

## O que o simulador deixa de fora

A precisão do classificador não é simulada: uma publicação conta como verificada quer o rótulo esteja certo ou errado, e nada aqui mede falsos positivos ou publicações que escaparam. Não há fila de revisão para as publicações que o classificador sinaliza, nem uma alternativa que segure uma publicação para depois. Um grupo de autoscaling não pode conter um card Model Inference no simulador, então a camada do modelo aqui tem tamanho fixo; um nó de GPU novo real também precisa iniciar e carregar o modelo antes de servir, e isso não é simulado. Imagens, vídeo e o armazenamento da publicação também não são simulados.

## Coisas para experimentar

- Dê 2 instâncias ao card Triton da primeira tentativa e execute "Uma publicação viraliza". Depois execute "Um servidor do modelo é perdido" de novo.
- Reduza os dois cards Triton para 1 instância e execute o pico. Observe quão ocupados os slots ficam.
- Defina os Slots de lote por GPU da primeira tentativa como 32 e execute "Um dia normal". Quão perto do limite ele chega?
