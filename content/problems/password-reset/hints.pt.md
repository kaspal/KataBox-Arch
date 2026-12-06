## 1

Duas coisas podem dar errado aqui que não têm nada a ver com velocidade. O provedor de e-mail pode parar de responder por um tempo, e o mesmo link pode ser aberto duas vezes no mesmo momento. Onde um e-mail de redefinição fica guardado enquanto o provedor está fora? E o que impede que duas aberturas de um link encontrem o token como não usado?

## 2

Um e-mail de redefinição é um trabalho que pode esperar. Se o App Server o entrega a uma fila que tenta de novo com esperas crescentes, uma queda vira um atraso em vez de um e-mail perdido, desde que as novas tentativas durem mais do que a queda. Para o token, "ler e depois gravar" deixa uma brecha: dois resgates podem ler "não usado" antes que qualquer um grave. A verificação e a gravação precisam acontecer em um passo só, para que a segunda seja recusada.

## 3

Ligue os App Servers a uma fila RabbitMQ com Máximo de novas tentativas em 10 (as esperas são de 1, 2, 4, 8, 16, 32, 32… segundos, mais de três minutos no total), e faça 4 instâncias Celery de Mailer com concorrência de 32 consumirem a fila e chamarem o provedor. No card PostgreSQL, ligue "Escritas condicionais (verificar e gravar em um passo)". 2 App Servers Go atrás de um AWS ALB bastam para o resto.
