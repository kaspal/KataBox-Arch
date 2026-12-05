# Join em streaming (pedidos × pagamentos)

## O produto

Você cuida do pipeline de pedidos de um marketplace online. Um pedido não pode ser embalado até estar pago, então as equipes do armazém trabalham a partir de um stream de pedidos pagos. Dois streams o alimentam: pedidos, vindos da loja, e confirmações de pagamento, vindas dos provedores de pagamento. Um processador de streams (Apache Flink) faz o join deles por id do pedido em janelas de tempo de evento: uma janela junta os pedidos feitos nela e os pagamentos deles, e quando a janela fecha ela emite cada pedido com seu pagamento. Um pedido cujo pagamento chega depois que sua janela fechou, e depois de qualquer atraso permitido, fica fora do join: ele vai para a fila de revisão manual como "não pago", e uma pessoa precisa verificá-lo à mão.

A maioria dos pagamentos é com cartão, confirmados em um ou dois segundos. Uma pequena parcela é paga com uma carteira digital, cujas confirmações chegam muito depois: muitas vezes dezenas de segundos, às vezes minutos. O marketing está planejando uma promoção da carteira.

O armazém precisa de um pedido pago em até 45 s depois do pedido. A revisão manual pode receber no máximo 1% dos registros.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 5.000 eventos/s (pedidos e pagamentos) |
| Tempo p95 de um evento até o resultado do join | 45 s ou menos |
| Registros que ficam fora do join (atrasados) | 1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Eventos perdidos | nenhum |
| Orçamento | US$ 1.200 por mês |

## O tráfego

Todo evento pode passar por um load balancer, chega aos seus App Servers, entra em um Stream e passa pelo join em um Stream Processor. Ele é medido até o join emitir seu resultado. Cada evento carrega a hora do seu pedido (seu tempo de evento), e chega a você algum tempo depois dela (seu atraso).

- **Um pedido é feito** (50%): atraso de cerca de 0,1 s na mediana, 1 s no p99.
- **Um pagamento com cartão é confirmado** (49,7%): atraso de cerca de 0,8 s na mediana, 6 s no p99.
- **Um pagamento com carteira é confirmado** (0,3%): atraso de cerca de 20 s na mediana, 180 s no p99.

Como o Stream Processor se comporta aqui:

- Defina **Janela** como `tumbling`. Um evento entra na janela do seu tempo de evento. Os resultados da janela são emitidos quando ela fecha: o fim dela mais o **Atraso do watermark** (5 s por padrão). Mantenha o watermark em 5 s.
- Um evento que chega depois que sua janela fechou ainda atualiza o join se estiver dentro do **Atraso permitido** (0 s por padrão); caso contrário ele está atrasado: fica fora do join.
- O join guarda todo pedido aberto no seu estado: cerca de **32 KB por pedido** (o pedido com seus itens e seus eventos de pagamento). Defina **Estado por chave** como 32 KB. Quando o estado de uma janela (pedidos nela × 32 KB) é maior que **Memória** × **Instâncias**, o processador transborda para o disco, e todo evento leva 4 vezes mais tempo.
- Um slot trata cerca de 800 eventos por segundo aqui, e um Stream entrega um evento por partição por vez, então as **Partições** do Stream limitam os slots que podem trabalhar.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **Uma promoção da carteira: 30 vezes os pagamentos com carteira** e **Uma venda relâmpago: 3 vezes os pedidos e pagamentos por 40 s**. Seu design precisa passar nos três.
