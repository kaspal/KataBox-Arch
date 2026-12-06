# Solução comentada

## Para onde vai a carga

Três cargas dividem esta plataforma, e cada uma quebra do seu jeito.

As conexões. 3.000.000 de dispositivos mantêm cada um uma conexão MQTT. Uma instância EMQX aguenta até 1.000.000, então três bastariam em uma noite tranquila, mas um card de broker pode reiniciar, e então todo dispositivo nele cai no mesmo momento e quer voltar. Os cards que sobram precisam ter espaço para eles, e os deixam entrar a 10.000 novas conexões por segundo por instância.

As leituras. 5.400 por segundo, cada uma uma pequena escrita em um banco de séries temporais. Um serviço de ingestão Go com as 2 instâncias padrão fica cerca de 32% ocupado, e um nó InfluxDB cerca de 3%. São trabalho constante, não a lição.

Os comandos. 600 por segundo. Cada um é registrado, enviado ao seu dispositivo e marcado como entregue quando o dispositivo o confirma. Quem o envia segura um slot até a confirmação voltar: cerca de 120 ms na mediana em uma rede doméstica, até cerca de 800 ms, e muito mais quando as redes domésticas ficam lentas.

## O design de referência

Os dispositivos se conectam a 5 cards de broker EMQX de 1 instância cada, com o Jitter de reconexão do client Devices definido como 30 s. As leituras vão para um serviço de ingestão Go (2 instâncias) e para o InfluxDB. O app de celular chega a um AWS ALB e à Command API (Go, 2 instâncias), que registra o comando no PostgreSQL, o publica em uma fila RabbitMQ e responde. Dispatchers Celery (4 instâncias, concorrência de 64) pegam cada comando da fila, o enviam ao dispositivo, esperam a confirmação e o marcam como entregue no PostgreSQL.

Ele custa cerca de US$ 1.449 por mês: US$ 350 para os cinco cards de broker, US$ 280 para os dispatchers, US$ 260 para o PostgreSQL, US$ 184 para o InfluxDB, US$ 140 cada para o serviço de ingestão e a Command API, US$ 70 para o RabbitMQ e US$ 25 para o ALB. "Uma noite normal" passa com um p95 de cerca de 254,2 ms e nenhum erro. O p95 é o tempo de um comando até ser marcado como entregue: a fila, o trabalho do próprio dispatcher e a confirmação do dispositivo.

Por que essas propriedades:

- **5 cards de broker de 1 instância** (o padrão são 2 instâncias). 5.000.000 de slots para 3.000.000 de dispositivos, e 4.000.000 com um card fora. Um card é o que reinicia, então cards menores fazem tempestades menores: um card derruba 600.000 dispositivos, um quinto da frota. Com 4 cards um reinício deixaria exatamente 3.000.000 de slots, sem espaço nenhum.
- **Jitter de reconexão de 30 s** (o padrão é 0). As 4 instâncias que sobram aceitam 4 × 10.000 = 40.000 conexões por segundo. 600.000 dispositivos espalhados em 30 s voltam a 20.000 por segundo, metade disso, então nenhum é recusado.
- **Dispatchers 4 × 64** (os padrões são 2 e 8). Um slot de dispatcher fica preso pelo próprio trabalho (os 100 ms do worker), pela confirmação do dispositivo e pela escrita no banco de dados: cerca de 0,3 s, então 600 comandos por segundo mantêm cerca de 180 slots ocupados. 256 slots ficam cerca de 70% ocupados em uma noite normal. Um slot que espera um dispositivo quase não trabalha, então uma concorrência alta é barata. Com 2 instâncias (128 slots) os dispatchers não acompanham nem em uma noite normal: a fila cresce e o p95 chega a cerca de 11.164,5 ms.

"Um nó de broker reinicia para uma atualização" derruba o primeiro card de broker aos 20 s e o traz de volta aos 50 s, em uma execução de 150 segundos, com a meta de conectados reduzida para 75%. A parcela conectada cai para 80% na queda e volta a subir conforme os 600.000 dispositivos retornam nos 30 segundos seguintes. Nenhuma conexão é recusada, e o teste passa sem erros e com um p95 de cerca de 254,2 ms.

