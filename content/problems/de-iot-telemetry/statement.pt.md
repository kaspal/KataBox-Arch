# Telemetria de uma frota IoT

## O produto

Você cuida do backend de 25.000 medidores inteligentes de energia. Cada medidor mantém uma conexão MQTT aberta com o seu IoT Broker e envia uma leitura a cada 10 segundos. As leituras chegam a um Time-Series Database, e a equipe de operações as acompanha em dashboards ao vivo: uma leitura deve aparecer em até 2 segundos. Os medidores são baratos e as redes deles não são boas, então duas coisas acontecem na vida real. Uma área inteira perde a rede móvel, e quando ela volta todo medidor envia as leituras que guardou enquanto estava offline. E de vez em quando uma atualização de firmware acrescenta às leituras um rótulo que não deveria, e o número de séries dá um salto.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.500 leituras/s e 25.000 medidores conectados |
| Latência p95 | 2 s ou menos, da leitura até o banco de dados |
| Taxa de erros | 1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Medidores conectados | 95% ou mais em todo segundo |
| Orçamento | US$ 2.600 por mês |

## O tráfego

Há dois tipos de requisição:

- **Dispositivos conectados via MQTT**. 25.000 medidores mantêm uma conexão MQTT com um IoT Broker, conectados desde o início. Seu backend não lhes envia nada neste problema.
- **Gravar uma leitura** (100% das leituras, 2.500 por segundo). No simulador, uma leitura entra por um App Server: pense nele como a ponte que tira cada publicação do broker. Dali ela pode passar por um stream opcional até um worker, e termina como uma escrita em um Time-Series Database. Sem stream, o App Server faz ele mesmo a escrita. A latência é o tempo da leitura até a escrita dela no banco de dados (conclusão), não a resposta do App Server.

O banco de dados acompanha 250.000 séries: 10 por medidor (potência, tensão, temperatura e assim por diante).

Sua equipe usa um único tamanho de nó para o Time-Series Database. Mantenha estas duas configurações em todo card Time-Series Database, porque é isso que o nó pelo qual você paga consegue fazer:

- **Pontos por segundo**: 4.000 por instância. Acima disso, as escritas esperam na fila do nó, e quando a fila está cheia elas são recusadas.
- **Limite de séries**: 1.000.000 por instância (o padrão). As séries são distribuídas por igual entre as instâncias. Acima do limite um nó grava quatro vezes mais devagar, e acima do dobro do limite ele recusa as escritas.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **A frota se reconecta depois de uma queda de rede** e **Uma atualização de firmware multiplica as séries por 10**. Seu design precisa passar nos três.
