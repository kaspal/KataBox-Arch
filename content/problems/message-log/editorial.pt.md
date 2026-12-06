# Solução comentada

## A largura do log

Um evento segura sua partição do momento em que um consumidor o pega até a escrita no livro-razão terminar: os 10 ms de trabalho, a escrita e os saltos entre eles. Em uma hora normal cerca de 20 eventos estão em andamento a cada momento. No dia de pagamento, a 2,5 vezes o tráfego, cerca de 52 estão.

Dois números limitam isso. O Stream entrega no máximo um evento por partição, então o número de partições é um teto rígido. E cada evento em andamento precisa de um slot de consumidor. O menor dos dois é a largura real do log. Slots de consumidor acima do número de partições nunca recebem um evento; partições acima dos slots de consumidor nunca são lidas.

Uma queda acrescenta um terceiro número. Quando os consumidores morrem, os eventos que eles estavam aplicando não voltam de imediato: o log os guarda, e às partições deles, até a sessão de cada consumidor expirar (45 s por padrão). Os consumidores podem reiniciar em segundos e ainda encontrar uma boa parte da largura do log travada.

## O design de referência

Uma Producer API Go (2 instâncias, o padrão) acrescenta a um Stream Kafka com 96 partições, aumentadas das 6 padrão, e um timeout de sessão de 10 s, reduzido de 45 s. Quatro cards Worker Celery, Ledger consumer 1 a 4, o consomem: 3 instâncias cada com os 8 slots padrão, 96 slots no total, um para cada partição, e um tempo de serviço de 10 ms. Eles gravam em um livro-razão PostgreSQL. O design custa cerca de US$ 1.393 por mês: US$ 840 para os consumidores, US$ 260 para o PostgreSQL, US$ 153 para o Kafka e US$ 140 para a API.

96 partições são perto do dobro do pico do dia de pagamento, de cerca de 52 em andamento. Em "Uma hora normal" e em "Dia de pagamento" o p95 é de cerca de 47 ms, e os consumidores ficam cerca de 22% e 36% ocupados.

"Os consumidores caem e reiniciam no pico do dia de pagamento" derruba todos os consumidores aos 30 segundos, durante o pico do dia de pagamento, e os traz de volta 5 segundos depois. Enquanto eles estão fora nada é aplicado, e cerca de 12.500 eventos se acumulam no log. Quando eles voltam, os eventos que estavam segurando quando morreram ainda mantêm suas partições até o timeout de sessão de 10 segundos acabar, então durante esses segundos o log fica mais estreito do que a fila acumulada precisa. Depois a largura inteira volta e a fila acumulada esvazia. O p95 é de cerca de 6,0 s, dentro dos 15 s do teste, e nada se perde.

As duas mudanças se apoiam. Com o timeout de sessão padrão de 45 s, as mesmas 96 partições falham no teste de queda: as partições travadas continuam travadas pelo resto do pico, e o p95 é de cerca de 19,4 s. Com um timeout de 10 s, 64 partições ainda passam (cerca de 9,3 s), e com 128 partições até o padrão de 45 s passa (cerca de 4,4 s). Largura e um timeout curto são duas formas de comprar a mesma coisa: espaço sobrando para a fila acumulada enquanto uma queda está sendo resolvida. O design de referência leva um pouco de cada. Um timeout de sessão real não pode ir muito abaixo de 10 s: um consumidor que pausa por uma coleta de lixo longa ou uma escrita lenta seria expulso do grupo e as partições dele seriam movidas à toa.

Para o desafio de custo, um design de prova fica em US$ 903, 65% do design de referência: as mesmas configurações do Stream com 7 instâncias de consumidor em vez de 12, um servidor de API e um livro-razão Aurora PostgreSQL. O design de referência mantém um slot para cada partição, então o pico do dia de pagamento deixa os consumidores bem abaixo de metade ocupados.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum mantém o Stream perto dos valores padrão, com 24 partições e o timeout de sessão de 45 s, e dois cards de consumidor de 2 instâncias cada: 32 slots, custando cerca de US$ 833. Ela passa em "Uma hora normal" com um p95 de cerca de 50 ms. Os consumidores dela informam 65% de ocupação, mas 8 dos 32 slots nunca podem receber um evento: há só 24 partições.

No dia de pagamento cerca de 52 eventos querem estar em andamento e só 24 podem. A fila acumulada cresce durante todo o pico, e o p95 é de cerca de 46,5 s.

A queda no pico é pior. A fila acumulada do pico e a queda se somam, as partições que os consumidores mortos seguravam ficam travadas por 45 s, e o buffer do log enche: ele começa a recusar appends. Cerca de 2,2% dos eventos falham na Producer API, e o p95 do resto é de cerca de 89 s.

Corrigir um número só não basta:
- Aumentar só as partições para 96 ainda falha no dia de pagamento, com um p95 de cerca de 24,2 s: os 32 slots de consumidor agora são o teto, e estão 92% ocupados.
- Aumentar só os consumidores para 2 cards de 6 instâncias, 96 slots, não muda nada no dia de pagamento (cerca de 46,5 s): 72 desses slots esperam por uma partição que nunca vem, e a conta cresce para cerca de US$ 1.393.

A questão: em um log particionado, as partições são o paralelismo. Defina-as acima dos consumidores de que você vai precisar no seu pior dia, dê aos consumidores slots suficientes para usá-las, e mantenha o timeout de sessão tão curto quanto seus consumidores conseguem tolerar com segurança, porque uma queda leva junto as partições que segurava até o timeout dizer o contrário.

## O que o simulador deixa de fora

O simulador não coloca cada conta em uma partição específica. O log dele é uma linha só com um teto de um evento em andamento por partição, e uma queda trava as partições dos eventos que estavam em andamento, não toda partição que o consumidor morto possuía. Em um log real a parcela inteira do consumidor morto para até o grupo rebalancear, então uma queda custa mais lá, e uma conta quente pode fazer de uma partição o gargalo, não importa quantas haja. As partições do Kafka são de graça aqui; na vida real cada uma custa memória do broker e file handles e deixa um rebalanceamento mais lento, então milhares de partições não são de graça. Consumidores reais também fazem commit da posição em lotes, então depois de uma queda alguns eventos são aplicados duas vezes: um livro-razão precisa de escritas idempotentes, com a chave no id do evento.

## Coisas para testar

- Volte o timeout de sessão do design de referência para 45 s e rode o teste oculto.
- Reduza as partições para 64 com o timeout de 10 s, depois para 48, e observe o dia de pagamento.
- Junte os quatro cards de consumidor em um card de 12 instâncias. Os slots são os mesmos; compare o p95 do dia de pagamento e o custo.
