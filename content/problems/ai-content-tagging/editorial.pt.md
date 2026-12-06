# Solução comentada

## Para onde vai a carga

Todo upload faz três chamadas: uma escrita no Object Storage, uma chamada ao classificador e uma escrita das etiquetas. O classificador é a única lenta. No Triton uma chamada leva cerca de 5 ms para começar, depois lê cerca de 600 tokens a cerca de 5.000 tokens por segundo (120 ms), depois escreve sua resposta de um token: cerca de 130 ms no total. A 250 uploads por segundo isso mantém cerca de 33 fotos em andamento, então a única instância de GPU e seus 64 Slots de lote ficam cerca de meio ocupados em um dia normal. Ela consegue terminar no máximo cerca de 64 ÷ 0,13 ≈ 480 fotos por segundo.

O teste oculto, "Meia-noite do Ano-Novo", triplica o tráfego do segundo 20 ao segundo 60: 750 uploads por segundo durante 40 segundos. São cerca de 270 por segundo a mais do que a GPU consegue terminar. Algo tem que esperar. O design decide o que espera: o upload do usuário ou as etiquetas.

## O design de referência

Um AWS ALB envia os uploads para 2 App Servers Go. Cada um grava a foto no Amazon S3 e publica uma mensagem em uma Queue RabbitMQ, e a requisição do usuário termina. 2 Celery Workers com a Concorrência por instância aumentada de 8 para 64 consomem a fila, chamam um card NVIDIA Triton (1 instância, Tipo de modelo Classificador, os 64 Slots de lote por GPU padrão) e gravam as etiquetas no DynamoDB.

A concorrência é aumentada porque um worker segura seu slot durante a chamada de 130 ms ao classificador: com os 8 slots padrão, 2 Workers têm 16 slots, e alimentariam a GPU com só cerca de 120 fotos por segundo. Com 128 slots eles mantêm os 64 slots da GPU cheios sempre que há fila acumulada. Um slot de worker passa a maior parte do tempo esperando a GPU, então os slots extras não mudam o preço dos Workers.

Custa cerca de US$ 4.845 por mês: US$ 3.321 para o S3 (as escritas de 250 fotos por segundo), US$ 734 para a GPU Triton, US$ 415 para o DynamoDB, US$ 140 cada para os App Servers e os Workers, US$ 70 para o RabbitMQ e US$ 25 para o ALB. Em um dia normal a GPU e os Workers ficam cada um cerca de 52% ocupados, o p95 até a conclusão é de cerca de 508 ms, e não há erros.

À meia-noite, a fila recebe as fotos extras conforme chegam. Os App Servers continuam só gravando no S3 e publicando, então nenhum upload falha. A GPU trabalha no máximo e processa a fila acumulada durante e depois do pico: as etiquetas chegam atrasadas, com um p95 até a conclusão de cerca de 22 s (no máximo cerca de 23 s em 20 seeds, abaixo do limite de 60 s do teste), e nenhuma foto se perde. A GPU fica cerca de 85% ocupada ao longo de toda a execução. Ela foi dimensionada para um dia comum e nunca precisou crescer.

Para o desafio de custo, a busca de prova não encontrou nada abaixo de 92% do custo da referência (US$ 4.443): as escritas das fotos e a única GPU são a maior parte da conta, e o design precisa das duas. Este problema não tem desafio de custo.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia chama o classificador a partir do App Server, dentro do upload: o mesmo ALB e 2 App Servers Go, S3, um card Triton e DynamoDB, sem a fila e os Workers. Custa cerca de US$ 4.635. Em um dia normal parece melhor que a referência: o p95 é de cerca de 316 ms, porque nada espera em uma fila, e não há erros.

À meia-noite ela quebra. A GPU consegue terminar cerca de 480 fotos por segundo e chegam 750, então as chamadas ficam na fila na GPU. Cada upload em espera mantém seu slot de App Server, então os 128 slots dos App Servers também enchem, e novos uploads são descartados na porta: cerca de 18,4% de todos os uploads falham, e os App Servers descartam cerca de 9.200 deles. A etiqueta nunca foi o que o usuário estava esperando, mas o upload falhou por causa dela.

Fazer o design em linha sobreviver custa mais do que parece. Uma segunda instância Triton (US$ 5.369 no total) ainda faz falhar cerca de 9,1% dos uploads, porque os slots dos App Servers são o próximo limite; são necessárias 2 instâncias Triton e 4 App Servers (US$ 5.509) para aguentar o pico em linha. É uma GPU paga o mês inteiro para ficar ocupada alguns minutos por ano.

A questão é esta: trabalho pelo qual o usuário não espera pertence a uma fila. Assim um pico vira um atraso no trabalho em segundo plano em vez de erros em primeiro plano, e a camada cara pode ser dimensionada para um dia comum.

## O que o simulador deixa de fora

A precisão do classificador não é simulada, e os pixels das fotos também não: uma foto é um tamanho em tokens. Miniaturas, detecção de duplicatas, o índice de busca construído a partir das etiquetas e o app mostrando "etiquetas pendentes" não são modelados. O preço da GPU é um valor didático para um servidor da classe g5.xlarge, e seu tempo por foto vem do Tempo até o primeiro token e da Velocidade do prompt do card. A fila guarda toda mensagem que aceita; os limites de memória ou disco de uma fila real não são atingidos neste teste.

## Coisas para testar

- Remova a fila e os Workers da referência e ligue os App Servers à GPU e ao DynamoDB. Rode "Meia-noite do Ano-Novo" e observe os descartes dos App Servers.
- Volte os Workers para 8 slots cada e rode "Um dia normal". Onde a fila acumulada se forma?
- Dê à primeira tentativa 2 instâncias Triton e rode o teste oculto de novo. Qual card é o limite agora?
