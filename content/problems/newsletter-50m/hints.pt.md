## 1

No envio semanal, a fila guarda muito mais e-mails da newsletter do que os senders conseguem entregar em um minuto. Em que lugar dessa fila vai parar uma redefinição de senha pedida agora mesmo?

## 2

Enviar mais rápido não é a saída: o provedor aceita no máximo 1.500 chamadas por segundo, e as chamadas acima disso são recusadas. Dimensione os senders para ficar abaixo do limite, e mude a ordem no lugar: o e-mail transacional deve ser pego antes de qualquer e-mail da newsletter que já esteja esperando.

## 3

Use uma Queue RabbitMQ com prioridade ativada: os e-mails da newsletter são trabalho em volume, então todo e-mail transacional é despachado na frente deles. Publique os dois tipos nela (a Mail API e um job de newsletter no Airflow disparando a cada segundo), e consuma-a com 7 instâncias de Celery Mail sender com concorrência de 64. Isso entrega cerca de 1.300 e-mails por segundo, abaixo do limite do provedor.
