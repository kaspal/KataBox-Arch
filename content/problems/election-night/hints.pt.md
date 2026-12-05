## 1

Quando as urnas fecham, quantas vezes por segundo o Results service monta a página nacional? Ele precisa montá-la com essa frequência, se cada cópia pode ter até 5 segundos?

## 2

80 ms de tempo de App Server por atualização é barato a 500 atualizações por segundo e muito caro a 40 vezes isso. Uma cópia da página pronta, guardada por alguns segundos perto dos leitores, transforma milhares de atualizações de uma página em uma montagem a cada poucos segundos. Um cache na frente do banco não ajuda aqui: o Results service ainda monta cada página, e a cópia que ele lê é mais antiga que as contagens mais recentes.

## 3

Coloque uma CDN CloudFront com TTL de 5 s e "Agrupar misses (proteção contra stampede)" ativado na frente de um AWS ALB e do Results service (2 instâncias Go, Tempo de serviço 80 ms), que lê um banco PostgreSQL. Faça o serviço publicar os envios dos condados em uma fila RabbitMQ, com 2 Celery Workers (Tempo de serviço 10 ms) gravando-os no banco.
