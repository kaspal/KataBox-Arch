## 1

O provedor decide com que rapidez você pode enviar, e ele pode mudar de ideia. O que acontece com um e-mail que ele recusa, e quanto tempo esse e-mail pode esperar por outra tentativa?

## 2

Uma fila que tenta de novo com esperas crescentes espalha a carga no tempo: quando o provedor aceita menos chamadas, os e-mails recusados voltam um pouco mais tarde e passam nesse momento. Um limite menor deveria significar uma campanha mais lenta, não e-mails perdidos, desde que as novas tentativas durem mais do que o limite. Ligue uma fila de mensagens mortas para que qualquer coisa que ainda falhe seja guardada em vez de descartada.

## 3

Aumente o Máximo de novas tentativas da Queue para cerca de 10 (as esperas são de 1, 2, 4, 8, 16, 32, 32… segundos, mais de três minutos no total) e ligue uma Dead-letter Queue a partir dela. Mail senders Celery com concorrência alta, por volta de 64, servem para um trabalho que passa a maior parte do tempo esperando o provedor; 4 instâncias de 64 bastam de sobra para 500 e-mails por segundo.
