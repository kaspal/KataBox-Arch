## 1

Siga um evento ruim. O serviço de pedidos o publica e segue em frente: até onde ele sabe, está tudo bem. O atualizador de rastreamento não consegue decodificá-lo e não vai pulá-lo. O que acontece com os eventos atrás dele na mesma partição, e a quantas partições chega um quinto de 400 eventos por segundo?

## 2

Reverter a versão interrompe novos eventos ruins, mas os que já estão no stream continuam lá, na cabeça das suas partições. A correção é mantê-los fora do stream desde o início. O card Stream pode verificar cada mensagem contra um registro de esquemas na publicação: um evento incompatível é recusado ali, e o serviço de pedidos recebe um erro na hora, onde a equipe que fez a mudança pode vê-lo.

## 3

Um AWS ALB na frente de 2 App Servers em Go publicando em um Stream Apache Kafka com 96 Partições e "Validar esquemas ao publicar (registro de esquemas)" ligado. 12 Workers Celery (96 slots) o consomem e gravam em uma tabela Amazon DynamoDB com uma aresta Query.
