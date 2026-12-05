# Solução comentada

## Para onde vai a carga

Em um dia normal o registro é tranquilo: 480 downloads de pedaços, 102 consultas de tag e 18 envios por segundo. Duas instâncias Go da API do registro dão conta disso com folga.

A implantação tem outro formato. 3.000 nós baixam cada um uma imagem nova de cerca de 3 GB, 192 pedaços de 16 MB, em cerca de 30 segundos: 3.000 × 192 ÷ 30 = 19.200 downloads de pedaços por segundo, 40 vezes a taxa normal. Cada nó também resolve a tag, então as consultas de tag sobem para cerca de 4 vezes o normal. E as requisições são quase idênticas: quase todos os nós pedem os mesmos 192 pedaços (o teste oculto deixa a popularidade muito concentrada, Zipf 1,8), e nenhum cache os viu antes, porque a imagem é nova (todo cache começa vazio).

Se todo download chegar à API do registro, a API segura um slot para cada um enquanto o S3 responde, cerca de 50 ms ou mais. 19.200 downloads por segundo precisam de cerca de 1.000 slots ocupados ao mesmo tempo, e o próprio S3 tem cerca de 1.000 slots de requisição neste modelo. Capacidade não é o problema em um dia normal. A implantação é.

## O design de referência

Os nós (e a CI) falam só com uma CDN (CloudFront, nos padrões). Atrás dela, um AWS ALB leva à Registry API (Go, 2 instâncias, o padrão), que lê e grava pedaços no S3 e guarda tags e manifestos no PostgreSQL.

Um download de pedaço pode ir para cache, então a CDN o responde na borda quando tem uma cópia. Uma falha de cache passa até a API e o S3, e a borda guarda uma cópia quando a resposta volta, então todo nó seguinte recebe um acerto. O "Agrupar misses (proteção contra stampede)" da CDN está ligado: os nós que têm falha de cache no mesmo pedaço enquanto a primeira requisição está a caminho esperam a resposta dela em vez de também irem à origem. As consultas de tag e os envios não podem ir para cache: passam pela CDN até o Load Balancer. Ligue os nós só à CDN. Se eles também puderem alcançar o Load Balancer diretamente, os downloads se dividem entre os dois caminhos e metade deles pula a borda.

Custa cerca de US$ 2.683 por mês: a CDN US$ 1.712 (toda requisição que passa por ela custa US$ 1,00 por milhão neste modelo, incluindo as consultas de tag e os envios que ela repassa, e ela também cobra os bytes das respostas que envia, a US$ 0,085 por GB), o S3 US$ 546, o PostgreSQL US$ 260, a API US$ 140 e o ALB US$ 25. "Um dia de trabalho normal" passa sem erros e com um p95 de cerca de 110,7 ms, com a API cerca de 11% ocupada. O p95 é definido pela cauda longa de pedaços raramente baixados, que ainda vão ao S3.

"3.000 nós implantam uma imagem nova" dura 30 segundos com a CDN vazia no início. Ele passa sem erros e com um p95 de cerca de 7,8 ms. A primeira requisição de cada pedaço novo é uma falha de cache, os nós que o pedem enquanto isso esperam essa resposta, e a borda guarda uma cópia; depois disso, os downloads da frota são acertos. A API fica cerca de 18% ocupada e o S3 cerca de 2%.

Só uma propriedade muda do padrão: a proteção contra stampede, para a manada de falhas de cache idênticas da implantação. Os pedaços são nomeados pelo digest e nunca mudam, então uma cópia em cache nunca pode estar desatualizada: um TTL de um dia ou de um ano seria igualmente seguro. Nesses testes curtos, a hora padrão já guarda todos os pedaços de que a implantação precisa.

## Por que a primeira tentativa quebra

O primeiro design óbvio é o mesmo registro sem a CDN: os nós alcançam o ALB, a API e o S3 diretamente. Custa cerca de US$ 1.353 por mês e passa em "Um dia de trabalho normal" com um p95 de cerca de 143,2 ms, a API cerca de 30% ocupada.

A implantação o quebra. 19.200 downloads por segundo encontram 128 slots da API. A API fica 100% ocupada, as filas dela enchem, e cerca de 90,1% de todas as requisições do teste falham, com um p95 de cerca de 670,8 ms. Os nós não conseguem iniciar os contêineres.

Comprar servidores de API não resolve. Com 20 instâncias (cerca de US$ 2.613 por mês) a API acompanha, mas o S3 vira o gargalo: fica 100% ocupado e cerca de 12,8% das requisições ainda falham. Com 40 instâncias (cerca de US$ 4.013, acima do orçamento) cerca de 10,8% ainda falham. O registro não consegue servir os mesmos bytes 3.000 vezes em 30 segundos a partir de um bucket, por mais computação que haja na frente dele.

A lição: uma implantação são milhares de requisições idênticas por um conteúdo que nunca muda. Responda as cópias na borda, e a origem vê cada pedaço só uma vez.

## O que o simulador deixa de fora

A largura de banda não é modelada: na vida real, os 9 TB que uma implantação movimenta são o que satura uma origem primeiro, e enchem os links de rede mesmo quando há slots de requisição livres. O simulador também cobra a transferência de dados da CDN como se cada resposta fosse pequena, não um pedaço de 16 MB; CDNs reais cobram cada byte, e opções dentro do cluster (um cache pull-through para cada pool de nós, ou nós compartilhando camadas entre si) evitam essa conta. Implantações reais também são escalonadas pelo orquestrador (um rolling update com limite de surge), o que espalha os downloads; este teste supõe uma implantação que começa em todo lugar ao mesmo tempo. A linha de custo do teste conta a tempestade inteira como se durasse o mês todo; o orçamento usa o dia normal.

## Coisas para experimentar

- Ligue os nós tanto à CDN quanto ao Load Balancer e execute o teste oculto. Quantos downloads ainda chegam à API?
- Remova a CDN e dê 20 instâncias à API. Qual card falha agora?
- Encurte o TTL da CDN para 10 segundos e execute a implantação. Os pedaços nunca mudam: o que um TTL curto lhe dá?
