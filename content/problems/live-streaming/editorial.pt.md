# Solução comentada

## Para onde vai a carga

Há duas cargas aqui, e elas têm formas diferentes. O vídeo é 95% das requisições: 5.000 × 0,95 = 4.750 buscas de segmento por segundo, todas leituras, sobre só 3.000 segmentos ao vivo, com os canais grandes ficando com a maior parte delas (Zipf 1,2). Milhares de espectadores pedem o mesmo segmento nos mesmos poucos segundos. Mandar cada uma dessas buscas para o armazenamento de origem o satura em uma noite normal; uma CDN que guarda cada segmento por alguns segundos transforma 4.750 buscas por segundo em um pequeno fluxo de falhas de cache.

O chat é um problema de fan-out. Só 250 mensagens por segundo são enviadas, mas 200.000 espectadores recebem cada um 0,5 mensagem por segundo: 200.000 × 0,5 = 100.000 mensagens por segundo para entregar. Os gateways precisam segurar as conexões, e também precisam enviar as mensagens.

Os testes ocultos pressionam cada lado. Uma raid multiplica tudo por quatro por 20 segundos: 19.000 buscas de segmento por segundo, 1.000 mensagens enviadas e 400.000 mensagens por segundo para entregar. Uma origem lenta acrescenta 400 ms a cada busca que chega a ela, mais que todo o limite de p95 de 300 ms.

## O design de referência

Os segmentos passam por uma CDN CloudFront com um TTL de 4 s até um bucket Amazon S3. Os espectadores do chat se conectam a partir do Client, com o Jitter de reconexão em 10 s, por um AWS ALB até 2 cartões WebSocket Gateway Socket.IO. Cada cartão roda 2 instâncias com Máximo de conexões 200.000, Mensagens por segundo 200.000 e Novas conexões por segundo 20.000. Isso dá 800.000 vagas de conexão para 200.000 espectadores e 800.000 mensagens por segundo para 100.000 normais. As mensagens enviadas vão para 2 App Servers Go e o DynamoDB com 16 partições.

Isso custa US$ 14.818 por mês. O CloudFront é quase tudo, US$ 13.553, porque é cobrado por requisição com 4.750 buscas de segmento por segundo, e pelos bytes que envia. Depois vêm o DynamoDB US$ 412, o S3 US$ 408, US$ 140 por cada cartão de gateway, os App Servers US$ 140 e o ALB US$ 25.

"Uma noite normal" passa sem erros e com um p95 de cerca de 1 ms: quase toda busca é um acerto de cache na CDN.

"Uma raid inunda um canal" multiplica o tráfego por quatro a partir dos 20 segundos, por 20 segundos: quatro vezes as buscas de segmento, as mensagens enviadas e as mensagens que cada espectador recebe, 400.000 por segundo no total. Passa sem erros. Os gateways conseguem enviar 800.000 mensagens por segundo, então a raid ocupa metade disso. A CDN absorve as buscas extras, porque todos os participantes da raid assistem aos mesmos segmentos.

"O armazenamento de origem fica lento" acrescenta 400 ms a cada chamada ao S3 a partir dos 20 segundos, por 30 segundos. Passa sem erros: a CDN responde quase toda busca, e só as falhas de cache veem a origem lenta.

Não há desafio de custo aqui. A conta da CDN domina, e cada busca de segmento precisa dela.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com um único cartão de gateway de chat (2 instâncias com Máximo de conexões 150.000 e Mensagens por segundo 100.000 cada) e sem jitter de reconexão. São 300.000 vagas e 200.000 mensagens por segundo. Custa US$ 14.678 por mês, e "Uma noite normal" fica Aceito: 100.000 mensagens por segundo cabem em 200.000 por segundo de capacidade.

"Uma raid inunda um canal" falha com um p95 de 19 s. 400.000 mensagens por segundo encontram 200.000 por segundo de capacidade, então uma fila acumulada cresce durante os 20 segundos inteiros da raid, cerca de 4.000.000 de mensagens, e ainda está esvaziando muito depois. O chat chega atrasado para todo mundo, não só no canal que recebeu a raid. As conexões estão bem; são as mensagens que não cabem.

A lição é esta: vídeo ao vivo é quase só leitura na borda, então a CDN o carrega, e a origem quase não importa. O chat é um problema de fan-out, então dimensione os gateways por mensagens por segundo, com folga para o momento em que uma raid as multiplica.

## O que o simulador deixa de fora

A codificação de vídeo e o caminho de ingestão (o upload do streamer e a transcodificação) não são simulados, nem as escadas de bitrate. O tamanho dos segmentos em bytes fica de fora: a CDN cobra o seu preço de transferência de dados sobre uma resposta pequena por busca, não sobre um segmento de vídeo real. Não há salas de chat por canal: cada espectador recebe mensagens no ritmo médio da plataforma, não só do canal que assiste. A moderação também não é simulada.

## Coisas para experimentar

- Remova a CDN CloudFront da referência e ligue o Client direto ao S3, depois rode "Uma noite normal". O que acontece com a origem?
- Remova o segundo cartão de gateway da referência e rode "Uma raid inunda um canal". As 400.000 mensagens por segundo de um cartão bastam, sem folga nenhuma?
- Reduza o TTL da CDN para 1 s na referência e rode "O armazenamento de origem fica lento". Mais buscas agora veem a origem lenta?
