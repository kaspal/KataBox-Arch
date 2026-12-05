# Solução comentada

## Para onde vai a carga

A 2.000 requisições/s, cerca de 1.700 são uploads de chunks e cerca de 300 são listagens de pastas. 1.700 chunks de 128 KB dão cerca de 218 MB de uploads a cada segundo.

Sem uma verificação, cada um desses chunks é uma escrita no S3, uma escrita no PostgreSQL e uma mensagem no SQS. O S3 cobra US$ 5 por milhão de escritas (PUTs), e o SQS US$ 1,20 por milhão de mensagens, porque cada mensagem são três requisições (enviar, receber e apagar) a US$ 0,40 por milhão. 1.700 por segundo durante um mês (2.592.000 s) dão cerca de 4,4 bilhões de cada: aproximadamente US$ 22.000 para o S3 e US$ 5.300 para o SQS.

Com Zipf 1,2, a maioria dos uploads repete um chunk que você já tem. Um índice dos chunks que você tem é pequeno: a cerca de 100 bytes por entrada, os 2.000.000 cabem em cerca de 200 MB.

## O design de referência

Um Load Balancer (AWS ALB) envia os dispositivos a 6 instâncias Go da Sync API. Para cada upload, a API primeiro consulta o índice de chunks, um Cache Redis de 1 GB com um TTL de 86.400 s, usado em cache-aside. Um acerto significa que o chunk já está guardado: em um dia normal cerca de 96% dos uploads terminam ali. Uma falha de cache guarda o chunk no S3, grava o registro dele no PostgreSQL e publica um aviso de mudança em uma Queue SQS, que 4 Notifiers Celery (concorrência de 32, 5 ms por aviso) consomem. As listagens de pastas leem o PostgreSQL, que tem uma réplica para dividir as leituras. Isso custa cerca de US$ 2.246 por mês, com o S3 em cerca de US$ 795 e o SQS em cerca de US$ 191. O p95 é de cerca de 26 ms, porque menos de 1 requisição em 20 passa do índice.

"Um notebook novo sincroniza tudo" dobra os uploads de chunks e os torna muito menos repetitivos (Zipf 0,7), com um limite de p95 de 1 s. Muito mais chunks dão falha no índice e fazem o caminho completo: o p95 sobe para cerca de 79 ms, e a conta nessa taxa para cerca de US$ 6.100. "O armazenamento de objetos fica lento" acrescenta 150 ms a toda chamada ao S3 por 30 segundos, a partir dos 15 segundos, também com um limite de 1 s. Os poucos uploads que chegam ao S3 levam 150 ms a mais, mas são menos de 5% do tráfego, então o p95 fica em cerca de 26 ms.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design sem o índice de chunks: todo upload é guardado no S3, gravado no PostgreSQL e anunciado no SQS. O p95 dela em um dia normal é de cerca de 171 ms, mas ela custa cerca de US$ 28.660 por mês, muito acima do orçamento de US$ 5.500. Só o S3 dá cerca de US$ 22.320 e o SQS cerca de US$ 5.356, ambos cobrados por requisição. Ela falha em todos os testes por custo; quando o notebook novo sincroniza, a conta chega a cerca de US$ 57.000.

Ela também é lenta. Todo upload segura um slot da Sync API enquanto o S3 responde. As 6 instâncias têm 384 slots, e em um dia normal cerca de 40% deles, uns 150, estão ocupados. Quando o S3 acrescenta 150 ms, 1.700 uploads por segundo seguram cerca de 255 a mais (1.700 × 0,15 s), mais do que os slots que sobram. As requisições ficam na fila da API, e o p95 chega a cerca de 1,6 s, acima do limite de 1 s.

A deduplicação por endereçamento de conteúdo, calcular o hash do chunk e pulá-lo quando você já o tem, economiza dinheiro e tempo ao mesmo tempo.

## O que o simulador deixa de fora

Um serviço real nomeia cada chunk por um hash do seu conteúdo, então os mesmos bytes sempre recebem o mesmo nome, seja quem for que os envie. O simulador usa a chave da requisição como identidade do chunk. Conflitos, quando dois dispositivos editam o mesmo arquivo ao mesmo tempo, não são simulados, nem a codificação delta, em que um dispositivo envia só os bytes que mudaram em vez de chunks inteiros.

## Coisas para testar

- Reduza o TTL do índice de chunks para 60 s e rode "Um dia normal". Veja os custos do S3 e do SQS subirem conforme menos uploads acertam.
- Na primeira tentativa, dobre as instâncias da Sync API e rode "O armazenamento de objetos fica lento". Veja se os slots extras bastam, e o que a conta diz.