"As redes domésticas ficam lentas" acrescenta 2 segundos a toda confirmação de dispositivo dos 20 s aos 50 s, em uma execução de 120 segundos, e permite um p95 de 20 s. Os dispatchers ficam cerca de 91% ocupados ao longo da execução; os comandos esperam na fila e são entregues alguns segundos atrasados. O celular recebeu a resposta assim que o comando foi registrado. O teste passa sem erros, nada perdido e um p95 de cerca de 6.540,9 ms.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem os mesmos brokers, ingestão e bancos de dados, mas deixa o Jitter de reconexão dos dispositivos em 0 e deixa a Command API entregar ela mesma cada comando, com 4 instâncias em vez de uma fila e dispatchers. Ela custa cerca de US$ 1.239 por mês e passa em "Uma noite normal" com um p95 de cerca de 134,9 ms: sem fila, um comando é mais rápido, e os 256 slots da API ficam cerca de 45% ocupados.

Ela falha nos dois testes ocultos, cada um por um dos motivos da lição.

O reinício do broker: 600.000 dispositivos se reconectam nos mesmos 100 ms. As 4 instâncias que sobram aceitam cerca de 4.000 nesse momento e recusam o resto; os dispositivos recusados tentam todos de novo um segundo depois, juntos, e são recusados de novo. Cerca de 96,293% das requisições do teste são erros, quase todos essas recusas repetidas. Os brokers tinham o espaço; os dispositivos é que não lhes deram o tempo. O jitter só ajuda se a janela for larga o bastante: com 10 s (60.000 por segundo contra 40.000) cerca de 12,162% das requisições ainda falham; 15 s (exatamente 40.000 por segundo) passa sem nenhuma sobra.

As redes domésticas lentas: todo comando agora segura um slot da API por mais de 2 segundos. 600 por segundo precisam de bem mais de mil slots, a API tem 256, e as requisições dos celulares ficam na fila atrás deles até estourarem o timeout. Cerca de 2,207% das requisições falham, contra um limite de 0,1%. Mais instâncias de API não resolvem a um preço razoável: com 8 (cerca de US$ 1.519) cerca de 1,951% ainda falham; 20 instâncias passam, a cerca de US$ 2.359, acima do orçamento.

A questão: uma frota sobre MQTT tem dois tipos de espera. Dispositivos esperando para se reconectar precisam ser espalhados, para que um reinício de broker seja um reabastecimento lento em vez de uma tempestade. E a plataforma esperando por dispositivos pertence a uma fila com workers dimensionados para isso, para que o celular receba a resposta na hora e uma rede lenta atrase os comandos em vez de fazê-los falhar.

## O que o simulador deixa de fora

Os dispositivos não enviam as leituras pela conexão MQTT aqui: as leituras vão para o serviço de ingestão como requisições, e os brokers só mantêm conexões e levam as mensagens no sentido dos dispositivos. A confirmação do dispositivo é uma chamada externa, então um comando para um dispositivo offline (por exemplo, um que ainda está se reconectando depois do reinício) não fica guardado para ele: o MQTT real o mantém na sessão persistente do dispositivo e o entrega na reconexão, que é o que o QoS 1 com sessão persistente compra. A configuração de QoS dos brokers, mensagens retidas, assinaturas compartilhadas e o custo dos handshakes TLS durante uma tempestade também não são simulados. Dispositivos reais também fazem backoff exponencial quando recusados; aqui eles tentam de novo depois de um backoff fixo, espalhado pelo jitter.

## Coisas para testar

- Defina o Jitter de reconexão como 10 s no design de referência e rode o reinício do broker. Quantos erros?
- Passe os cinco cards de broker para um card de 5 instâncias. O que o reinício faz agora?
- Remova a fila e dê 8 instâncias à Command API. Rode "As redes domésticas ficam lentas" e compare os erros e a conta.
