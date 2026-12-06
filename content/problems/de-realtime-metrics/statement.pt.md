# Métricas de produto em tempo real

## O produto

O seu time de produto quer um dashboard ao vivo: cadastros, compras e visualizações de tela, contados a cada 30 segundos, para que um release ruim apareça em minutos, não no relatório de amanhã. O seu app web e o seu app móvel enviam um evento cada vez que um usuário faz algo. Os eventos passam por um Stream até um Stream Processor, que os conta em janelas de 30 segundos pelo momento em que cada evento aconteceu (o seu tempo de evento), não pelo momento em que chegou. As contagens vão para um Time-Series Database, e o dashboard as lê de lá.

O app web envia os seus eventos em um ou dois segundos. O app móvel é diferente: um celular em um túnel, em um avião ou com o app em segundo plano guarda os seus eventos e os envia quando volta a ficar online, às vezes minutos depois. Esses eventos continuam pertencendo à janela em que aconteceram.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 5.000 requisições/s |
| p95 do tempo até um evento contado | 45 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Eventos atrasados | 1% ou menos dos eventos contados em janelas |
| Eventos perdidos | nenhum |
| Orçamento | US$ 2.100 por mês |

## O tráfego

- **Um evento do app web** (97%). A requisição pode passar por um Load Balancer e chega aos seus App Servers, que a publicam em um Stream. O Stream Processor a consome e a soma à sua janela. Os eventos web chegam cerca de 0,3 s depois de acontecerem (3 s no p99).
- **Um evento do app móvel** (2%). O mesmo caminho. Os eventos móveis chegam cerca de 5 s depois de acontecerem na mediana, mas a cauda é longa: 120 s no p99.
- **Abrir o dashboard de métricas ao vivo** (1%). A requisição pode passar por um Load Balancer e chega aos seus App Servers, que leem as contagens do Time-Series Database.

Há cerca de 20.000 métricas (uma por nome de evento e tela).

## Como as janelas funcionam

- **Janela.** A Janela do Stream Processor é Tumbling, com uma Duração da janela de 30 s: cada evento conta na janela de 30 segundos em que cai o seu tempo de evento.
- **Quando um resultado sai.** Uma janela fecha no seu fim mais o Atraso do watermark, e então as suas contagens saem. O tempo até um evento contado é medido para cada evento, do momento em que ele é enviado até o momento em que o resultado da sua janela sai do processador. Com uma janela de 30 s, isso chega a cerca de 35 s mesmo para um evento que chega na hora, então o alvo de 45 s deixa cerca de 10 s para todo o resto.
- **Eventos atrasados.** Um evento que chega ao processador depois que a sua janela fechou atualiza essa janela se estiver dentro do Atraso permitido; a atualização sai na hora. Além do Atraso permitido, ele é um evento atrasado: contado como atrasado e deixado de fora das contagens. Ele não se perde, mas o seu dashboard fica errado.
- **Vazão.** Cada slot do processador (Instâncias × Concorrência por instância) trata cerca de 800 eventos por segundo aqui, incluindo lê-los do Stream. Um Stream entrega cada partição a um slot de cada vez, então as Partições do Stream limitam quantos slots podem trabalhar.

O simulador não envia as escritas do processador para o Time-Series Database (algumas linhas por métrica por janela); ligue o Stream Processor a ele mesmo assim, como o seu pipeline real faria.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **Os celulares voltam a ficar online: 20 vezes os eventos móveis** e **Dia de lançamento: 3 vezes os eventos por 40 s**. Seu design precisa passar nos três.
