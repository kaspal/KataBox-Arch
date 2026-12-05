# Um assistente para os EUA e a UE

## O produto

Você tem um assistente de escrita com usuários nos Estados Unidos e na União Europeia. Um usuário envia uma mensagem, o assistente a responde palavra por palavra, e a conversa é guardada para que o usuário possa voltar a ela. Você mesmo serve um modelo de pesos abertos, com vLLM, em GPUs que aluga por mês.

Os contratos dos seus clientes da UE dizem para onde as conversas deles podem ir: **a conversa de um usuário da UE deve ser armazenada e processada somente em regiões da UE**. Isso cobre o histórico que você guarda e as GPUs que leem a mensagem e escrevem a resposta: o local de processamento do modelo também conta. A regra vale também em um dia ruim, quando um banco de dados faz failover ou uma região é perdida.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 30 mensagens/s |
| Tempo até o primeiro token, p95 | 1 s ou menos |
| Latência p95 (a resposta inteira) | 15 s ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Histórico da UE armazenado, ou mensagens da UE respondidas, fora da UE | nunca (0 violações de residência) |
| Orçamento | US$ 12.000 por mês |

## O tráfego

- **Um usuário dos EUA envia uma mensagem** (60%).
- **Um usuário da UE envia uma mensagem** (40%). O histórico e a chamada ao modelo dela devem ficar em regiões da UE.

As duas seguem o mesmo caminho. A requisição pode passar por um card DNS e um Load Balancer e chega aos seus App Servers. Eles salvam a mensagem do usuário no histórico da conversa (uma escrita em um banco de dados), chamam um card Model Inference para obter uma resposta de chat e salvam a resposta (uma segunda escrita). Uma mensagem envia cerca de 800 tokens ao modelo (a pergunta e a conversa recente; 2.000 no p95) e recebe de volta uma resposta típica de cerca de 250 tokens (600 no p95).

Uma resposta leva vários segundos para chegar inteira, então a janela do chat (o card Client) espera por ela até 30 s: defina o Timeout do Client como 30.000 ms.

## Regiões e residência

Desenhe uma moldura de região para cada região de nuvem que você usar, e dê à região uma **Tag de residência** no inspetor dela: `eu` para uma região da UE, `us` para uma dos EUA. Cada vez que um banco de dados, cache ou fila armazena ou serve a mensagem de um usuário da UE, e cada vez que um card Model Inference responde a uma, o teste verifica a região em que o card está: fora de uma região com a tag `eu`, isso é uma violação de residência. Um card fora de qualquer região conta como fora.

Nada roteia uma mensagem da UE sozinho: um card DNS distribui os usuários entre as regiões atrás dele, sejam dos EUA ou da UE, e um App Server alterna entre os cards Model Inference aos quais está ligado. O seu design precisa garantir que, onde quer que uma mensagem seja servida, o histórico que ela escreve acabe na UE e a GPU que a responde esteja na UE. As mensagens dos usuários dos EUA podem ser armazenadas e respondidas em qualquer lugar.

Uma chamada de uma região para outra leva cerca de 70 ms em cada sentido no simulador.

## As suas GPUs e o seu banco de dados

Use cards Model Inference **vLLM on GPU** e mantenha as velocidades do card como estão: o primeiro token chega depois de 200 ms mais o tempo de ler o prompt a 5.000 tokens por segundo, e então uma resposta sozinha é escrita a 80 tokens por segundo. Uma GPU escreve até **Slots de lote por GPU** respostas ao mesmo tempo, e com um lote cheio cada resposta é escrita à metade da velocidade. O seu modelo e a memória das conversas cabem em no máximo **64 respostas ao mesmo tempo em uma GPU**: mantenha Slots de lote por GPU em 64 ou menos. As **Instâncias** de um card vLLM são as GPUs dele; cada GPU custa US$ 734 por mês, e um card pode falhar inteiro.

O histórico é guardado em PostgreSQL. A sua equipe de plataforma o opera com failover automático ajustado para promover uma réplica 10 s depois de perder o primário: defina o **Tempo de failover** dos cards SQL Database como 10 s. As réplicas são cards SQL Database ligados ao primário com conexões Replicar.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **A região do banco de dados do histórico fica fora do ar** e **Um dia de auditoria só com a UE: o primário do banco de dados falha, e depois a região para onde ele passou**. No teste de auditoria, toda mensagem vem de um usuário da UE, com a mesma taxa total. O primeiro teste oculto dura 5 minutos e a auditoria 7,5 minutos; cada um permite 8% de erros e 92% de disponibilidade enquanto as coisas fazem failover, mas nenhuma violação de residência. O seu design precisa passar nos três.
