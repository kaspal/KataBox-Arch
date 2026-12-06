## 1
Quando a venda abre, muito mais gente aperta Comprar em um segundo do que o banco de dados consegue processar em checkouts em um segundo. Nenhum design deixa o banco de dados mais rápido que isso. O que deve acontecer com todos que ele não consegue atender agora?

## 2
Não deixe a multidão chegar ao banco de dados. Coloque todo comprador em uma fila e diga isso a ele na hora; depois deixe os workers pegarem compradores do começo da fila, nunca mais de uma vez do que o banco de dados consegue rodar. Workers de menos e a fila nunca esvazia; workers demais e o banco de dados volta a recusar checkouts. Faça a fila profunda o bastante para guardar todos que chegam na corrida.

## 3
Coloque um AWS ALB na frente de 2 App Servers Go que publicam cada comprador em uma Queue RabbitMQ com uma profundidade máxima de 500.000. Consuma-a com Admission Workers Celery: 3 instâncias, concorrência de 32 (96 checkouts ao mesmo tempo, abaixo dos 100 do banco de dados), tempo de serviço de 5 ms. Eles gravam cada checkout no PostgreSQL.
