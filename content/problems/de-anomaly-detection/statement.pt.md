# Alertas de anomalias em turbinas

## O produto

Você cuida do backend de monitoramento de uma empresa de energia eólica: 1.500 turbinas com 20 sensores cada, 30.000 sensores no total (vibração, temperatura do rolamento, passo das pás e assim por diante). Cada sensor mantém uma conexão MQTT aberta com o seu IoT Broker e envia um ponto a cada 10 segundos. Cada ponto é pontuado por um classificador de anomalias que o seu time treinou, e guardado com a sua pontuação em um Time-Series Database; os engenheiros de plantão recebem um alerta a partir da pontuação guardada. Um rolamento falhando precisa disparar o seu alerta em até 1 segundo depois do ponto. Duas coisas dão errado na vida real. Em uma tempestade, os sensores passam para amostragem rápida e enviam 5 vezes mais pontos, justamente quando as anomalias mais importam. E de vez em quando uma atualização de firmware acrescenta um rótulo que não deveria, e o número de séries dispara.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 3.000 pontos/s e 30.000 sensores conectados |
| Latência p95 | 1 s ou menos, do ponto até a sua pontuação no banco de dados (a latência do alerta) |
| Taxa de erros | 1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Sensores conectados | 95% ou mais em cada segundo |
| Orçamento | US$ 7.600 por mês |

## O tráfego

Há dois tipos de requisição:

- **Sensores conectados por MQTT**. 30.000 sensores mantêm uma conexão MQTT com um IoT Broker, conectados desde o início. O seu backend não envia nada a eles neste problema.
- **Pontuar e guardar um ponto** (100% dos pontos, 3.000 por segundo). No simulador, um ponto entra por um App Server: pense nele como a ponte que tira cada publicação do broker. Dali ele pode passar por um stream opcional até um consumidor (um Stream Processor ou um worker). Quem processa o ponto chama um cartão Model Inference com o Tipo de modelo em Classificador, e depois grava o ponto e a sua pontuação em um Time-Series Database. Sem um stream, o próprio App Server faz as duas chamadas. A latência é o tempo do ponto até a sua gravação no banco de dados (conclusão), não a resposta do App Server.

O classificador lê uma janela curta de features para cada ponto: cerca de 30 tokens de entrada (percentil 95 de 60), e uma pontuação de saída. Ele roda nas suas próprias GPUs com NVIDIA Triton; mantenha as configurações do flavour (Tipo de modelo Classificador, 64 Slots de lote por GPU) e escolha as Instâncias. O banco de dados acompanha 300.000 séries: 10 por sensor.

O seu time usa um único tamanho de nó para o Time-Series Database. Mantenha estas duas configurações em cada cartão Time-Series Database, porque é isso que o nó pelo qual você paga consegue fazer:

- **Pontos por segundo**: 20.000 por instância.
- **Limite de séries**: 1.000.000 por instância (o padrão). As séries são distribuídas igualmente entre as instâncias. Acima do limite, um nó grava quatro vezes mais devagar, e acima do dobro do limite ele recusa as gravações.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **Uma tempestade: os sensores enviam 5 vezes mais pontos** e **Uma atualização de firmware multiplica as séries por 8**. O seu design precisa passar nos três. Um teste roda 60 segundos, então uma tempestade ou um firmware ruim dura 20 segundos nele em vez de horas.
