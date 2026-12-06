## 1

A maioria dos uploads são chunks que você já tem. Quanto custa a você, em tempo e em dinheiro, guardar um chunk desses de novo, gravar o registro dele de novo e avisar todos os dispositivos sobre ele de novo?

## 2

Dê a cada chunk uma identidade e mantenha um índice dos chunks que você tem. Uma consulta rápida antes do upload permite pular o armazenamento de objetos, a escrita no banco de dados e o aviso de mudança para uma repetição. O S3 e o SQS cobram por requisição, então todo chunk que você pula é dinheiro economizado, e um upload que nunca toca o armazenamento de objetos não sente quando ele fica lento.

## 3

Coloque um Cache Redis ao lado da Sync API como índice de chunks, usado em cache-aside, com um TTL longo, como um dia (86.400 s): 1 GB é mais que suficiente para uma entrada por chunk. Mantenha o S3 para os chunks, o PostgreSQL para os metadados dos arquivos com uma réplica para dividir as listagens de pastas, e uma Queue SQS com alguns Notifiers Celery atrás dela.
