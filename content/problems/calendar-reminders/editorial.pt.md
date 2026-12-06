# Solução comentada

## Para onde vai a carga

Em um minuto tranquilo, saem 1.000 lembretes por segundo. Cada um ocupa um slot de Worker pelos 5 ms de preparação mais a resposta do provedor de push: cerca de 64 ms no total, como mostra a carga medida abaixo. Então o trabalho constante mantém cerca de 64 slots ocupados. Isso é pouco.

A hora cheia não é. "A hora cheia" dispara 15 vezes a taxa tranquila durante 6 segundos, a partir dos 20 s de uma execução de 90 segundos: 90.000 lembretes em 6 segundos, cerca de 84.000 a mais do que um minuto tranquilo enviaria nesse tempo. Nada consegue enviar todos nesses 6 segundos, e nada precisa. Cada lembrete tem 30 s. O broker guarda a rajada; a questão é com que rapidez os Workers a escoam.

Esse ritmo tem dois limites. Embaixo, a janela: o pool precisa esvaziar a fila acumulada antes de os lembretes mais antigos estarem 30 s atrasados. Em cima, o provedor: ele aceita 6.000 chamadas por segundo, e um pool que envia mais rápido é recusado.

## O design de referência

O relógio dos lembretes (um Scheduler cron) publica em uma Queue RabbitMQ deixada com os padrões. Um cartão Celery Worker, Push senders, a consome: 10 instâncias com concorrência de 32 (aumentada de 8, porque um envio passa a maior parte do tempo esperando o provedor) e tempo de serviço de 5 ms. São 320 slots. A cerca de 64 ms por envio, eles entregam cerca de 5.000 lembretes por segundo, abaixo dos 6.000 do provedor.

Custa cerca de US$ 790 por mês: US$ 700 pelos senders, US$ 70 pelo RabbitMQ e US$ 20 pelo cron. Em um minuto tranquilo os senders ficam cerca de 20% ocupados e o tempo de entrega p95 é de cerca de 175 ms.

Na hora cheia, a fila cresce por 6 segundos, depois os senders a escoam a cerca de 4.000 por segundo acima dos 1.000 constantes. O tempo de entrega p95 é de cerca de 11,6 s, bem dentro da janela de 30 s, sem nada recusado ou perdido. Os senders ficam cerca de 40% ocupados ao longo da execução: na maior parte do tempo esperam a próxima hora, e essa capacidade ociosa é o que a janela compra.

Para o desafio de custo, um design de prova com 5 instâncias de sender custa US$ 420, 53% da referência. Ele passa, mas seu p95 na hora cheia é de cerca de 29,5 s, logo abaixo do limite: uma hora um pouco mais movimentada e ele perde a janela.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo relógio e a mesma fila, com um cartão Celery Worker, Reminder job, dimensionado para o minuto tranquilo: 3 instâncias com concorrência de 32, 96 slots. Custa cerca de US$ 300, e em um minuto tranquilo fica cerca de 68% ocupado, com o mesmo p95 de cerca de 175 ms.

Na hora cheia ele só consegue enviar cerca de 1.500 lembretes por segundo, 500 acima da carga constante. Os 84.000 lembretes extras levam minutos para esvaziar, e os lembretes que vencem depois da rajada também esperam atrás deles. O tempo de entrega p95 é de cerca de 54,4 s, além do limite de 30 s. Nada se perde: a fila guardou cada lembrete. Eles só estão atrasados, e um lembrete de reunião atrasado falhou.

Deixar o pool muito maior também não é a resposta. Com 20 instâncias, os senders rodam bem acima de 6.000 chamadas por segundo enquanto a fila acumulada dura. O provedor recusa o excesso, cada recusa gasta uma nova tentativa, e 67 lembretes esgotaram as novas tentativas e se perderam (ele também custa US$ 1.490, acima do orçamento). Com 30 instâncias, 3.586 se perderam.

A lição: uma rajada que você sabe que vem não precisa de capacidade para o pico dela. Ela precisa de uma fila para guardá-la e de um ritmo de envio que caiba entre dois limites: rápido o bastante para terminar dentro da janela de entrega, e lento o bastante para ficar abaixo da taxa do provedor.

## O que o simulador deixa de fora

O teste concentra uma hora cheia em uma execução curta; um dia real tem uma a cada hora, e outras menores às :15, :30 e :45. Provedores de push reais têm limites por dispositivo e por app, não só um por conta. Um serviço de lembretes real muitas vezes busca os lembretes de cada minuto um pouco antes e os espalha pelo minuto, o que esta rota não modela. O preço por chamada do provedor de push não é cobrado.

## Coisas para testar

- Defina Push senders com 5 instâncias e execute a hora cheia. Compare seu p95 com o limite de 30 s.
- Defina Push senders com 20 instâncias e observe os lembretes perdidos e a conta.
- Defina o limite de novas tentativas da fila em 10 com 20 senders, e veja se as perdas somem e o que acontece com o p95.
