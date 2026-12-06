# Solução comentada

## Para onde vai a carga

A sinalização é pequena: 100 requisições por segundo, cada uma uma escrita curta do estado de uma sala. A mídia é o problema. 6.000 pessoas em chamadas seguram cada uma um stream em um servidor de mídia enquanto a chamada durar, e cada uma delas precisa caber em algum lugar.

Quanto um servidor carrega depende do que ele faz com o vídeo. Um MCU decodifica o vídeo de cada participante e codifica uma nova imagem, o que é um trabalho pesado: uma instância Wowza carrega 8 streams por US$ 250 por mês. Carregar 6.000 desse jeito exige 750 instâncias, cerca de US$ 187.500 por mês. Um SFU só encaminha pacotes: uma instância LiveKit carrega 500 por US$ 70. Carregar 6.000 exige 12 instâncias, US$ 840 por mês. O atraso difere tanto quanto o custo: cerca de 0,2 s de ponta a ponta por um SFU, cerca de 7 s por um servidor de transcodificação.

A segunda questão é onde ficam os servidores. Os participantes se distribuem por todos os servidores de mídia que conseguem alcançar. Quando uma região apaga, todos nos servidores dela se reconectam aos da outra região, então cada região precisa conseguir carregar os 6.000 sozinha.

## O design de referência

O design tem duas regiões, us-east e eu-west, construídas do mesmo jeito. Em cada uma, um AWS ALB alcançado por uma conexão `ws` envia a sinalização para 2 App Servers Go, que escrevem o estado da sala em um cartão Amazon DynamoDB. O cartão DynamoDB em us-east é o primário, unido por uma conexão Replicar ao de eu-west. Os clientes estão conectados direto a um Servidor de mídia LiveKit no modo SFU em cada região, com 15 instâncias cada.

Custa cerca de US$ 2.596 por mês: US$ 2.100 dos dois cartões LiveKit, US$ 280 dos App Servers de sinalização, US$ 166 do DynamoDB e US$ 50 dos dois ALBs.

Em "Uma tarde de trabalho normal" os participantes se dividem entre as duas regiões, cerca de 3.000 nos 7.500 streams de cada cartão. O p95 é de cerca de 200 ms, o atraso de encaminhamento do SFU, sem erros, e todo participante está conectado.

"Um cartão de servidor de mídia reinicia durante um deploy" derruba o cartão LiveKit de us-east por 30 s. Os participantes dele se reconectam a eu-west, que tem espaço para todos; pelo menos 99,9% dos participantes continuam conectados em cada segundo, e nada falha.

"A região do banco de dados de chamadas apaga" perde us-east dos 30 s até o fim. Os participantes dela se reconectam a eu-west, de novo com pelo menos 99,9% conectados em cada segundo. A sinalização falha por alguns segundos, até os health checks pararem de mandá-la para a região apagada e o DynamoDB promover a réplica de eu-west: cerca de 3,5% das requisições falham, abaixo dos 10% que o teste permite. "A outra região apaga" perde eu-west no lugar. O primário continua rodando, então só falha a sinalização enviada para eu-west antes de os health checks perceberem: cerca de 0,68% das requisições.

Props alteradas em relação aos padrões:
- **Instâncias LiveKit 15** em cada região (padrão 2). Qualquer uma das regiões precisa carregar os 6.000 participantes: 12 instâncias é o mínimo que cabe, sem espaço para uma rajada de pessoas entrando ou uma reconexão lenta. 15 carregam 7.500, então uma região que assume fica 80% cheia.
- **Modo SFU** é o padrão do LiveKit; é a escolha de que trata o problema.

Para o desafio de custo, um design de prova custa cerca de US$ 2.036, 78% da referência: 12 instâncias LiveKit e 1 App Server de sinalização em cada região. Ele passa porque os testes nunca colocam mais de 6.000 participantes em uma região, e a reconexão é instantânea no simulador; sem folga nenhuma, algumas pessoas a mais entrando durante uma tomada de controle seriam recusadas.

## Por que a primeira tentativa falha

Uma primeira tentativa comum mistura cada chamada em um servidor, como faz um MCU: um AWS ALB e 2 App Servers Go de sinalização em um cartão DynamoDB, e os clientes conectados a um Servidor de mídia Wowza no modo de transcodificação com 10 instâncias. São US$ 2.500 de servidores de mídia de um total de US$ 2.831, perto do orçamento, e ela carrega 80 streams.

Em "Uma tarde de trabalho normal", só 80 dos 6.000 participantes conseguem um stream. Os outros são recusados, tentam de novo a cada segundo e são recusados de novo: cerca de 98,3% das requisições falham. Os 80 que estão conectados se veem com cerca de 6,9 s de atraso no p95: três segmentos de 2 s mais 1 s de transcodificação. Os dois testes ocultos falham do mesmo jeito, com cerca de 99,6% de erros. A correção não é mais instâncias Wowza: carregar todo mundo exigiria 750 delas, mais de 50 vezes o orçamento.

Vale conhecer duas meias-correções:
- LiveKit no modo de transcodificação com segmentos de 0,5 s, em um único lugar, carrega todo mundo e continua barato aqui, mas o atraso é de cerca de 2,5 s no p95. O teste normal falha na latência.
- LiveKit no modo SFU com 15 instâncias, sem regiões, passa nos testes visíveis, mas perde tudo com a região dele: cerca de 99,5% de erros quando a região do banco de dados apaga. Duas regiões com 8 instâncias cada passam na tarde normal, mas não conseguem carregar todo mundo em uma região: cerca de 93,7% de erros no mesmo teste.

A lição é esta: para pequenas chamadas em grupo, encaminhe os streams; não os misture. Um SFU carrega cerca de sessenta vezes mais participantes por instância que um servidor de transcodificação, com um quinto de segundo de atraso em vez de segundos. Depois dimensione-o para o dia em que uma região se perde: cada região precisa carregar todas as chamadas.

## O que o simulador deixa de fora

Um participante aqui é um stream. Um SFU real encaminha o vídeo de cada participante para todos os outros da chamada, então o trabalho dele cresce com o quadrado do tamanho da chamada, e ele usa simulcast para mandar a cada espectador uma qualidade que caiba; um MCU real manda a cada participante um único stream misturado. Os caminhos de rede não são simulados: servidores de mídia na outra região carregam um participante tão bem quanto o próximo, sem atraso extra, e clientes reais escolhem o servidor mais próximo. O WebRTC roda sobre UDP, por servidores TURN quando um firewall exige; nada disso é modelado, nem a largura de banda (a configuração Largura de banda do cartão é uma anotação). Reconectar é instantâneo assim que um servidor tem espaço; clientes reais levam um ou dois segundos para renegociar.

## Coisas para testar

- Reduza cada cartão LiveKit para 8 instâncias e execute "Um cartão de servidor de mídia reinicia durante um deploy".
- Mude os servidores de mídia da referência para o modo de transcodificação e execute o teste normal. Compare o p95.
- Remova o servidor de mídia da região eu-west e veja o custo de que o de us-east precisaria para carregar todo mundo com folga.
