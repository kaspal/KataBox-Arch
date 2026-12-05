# Solução comentada

## Para onde vai a carga

A 1.500 notificações/s, cerca de 900 são push, 450 são e-mail e 150 são SMS. O custo real é o tempo de Worker, gasto principalmente esperando os provedores. Em um dia normal, cerca de 150 slots de envio ficam ocupados em média, mais nas caudas lentas.

Um provedor fora do ar muda as contas. Cada chamada a ele só falha depois de um timeout de conexão de 1 s, então 450 e-mails por segundo prendem cerca de 450 slots só para falhar, e cada nova tentativa prende um de novo. Se os remetentes ficam sem slots, push e SMS ficam na fila atrás de e-mails que não podem ir a lugar nenhum.

## O design de referência

A Notify API roda em 2 instâncias Go e publica em uma Queue SQS com max_retries definido como 10. Uma Dead-letter Queue é ligada a partir dessa fila. 32 Senders Celery, cada um com concorrência de 32, a consomem: 1.024 slots no total. Isso custa cerca de US$ 7.122 por mês.

"O provedor de e-mail cai" para o e-mail por 40 segundos, começando aos 15 segundos. Ele permite um p95 de 60 segundos e nenhuma mensagem perdida. Envios que falham e recebem nova tentativa não são erros (a notificação ainda está a caminho); Resultados os conta à parte como tentativas repetidas. As novas tentativas vêm depois de 1, 2, 4, 8, 16 e 32 segundos, o que dura mais que a queda, então os e-mails passam assim que o provedor volta. Qualquer coisa que ainda falhasse cairia na Dead-letter Queue. "Um disparo de marketing em massa" envia 5 vezes o tráfego durante 10 segundos e permite um p95 de 15 segundos; este design passa nele com um p95 de cerca de 1,2 segundo.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design, mas a fila mantém o padrão de 3 novas tentativas e não tem Dead-letter Queue. Ela passa em "Um dia normal" e no disparo em massa. Durante a queda, cada e-mail falha depois de 1 s e recebe novas tentativas depois de 1, 2 e 4 segundos. As três novas tentativas se esgotam em cerca de 11 segundos, enquanto o provedor ainda está fora do ar. Cerca de 4.575 mensagens se perdem, e o teste falha.

A lição: uma queda mais longa que o seu calendário de novas tentativas perde mensagens, a menos que as novas tentativas durem o suficiente ou que as falhas caiam em uma fila de mensagens mortas para reprocessar depois. A capacidade de envio também importa.

## Coisas para testar

- Mantenha 10 novas tentativas, mas remova a Dead-letter Queue. Depois teste 5 novas tentativas com ela, e veja para onde vão as falhas.
- Reduza os Senders para 8 instâncias e observe a latência de push e SMS durante a queda do e-mail.
