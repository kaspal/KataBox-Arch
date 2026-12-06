## 1

Para onde vai o histórico de um usuário da UE em um dia normal, e para onde vai depois que o banco de dados faz failover? E qual GPU responde a uma mensagem da UE, em um dia normal e quando uma região é perdida? Uma réplica é onde o trabalho do primário vai parar quando ele é perdido, e uma região de standby é onde o tráfego vai parar: as duas precisam obedecer à mesma regra que o primário. Quando uma região inteira é perdida, as GPUs dela vão junto, e o que sobra precisa levar todas as mensagens.

## 2

O card DNS manda usuários da UE para todas as regiões atrás dele, e um App Server alterna entre todos os cards Model Inference aos quais está ligado. Então toda GPU que um App Server alcança, e toda região para onde o card DNS pode mandar usuários, precisa estar em uma região com a tag `eu`. Um pool de GPUs em us-east responderia a mensagens da UE, em um dia normal ou depois de um failover. Usuários dos EUA podem ser respondidos na UE. Use duas regiões da UE (por exemplo eu-west e eu-central), cada uma com App Servers e um pool de GPUs, e mantenha o primário do histórico em uma e a réplica dele na outra. Para as GPUs, conte tokens: 30 mensagens por segundo de cerca de 250 tokens são 7.500 tokens por segundo ou mais, e uma GPU com lote cheio escreve no máximo 64 × 40 = 2.560. Quando uma região é perdida, o pool da outra precisa levar tudo isso, então cada pool precisa de cerca de 4 GPUs, e cada App Server deve estar ligado aos dois pools.

## 3

Um cliente Web (Timeout 30.000 ms, 2 Novas tentativas, Backoff entre tentativas 200 ms, Jitter do backoff Completo) chama um card DNS Route 53 (TTL 30 s, Roteamento Round robin) que aponta para duas regiões, ambas com a Tag de residência `eu`: eu-west e eu-central. Cada uma tem um AWS ALB, 4 App Servers Go e um card vLLM on GPU com 4 Instâncias e Slots de lote por GPU em 64. Ligue cada camada de App Servers aos dois cards vLLM. Coloque um primário PostgreSQL em eu-west e uma réplica PostgreSQL em eu-central, ligados com uma conexão Replicar, ambos com Tempo de failover de 10 s. Ligue as duas camadas de App Servers ao primário com conexões Consulta.
