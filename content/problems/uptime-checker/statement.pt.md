# Monitor de disponibilidade

## O produto

Você cuida de um serviço de monitoramento de disponibilidade. Os clientes dão o endereço do site deles, e você o verifica uma vez por minuto: envia uma requisição e registra se ele respondeu, e com que rapidez. Quando um site para de responder, o cliente recebe um alerta. 60.000 sites são verificados a cada minuto.

Uma verificação é minúscula: uma requisição ao servidor de outra pessoa e uma linha em um banco de dados de resultados. Mas os sites que você verifica são exatamente os que quebram. Em um dia normal a maioria deles responde em uma fração de segundo. Em um dia ruim uma empresa de hospedagem inteira apaga, e os sites dela não recusam a conexão; eles simplesmente nunca respondem.

Um site que não respondeu em 2 segundos conta como fora do ar naquela verificação. Esperar mais não diz nada de novo ao cliente. O que não pode acontecer é um host morto atrasar as verificações de todos os outros clientes: um alerta que chega dez minutos atrasado é o produto falhando.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 verificações/s |
| Tempo p95 de verificação | 5.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 1.100 por mês |
| Verificações perdidas | Nenhuma |

O tempo de verificação é medido do momento em que uma verificação está devida até seu resultado ser guardado.

## O tráfego

- **Verificar o site de um cliente** (95%). Um Scheduler (o relógio das verificações) publica cada verificação devida em um broker. Um Worker a pega, gasta cerca de 5 ms preparando a requisição, chama o site e grava o resultado em um Time-Series Database. A chamada ao site é opcional: se ela falhar, ou o Worker parar de esperar por ela, a verificação é registrada como "fora do ar", e isso não é um erro.
- **Verificar um site na hospedagem compartilhada** (5%). A mesma verificação, para os sites de clientes que usam todos uma mesma grande empresa de hospedagem.

Os sites respondem em cerca de 150 ms na mediana, com uma cauda lenta que chega a 1.200 ms no p99. Os sites na hospedagem compartilhada respondem do mesmo jeito, até a hospedagem ter um problema. Um Worker mantém seu slot durante toda a chamada, a menos que desista da chamada antes.

## Os testes

Dois testes são visíveis. Você pode rodá-los quantas vezes quiser:

- **Um minuto normal**: o tráfego acima, no pico.
- **A hospedagem compartilhada recusa conexões**: por 30 segundos, a hospedagem compartilhada recusa toda conexão, então cada chamada a ela falha depois de cerca de um segundo.

Mais um teste é oculto, e você vê só o nome dele: **A hospedagem compartilhada para de responder**. Seu design precisa passar nos três.
