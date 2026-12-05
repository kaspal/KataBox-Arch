## 1

O endpoint de um cliente para de responder por um tempo. O que acontece com os eventos que você estava prestes a enviar a ele, e por quanto tempo você está disposto a continuar tentando?

## 2

Faça novas tentativas das entregas que falharam com esperas crescentes, por tempo suficiente para durar mais que uma queda de um minuto ou mais, e ligue uma fila de mensagens mortas para que tudo o que ainda falhar seja guardado para um replay em vez de ser descartado. Depois conte os slots dos senders: cada chamada segura um pelo tempo que o endpoint levar, e um endpoint fora do ar segura um por um segundo inteiro só para falhar.

## 3

Aumente o máximo de novas tentativas da fila para cerca de 8 (as esperas são de 1, 2, 4, 8, 16, 32, 32… segundos, mais de dois minutos no total), ligue uma Dead-letter Queue a partir dela e dê aos Senders Celery uma concorrência alta, por volta de 64, já que enviar é sobretudo esperar pela rede. Depois adicione instâncias até haver claramente mais slots que eventos por segundo vezes os segundos que cada chamada pode levar quando os endpoints ficam lentos.
