# Solução comentada

## Para onde vai a carga

A 3.000 requisições por segundo, 1.800 são visualizações de página e 1.200 são lances. Cada lance é uma leitura e uma escrita no banco de dados. 20% dos lances, 240 por segundo, caem em 50 leilões nos seus últimos segundos: cerca de 5 por segundo em cada um. Entre a leitura e a escrita de um lance há uma ida e volta do App Server, e nesse ritmo dois lances no mesmo leilão muitas vezes caem na mesma brecha.

Os envios são o maior fluxo. 300.000 espectadores recebem cada um um novo maior lance a cada 5 segundos em média: 60.000 mensagens por segundo. Uma instância Socket.IO mantém até 100.000 conexões e envia 50.000 mensagens por segundo, então em uma noite normal 4 instâncias fazem os dois trabalhos com folga.

"Os últimos segundos dos grandes leilões" multiplica tudo por 5 durante 20 segundos, a partir dos 20 segundos: 15.000 requisições, 6.000 lances e 300.000 envios por segundo. As conexões não mudam; as mensagens que elas carregam, sim.

## O design de referência

Um AWS ALB envia as visualizações de página e os lances para 6 App Servers em Go, e as conexões WebSocket para o Bid Push Gateway, 9 instâncias Socket.IO. As visualizações de página seguem o padrão cache-aside por um Cache Redis, com os valores padrão, até o PostgreSQL Auctions DB. Os lances vão para o PostgreSQL, com "Escritas condicionais (verificar e gravar em um passo)" ativado. Isso custa cerca de US$ 1.359 por mês: US$ 630 do gateway de push, US$ 420 dos App Servers, US$ 260 do PostgreSQL, US$ 25 do ALB e US$ 24 do Redis.

Cada escolha responde a uma parte do encerramento:
- **O lance é um único passo atômico.** Com escritas condicionais, um lance é `UPDATE auctions SET top_bid = ?, leader = ? WHERE id = ? AND top_bid < ?`. O banco de dados compara e grava no mesmo passo, então quando dois lances disputam, o maior é guardado e o outro participante é informado na hora de que foi superado.
- **Os gateways são dimensionados para o pico.** 9 instâncias enviam 450.000 mensagens por segundo, então as 300.000 por segundo do encerramento as deixam cerca de dois terços ocupadas. Manter 300.000 conexões exigiria só 3.
- **O cache recebe as visualizações de página.** Sem ele, as visualizações extras do encerramento vão para o PostgreSQL junto com os lances, e os App Servers lotam esperando: a referência sem o cache falha no teste do encerramento com cerca de 18% de erros.

Em "Uma noite movimentada" o p95 fica em cerca de 1 ms, sem erros: quase tudo o que é medido é um envio, e os envios saem assim que chegam. Ao longo da execução, os App Servers ficam cerca de 11% ocupados e o PostgreSQL cerca de 18%. Em "Os últimos segundos dos grandes leilões" o p95 continua em cerca de 1 ms, sem erros e sem conflitos; as médias da execução ficam em cerca de 25% e 41%.

Uma visualização de página pode mostrar um maior lance que já está velho: cerca de 21% das leituras em "Uma noite movimentada" vêm de uma cópia em cache mais antiga que o último lance do leilão. Tudo bem. A página é um ponto de partida; o envio traz o preço ao vivo, e a escrita condicional decide quem lidera.

Para o desafio de custo, um design de prova sai a 68% do custo da referência, abaixo da meta de 70%. Ele mantém as escritas condicionais e o cache, com 4 App Servers, Aurora PostgreSQL no lugar do PostgreSQL, um Redis de 0,5 GB e 6 instâncias do gateway de push: exatamente as 300.000 mensagens por segundo do encerramento, sem nada de folga.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem o mesmo ALB, os mesmos App Servers, cache e PostgreSQL, sem escritas condicionais, e um gateway de push de 4 instâncias Socket.IO: o suficiente para as conexões e para os envios de uma noite normal. Custa cerca de US$ 1.009 por mês e passa em "Uma noite movimentada" com um p95 de cerca de 1 ms. Ela já tem disputas: cerca de 942 conflitos acontecem nessa execução, mas esse teste não os julga.

"Os últimos segundos dos grandes leilões" a quebra duas vezes. Os lances disputam nos leilões que estão encerrando: cerca de 7.458 conflitos, cada um com dois participantes informados de que lideram, ou um lance maior perdido sob um menor. E 4 instâncias enviam 200.000 mensagens por segundo enquanto chegam 300.000: os novos maiores lances ficam na fila nos gateways durante todo o pico e só se esvaziam uns 13 segundos depois que ele termina. O p95 chega a cerca de 9,3 s, então os espectadores descobrem que foram superados depois que o leilão já encerrou.

A lição é esta: o encerramento de um leilão é uma disputa e uma transmissão ao mesmo tempo. Deixe o banco de dados decidir a disputa em um único passo condicional, e dimensione os gateways de push para as mensagens do segundo mais movimentado, não para as conexões de um segundo médio.

## O que o simulador deixa de fora

O simulador envia a um ritmo fixo por espectador; ele não liga cada envio ao lance que o causou, e não envia cada envio só aos espectadores daquele leilão. Sites de leilão reais também estendem um leilão por um ou dois minutos quando chega um lance nos últimos segundos, o que espalha a disputa final. Um único lock de linha do PostgreSQL também faria os lances em um leilão ficarem na fila um atrás do outro; aqui essa serialização não custa tempo extra.

## Coisas para testar

- Desative "Escritas condicionais (verificar e gravar em um passo)" na referência e execute o teste do encerramento. Conte os conflitos.
- Baixe o gateway de push para 5 instâncias e execute o teste do encerramento. Observe o p95.
- Remova o Cache Redis da referência e execute o teste do encerramento. Observe os App Servers.
