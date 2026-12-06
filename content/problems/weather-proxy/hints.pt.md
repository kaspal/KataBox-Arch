## 1

Você recebe 20.000 requisições por segundo e o provedor aceita 200. Quase toda resposta precisa vir de algum lugar que não o provedor. E quando o provedor para de responder, ou a sua cópia dos dados some, o que um usuário recebe?

## 2

Uma previsão que expirou há um minuto ainda é muito melhor que um erro. Deixe o cache guardar cópias expiradas por um tempo e servi-las quando a chamada ao provedor falhar, e deixe as requisições pela mesma cidade ausente esperarem uma única chamada em vez de cada uma fazer a sua. Um cache que reinicia vazio manda todas as requisições ao provedor de uma vez, então mantenha uma segunda cópia que possa assumir e reabastecê-lo.

## 3

Coloque um AWS ALB na frente de 8 App Servers Go com um Timeout da chamada de 200 ms, para que uma requisição esperando um provedor morto desista rápido. Leia de um Cache Redis (2 GB, TTL 600 s) com "Servir dados antigos em caso de erro por" em 3.600 s, a proteção contra stampede ligada e um Tempo de failover de 5 s. Ligue-o com Replicate a um segundo Cache Redis com as mesmas configurações.
