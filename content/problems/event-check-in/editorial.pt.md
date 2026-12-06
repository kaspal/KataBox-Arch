# Solução comentada

## Para onde vai a carga

A 4.000 requisições por segundo, 2.000 são verificações e 2.000 são liberações. Sem um cache, cada verificação é uma leitura no banco de dados e cada liberação é uma leitura e uma escrita: 6.000 chamadas ao banco de dados por segundo para um único card PostgreSQL. Quando o estádio abre os portões, o tráfego fica 3 vezes maior durante 30 segundos: 12.000 requisições e 18.000 chamadas ao banco de dados por segundo.

As verificações parecem um trabalho para um cache, mas não o habitual. Cada um dos 3 milhões de ingressos é lido cerca de uma vez, então um cache que se preenche em uma falha de cache e esquece depois de alguns minutos nunca vê o mesmo ingresso duas vezes. A lista de ingressos válidos é conhecida antes de os portões abrirem; o cache precisa guardá-la inteira, a noite toda.

As liberações são a outra metade. 5% delas, 100 por segundo, caem em 200 códigos de barras copiados. Entre a leitura e a escrita da liberação há uma ida e volta do App Server, e duas cópias em duas catracas cabem nesse intervalo.

## O design de referência

Um AWS ALB envia os leitores para 4 App Servers em Go. As verificações passam por um Cache Redis, o Valid Tickets Cache, com 4 GB de memória e um TTL de 43.200 s, até o PostgreSQL Tickets DB. As liberações vão para o PostgreSQL, com "Escritas condicionais (verificar e gravar em um passo)" ligado. Isso custa cerca de US$ 614 por mês: US$ 280 para os App Servers, US$ 260 para o PostgreSQL, US$ 49 para o Redis e US$ 25 para o ALB.

Cada prop alterada tem um motivo:
- **O TTL é a duração da noite.** 43.200 s são 12 horas, então um ingresso carregado antes de os portões abrirem ainda está lá quando o seu fã chega. Com os 300 s padrão, o cache esquece os ingressos antes de eles serem lidos: "O estádio abre os portões" então falha com cerca de 6,2% de erros e um p95 de cerca de 230 ms, quase como se não houvesse cache.
- **A memória guarda todos os ingressos.** 3 milhões de registros de 1 KB são 3 GB; 4 GB guardam todos com folga. Os 2 GB padrão guardam dois terços deles, e o resto sempre vai para o banco de dados.
- **A liberação é um único passo atômico.** Com escritas condicionais, a liberação é `UPDATE tickets SET used_at = now() WHERE id = ? AND used_at IS NULL`. O banco de dados verifica e marca no mesmo passo, então quando duas cópias disputam, um fã entra e o outro leitor mostra "já usado".

Em "Um sábado à noite movimentado" o p95 é de cerca de 35,1 ms, sem erros; ao longo da execução os App Servers ficam cerca de 23% ocupados e o PostgreSQL cerca de 27%. Em "O estádio abre os portões" o p95 fica em cerca de 35,1 ms, sem erros e sem conflitos; as médias da execução são cerca de 46% e 54%.

O cache pode ficar um instante atrás: uma verificação de um ingresso liberado há pouco ainda pode dizer "não usado" (cerca de 0,1% das leituras no teste da abertura dos portões). Tudo bem. A verificação só acende o leitor; a liberação condicional decide quem entra.

Para o desafio de custo, um design de prova fica em 73% do custo da referência, abaixo da meta de 75%. Ele mantém a mesma forma, o TTL longo e as escritas condicionais, com 3 App Servers, um cache de 2 GB e Aurora PostgreSQL no lugar do PostgreSQL.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo ALB e 4 App Servers na frente de um único card PostgreSQL, sem cache e sem escritas condicionais. Custa cerca de US$ 565 por mês e passa em "Um sábado à noite movimentado" com um p95 de cerca de 35,8 ms. Ela já deixa cópias entrarem: cerca de 37 conflitos acontecem nessa execução, mas esse teste não os avalia.

"O estádio abre os portões" a quebra de duas formas. Cada verificação vai para o banco de dados, o PostgreSQL fica lento com 18.000 chamadas por segundo, e os App Servers enchem esperando por ele: cerca de 10% das requisições falham, com um p95 de cerca de 240 ms. Enquanto isso, as liberações disputam os códigos de barras copiados: cerca de 267 conflitos, cada um sendo um segundo fã passando pelo portão com o mesmo ingresso. O teste não permite nenhum.

O ponto é este: um cache só ajuda se o dado estiver nele quando for pedido. Aqui o dado é conhecido com antecedência e lido uma vez, então carregue tudo e guarde a noite toda. E um limite como "uma entrada por ingresso" é garantido por uma escrita condicional, não por ler primeiro e gravar depois.

## O que o simulador deixa de fora

Carregar a lista de ingressos antes de os portões abrirem não é simulado: o cache começa aquecido, como se tivesse sido carregado. Ingressos vendidos na bilheteria hoje à noite, e ingressos cancelados, também precisariam chegar ao cache. Leitores reais continuam funcionando offline com uma cópia local da lista e sincronizam suas liberações depois, o que traz suas próprias duplicatas para reconciliar. Um único nó Redis e um único banco de dados são pontos únicos de falha aqui; nenhum teste os derruba.

## Coisas para tentar

- Desligue "Escritas condicionais (verificar e gravar em um passo)" na referência e rode "O estádio abre os portões". Conte os conflitos.
- Volte o TTL do cache para 300 s e rode o teste da abertura dos portões. Veja a carga do PostgreSQL voltar.
- Reduza o cache para 2 GB e compare a carga do PostgreSQL com a de 4 GB.
