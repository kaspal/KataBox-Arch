# Eventos atrasados no faturamento por hora

## O produto

Você cuida do faturamento de uma plataforma de API que cobra os clientes por chamada. Toda chamada de API que os seus gateways servem é medida: o serviço de medição publica um evento de uso em um Stream (Kafka), e um Stream Processor (Apache Flink) soma os eventos por cliente em janelas de uma hora, pelo momento em que cada chamada aconteceu. Cada hora fechada vira uma linha de fatura em um SQL Database, e a página de uso do cliente e os alertas de gasto leem de lá.

O faturamento tem duas regras. O uso de uma hora deve estar na fatura logo depois que a hora termina, para que os clientes vejam o gasto e os alertas disparem. E toda chamada precisa ser cobrada: uma chamada deixada fora da sua hora é dinheiro que a empresa nunca recebe, e um cliente que encontra uma lacuna deixa de confiar na fatura.

Os eventos de uso em si chegam quase na hora. O seu próprio pipeline é outra história. Quando um nó do Flink falha, o job para até ter reiniciado em um nó novo, e isso pode levar uma hora. Enquanto isso os eventos esperam no Stream, e quando o job volta, eles são processados muito depois de a hora deles ter terminado.

**Tempo em escala.** O simulador roda minutos, não horas, então o tempo é reduzido 120 vezes: 1 segundo simulado representa 2 minutos reais. Uma janela de uma hora são 30 segundos simulados, e uma queda de uma hora são 30 segundos. A taxa de eventos é por segundo simulado. Todos os números abaixo estão em tempo simulado, a menos que se diga o contrário.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 2.000 eventos de uso/s |
| Tempo p95 de uma chamada até a linha de fatura dela | 50 s ou menos (100 minutos reais) |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Eventos atrasados (deixados fora da sua hora) | 0,1% ou menos dos eventos com janela |
| Eventos perdidos | nenhum |
| Orçamento | US$ 1.100 por mês |

## O tráfego

- **Medir uma chamada de API** (100%). A requisição pode passar por um Load Balancer e chega ao serviço de medição (os seus App Servers), que publica o evento de uso no Stream. O Stream Processor o consome e o soma à janela de uma hora dele. Os eventos chegam ao Stream cerca de 0,1 s depois da chamada (1 s no p99).

Há cerca de 200.000 medidores de clientes.

## Como as janelas funcionam

- **Janela.** Defina a Janela do Stream Processor como Tumbling com Duração da janela de 30 s (uma hora real): cada evento conta na hora em que a sua chamada aconteceu.
- **Quando sai uma linha de fatura.** Uma janela fecha no seu fim mais o Atraso do watermark, e então os totais dela saem. O tempo até uma linha de fatura é medido para cada evento desde a chamada até o momento em que o resultado da sua janela sai do processador, então mesmo um evento que chega na hora espera o resto da sua hora.
- **Eventos atrasados.** Um evento que chega ao processador depois que a janela dele fechou atualiza essa janela se estiver dentro do Atraso permitido (a atualização sai na hora). Além do Atraso permitido, é um evento atrasado: contado como atrasado e deixado fora da fatura.
- **Slots.** Um Stream entrega cada partição a um slot do processador (Instâncias × Concorrência por instância) por vez, então as Partições do Stream limitam quantos slots podem trabalhar.

O simulador não envia as escritas do processador ao SQL Database (uma linha por cliente por hora); ligue o Stream Processor a ele mesmo assim, como o seu pipeline real faria.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste está oculto, e você vê apenas o nome dele: **Um nó do processador falha e o job de faturamento volta uma hora depois**. O seu design precisa passar nos dois.
