## 1

Quase todo o tráfego são espectadores buscando os mesmos poucos segmentos dos mesmos poucos canais. Cada uma dessas buscas precisa chegar ao armazenamento que guarda o vídeo? E o chat: o que acontece com o número de mensagens a entregar quando quatro vezes mais pessoas estão conversando e assistindo?

## 2

Vídeo ao vivo é quase só leitura: milhares de espectadores pedem o mesmo segmento em poucos segundos. Uma CDN na frente do armazenamento de objetos os responde com a sua própria cópia, então a origem só vê as falhas de cache, e uma origem lenta quase não aparece. O chat é um problema de fan-out: cada mensagem enviada é entregue a muitos espectadores. Dimensione os gateways de WebSocket por mensagens por segundo, não só por conexões, e mantenha folga suficiente para uma raid que multiplica o chat por quatro.

## 3

Coloque uma CDN CloudFront com um TTL de 4 s na frente de um bucket Amazon S3 para os segmentos. Para o chat, ligue o Client por um AWS ALB a 2 cartões WebSocket Gateway Socket.IO, cada um com 2 instâncias, Máximo de conexões 200.000, Mensagens por segundo 200.000 e Novas conexões por segundo 20.000: 800.000 mensagens por segundo para uma raid de 400.000. Defina o Jitter de reconexão do Client em 10 s. As mensagens enviadas vão para 2 App Servers Go e o DynamoDB com 16 partições.
