# Solução comentada

## Para onde vai a carga

Em um dia normal chegam 210 e-mails transacionais e 490 e-mails da newsletter por segundo, 700 no total. Cada um deles termina em uma chamada ao provedor, e um sender ocupa um slot durante a chamada inteira: cerca de 150 ms na mediana, com uma cauda que passa de um segundo.

O limite do provedor, 1.500 chamadas por segundo, é o teto real deste sistema. 50 milhões de e-mails a 1.500 por segundo levam mais de nove horas, e nenhum design consegue fazer isso mais rápido. Então no envio semanal a fila sempre guarda uma longa fileira de e-mails da newsletter, e a questão de design não é como esvaziá-la rápido. É o que acontece com uma redefinição de senha que chega atrás dessa fileira.

## O design de referência

A Mail API (2 instâncias Go atrás de um AWS ALB) e o job da newsletter (um Scheduler Airflow disparando a cada segundo) publicam na mesma Queue RabbitMQ, com a prioridade ativada. As mensagens da newsletter são marcadas como volume, então a fila entrega todo e-mail transacional ao próximo sender livre antes de qualquer e-mail da newsletter que esteja esperando, por mais tempo que este tenha esperado.

Os senders são 7 instâncias Celery com concorrência de 64: 448 slots, cerca de 54% ocupados em um dia normal, então eles entregam no máximo cerca de 1.300 e-mails por segundo. Isso fica abaixo dos 1.500 do provedor de propósito: os senders, não o provedor, definem o ritmo, e nada é recusado. A concorrência é aumentada do padrão 8 porque um sender passa quase todo o tempo esperando o provedor.

O design custa cerca de US$ 745 por mês: os senders US$ 490, a Mail API US$ 140, o RabbitMQ US$ 70, o Load Balancer US$ 25 e o job US$ 20. O p95 é de cerca de 786 ms, definido pelos e-mails transacionais esperando a cauda lenta do provedor.

"A newsletter semanal sai para 50 milhões de leitores" triplica a newsletter por 90 segundos: cerca de 1.470 e-mails da newsletter por segundo mais 210 transacionais, mais que os 1.300 que os senders entregam. Os senders ficam 100% ocupados e uma fila acumulada de e-mails da newsletter se forma na fila, como aconteceria por horas na vida real. Os e-mails transacionais pulam essa fila: cada um pega o próximo slot livre, a poucos milissegundos com 448 slots girando. O p95 fica em cerca de 786 ms, nada se perde, e a newsletter ainda recebe todo slot que o e-mail transacional não usa.

"Uma onda de redefinições de senha durante o grande envio" soma o dobro de e-mail transacional por cima, 420 por segundo. Isso ainda fica muito abaixo dos 1.300 dos senders, então o p95 é de cerca de 802 ms.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com uma fila simples, primeiro a entrar, primeiro a sair. Custa o mesmo e passa no dia normal com o mesmo p95 de cerca de 786 ms, porque em um dia normal os senders acompanham e nada espera.

No grande envio, todo e-mail transacional entra no fim da fileira, atrás dos e-mails da newsletter publicados antes dele. A fileira cresce durante todo o teste, então a espera cresce também: o p95 chega a cerca de 25 s. Na onda de redefinições, chega a cerca de 36 s. Nada falha e nada se perde, o provedor nunca passa do limite, e mesmo assim uma pessoa que pediu uma redefinição de senha espera meio minuto por ela.

A próxima tentativa óbvia é mais senders para escoar a fileira mais rápido. Não funciona. Com 12 instâncias de sender, os senders conseguem chamar mais rápido que 1.500 por segundo, então o provedor recusa o excesso: os e-mails recusados voltam para nova tentativa, esgotam as novas tentativas e se perdem, 2.374 deles no grande envio, enquanto o p95 ainda fica em cerca de 12,6 s. Com 20 instâncias, 10.893 se perdem. Mesmo com a prioridade ativada, 12 instâncias perdem 2.327 e-mails, porque as chamadas transacionais agora também são recusadas. Sob o limite de um provedor, a única coisa que você controla é a ordem.

## O que o simulador deixa de fora

Provedores reais muitas vezes oferecem streams ou pools de IP separados para e-mail transacional e em volume, o que faz o mesmo trabalho um nível abaixo. Controle de ritmo por domínio de destino, bounces e descadastros não são modelados. A execução dura 90 segundos, não as nove horas de um envio real, então a fila acumulada aqui é uma fatia pequena da real.

## Coisas para testar

- Divida o trabalho em duas filas: a Mail API publica em uma com seu próprio pool pequeno de senders, o job da newsletter em outra. Mantenha os dois pools juntos abaixo do limite do provedor e compare o p95 com a fila com prioridade.
- Reduza os senders para 5 instâncias e execute a onda de redefinições. O e-mail transacional ainda vai primeiro, mas a newsletter recebe menos slots.
- Desative a prioridade e aumente o Máximo de novas tentativas da fila, com uma Dead-Letter Queue, em um pool de 12 instâncias. Nada se perde, mas observe o p95.
