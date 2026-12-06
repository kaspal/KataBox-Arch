## 1

Conte os pontos por segundo em uma tempestade, e quanto tempo cada um espera pela sua pontuação. Quem chama o classificador segura um slot durante toda essa espera. Depois conte as séries que cada nó do banco de dados guarda, e multiplique por 8.

## 2

Se o App Server pontua cada ponto em linha, os slots dele ficam presos enquanto o modelo trabalha, então uma tempestade os enche e os pontos são recusados. Coloque um stream depois do App Server e deixe um consumidor chamar o classificador e gravar no banco de dados: o App Server só publica. O consumidor passa a maior parte do tempo esperando, então dê a ele threads que sejam baratas de segurar enquanto esperam. Depois dimensione o classificador para a tempestade, não para o dia normal: uma GPU que falta em uma tempestade atrasa todos os alertas. Para as séries, mais instâncias do banco de dados guardam cada uma uma parte menor; planeje-as para que 8 vezes as séries ainda fiquem abaixo do limite de cada nó.

## 3

Envie os pontos do App Server Go (2 instâncias) para um Stream Apache Kafka com 384 partições. Um Worker Celery (6 instâncias, Concorrência 64 por instância, Tempo de serviço 1 ms) consome dele, chama o NVIDIA Triton com 4 instâncias e grava em um Time-Series Database InfluxDB com 3 instâncias de 20.000 pontos por segundo cada. Mantenha os sensores conectados a um IoT Broker EMQX com as 2 instâncias padrão.
