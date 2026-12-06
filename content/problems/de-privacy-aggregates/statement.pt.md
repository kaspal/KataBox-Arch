# Agregados que respeitam a privacidade

## O produto

Uma empresa de compartilhamento de patinetes opera em 150 cidades europeias. Enquanto uma corrida está em andamento, cada patinete envia um evento a cada 30 segundos: o patinete, a conta do usuário, uma posição de GPS e o nível da bateria. No pico da tarde, cerca de 30.000 corridas estão em andamento ao mesmo tempo, cerca de 1.000 eventos por segundo.

A empresa pertence a um grupo com sede nos Estados Unidos. Os analistas do grupo acompanham um dashboard de KPIs para cada negócio que ele possui: corridas, minutos e receita por cidade e hora. O grupo guarda esses KPIs em um único Data Warehouse na sua conta de nuvem nos EUA, e seus auditores exigem que eles fiquem lá.

Os eventos são dados pessoais: um rastro de GPS ligado à conta de um usuário. **Os eventos brutos só podem ser armazenados em regiões da UE.** A equipe de privacidade da empresa liberou o envio dos KPIs por hora (contagens e somas por cidade e hora, sem nenhum usuário nelas) para os EUA.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s: 998 eventos de corrida e 2 carregamentos do dashboard |
| Latência p95 (um evento de corrida: do envio até estar no lake) | 2 s ou menos |
| KPIs por hora | o trabalho de consolidação termina em até 300 s do seu início |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Eventos perdidos | nenhum |
| Eventos brutos armazenados fora da UE, ou KPIs armazenados fora dos EUA | nunca (0 violações de residência) |
| Orçamento | US$ 6.800 por mês |

## O tráfego

- **Um patinete envia um evento de corrida** (99,8%). A requisição pode passar por um load balancer e chega aos seus coletores (App Servers), que publicam o evento (cerca de 1 KB) em um Stream e respondem. Um Stream Processor o consome, associa a posição de GPS a uma zona da cidade e grava o evento em uma Lakehouse Table, o lake de corridas brutas. A latência de um evento vai até ele estar no lake.
- **Um analista do grupo abre o dashboard de KPIs** (0,2%). A requisição chega a um App Server que consulta o Data Warehouse de KPIs. Cada carregamento varre cerca de 0,2 GB, e metade repete uma consulta recente.
- **Consolidar a última hora em KPIs por cidade** (um trabalho). Uma vez por hora, um trabalho de Batch Compute lê do lake os eventos da última hora e grava os KPIs da hora no warehouse. Ele se divide em 150 tarefas, uma por cidade, 600 segundos-executor no total; as maiores cidades levam algumas vezes mais do que a mediana. Cada tarefa lê o lake e depois grava os KPIs da sua cidade no warehouse. Nos testes, o trabalho começa aos 60 s.

Um slot do Stream Processor segura um evento até a gravação dele no lake terminar, cerca de 60 ms. Um Stream entrega um evento por partição de cada vez, então o Stream precisa de pelo menos tantas partições quanto slots ocupados. Uma instância Flink tem 4 slots e custa US$ 70 por mês; as partições do Kafka não são cobradas. Um nó de Batch Compute tem 4 executores e custa US$ 175 por mês.

## Regiões e residência

Desenhe um quadro de região para cada região de nuvem que você usar e dê a ele uma **Tag de residência** no inspetor: `eu` para uma região da UE, `us` para a região do grupo nos EUA. Uma chamada de uma região para outra leva cerca de 70 ms em cada sentido.

Os testes verificam onde os dados são armazenados:

- Cada vez que um Stream aceita um evento de corrida, ou um armazenamento de dados guarda ou serve um, fora de uma região marcada como `eu`, isso é uma violação de residência.
- Cada vez que um warehouse serve o dashboard de KPIs fora de uma região marcada como `us`, isso também é uma violação.
- A saída do trabalho de consolidação não contém nenhum usuário, então ela pode cruzar.

Um cartão fora de qualquer região conta como fora. App Servers, Stream Processors e Batch Compute apenas repassam dados e não são verificados aqui; uma regra de privacidade real muitas vezes também cobre onde os dados são processados, então mantenha o processamento dos eventos brutos na UE também.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma tarde normal, com a consolidação de cada hora**: o tráfego acima, no pico, e uma execução do trabalho de consolidação.

Mais um teste é oculto, e você vê apenas o nome dele: **Pico da noite: o dobro do tráfego por três minutos**. Seu design precisa passar nos dois.
