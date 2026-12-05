## 1

O upload em si é fácil: o App Server guarda o arquivo e põe uma mensagem na fila. A parte difícil acontece depois, nos Workers. O que acontece com uma mensagem cuja escrita no PostgreSQL falha, e por quanto tempo ela continua tentando? E quanto trabalho fica esperando na fila quando os arquivos ficam 25 vezes maiores?

## 2

Um failover do banco de dados leva cerca de 30 segundos, e as 3 novas tentativas padrão da fila desistem depois de 7. Aumente o "Máximo de novas tentativas" até as esperas somarem mais que um failover, e dê ao banco uma réplica que possa assumir. Conecte uma Fila de mensagens mortas para o que ainda falhar, mas trate cada arquivo nela como um arquivo não carregado. Depois dimensione os Workers pelas vagas que os arquivos gigantes seguram, não por um dia normal.

## 3

Conecte o servidor do parceiro a 2 App Servers Go, que escrevem no Amazon S3, leem o PostgreSQL e publicam em uma Queue Amazon SQS com "Máximo de novas tentativas" em 8 (1 + 2 + 4 + 8 + 16 + 32 + 32 + 32 = 127 s de espera). Conecte a fila com Publicar a uma Fila de mensagens mortas. 16 Workers Celery (concorrência 8) a consomem, leem o S3 e escrevem no PostgreSQL. Conecte o PostgreSQL com Replicar a um segundo PostgreSQL, mantendo o tempo de failover de 30 s.
