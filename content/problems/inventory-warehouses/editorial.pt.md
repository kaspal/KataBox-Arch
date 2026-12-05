# Solução comentada

## Para onde vai a carga

A 3.000 requisições por segundo, 2.700 são visualizações de página e 300 são pedidos. As visualizações de página são muito desiguais: com uma popularidade Zipf de 1,2 sobre 1 milhão de registros, só o registro mais popular recebe cerca de 19% delas, umas 500 leituras por segundo em um dia normal. Uma tabela NoSQL mantém cada registro em uma única partição, então todas essas leituras vão para a mesma partição, não importa quantas partições a tabela tenha. Uma partição do DynamoDB atende cerca de 3.000 leituras por segundo, e uma escrita custa a ela tanto quanto 3 leituras.

"Um lançamento de tênis" multiplica o tráfego por 5 durante 30 segundos. O registro mais popular receberia então cerca de 2.500 leituras por segundo sozinho, perto de uma partição inteira, antes de contar os outros registros que a dividem com ele. Os pedidos também sobem 5 vezes, para 1.500 por segundo, e cada um deles é uma leitura e uma escrita que nenhum cache consegue absorver.

Os pedidos também disputam entre si. 20% deles são de um produto popular, estocado em 5 armazéns: em um dia normal são 60 pedidos por segundo, 12 para cada registro de estoque. Em "As últimas unidades de um item popular" os pedidos dobram, e 24 pedidos por segundo atingem cada um desses registros. Uma leitura e uma escrita levam alguns milissegundos, então muitas vezes dois pedidos leem a mesma contagem antes que qualquer um grave.

Então há três problemas separados: as leituras de um registro popular, o volume de escritas durante um lançamento e os pedidos disputando a mesma contagem.

## O design de referência

Um AWS ALB envia os compradores para 4 App Servers Go. As visualizações de página vão em cache-aside por um Cache Redis com um TTL de 5 s, na frente de uma tabela DynamoDB com 16 partições e "Escritas condicionais (verificar e gravar em um passo)" ativado. Os pedidos leem e gravam direto na tabela. Isso custa cerca de US$ 1.106 por mês: US$ 776 do DynamoDB, US$ 280 dos App Servers, US$ 25 do ALB e US$ 24 do Redis.

Cada peça resolve um dos problemas:
- **O cache absorve as leituras populares.** A página de um produto popular é respondida pelo Redis, e seu registro é lido da tabela uma vez a cada 5 segundos, em vez de milhares de vezes por segundo. O TTL cai do padrão de 300 s para 5 s porque uma contagem de estoque muda a cada pedido: um "restam 3" de 5 minutos atrás pode estar muito errado, enquanto um de 5 segundos atrás é uma boa indicação. Mesmo assim, cerca de 47,5% das leituras de estoque são mais antigas que o último pedido em um dia normal. Isso é aceito: a página é uma indicação, e quem decide é o pedido.
- **As partições absorvem as escritas.** Pedidos não podem ir para o cache. 16 partições em vez das 4 padrão espalham os 1.500 pedidos por segundo do lançamento por mais partições. No DynamoDB sob demanda, as partições não custam nada a mais aqui; você paga por requisição.
- **A escrita condicional impede a venda além do estoque.** O pedido grava "uma unidade a menos, só se a contagem ainda for a que eu li" (uma condition expression do DynamoDB). Quando dois pedidos disputam, uma escrita tem sucesso e a outra é recusada de forma limpa: esse cliente fica sabendo que o item acabou de esgotar naquele armazém, e a loja pode oferecer o próximo.

Em "Um dia normal" o p95 fica em cerca de 26,6 ms, sem erros, e a tabela fica cerca de 5% ocupada. Em "Um lançamento de tênis" o p95 se mantém em cerca de 26,6 ms, com cerca de 0,006% de erros. Em "As últimas unidades de um item popular" o p95 fica em cerca de 29,9 ms, sem vendas além do estoque.

Os ajustes mostraram que cada peça é necessária:
- O cache e as escritas condicionais com as 4 partições padrão falham no lançamento: cerca de 1,11% de erros, porque os pedidos do lançamento enchem as partições.
- Escritas condicionais e 32 partições sem cache também falham no lançamento: cerca de 6,2% de erros. Mais partições espalham muitos registros, mas o registro mais popular continua tendo uma única partição, e ela está cheia.

Um armazenamento diferente muda os números. Um cluster Cassandra autogerenciado de 4 nós, com escritas condicionais e sem cache, passa em todos os testes por cerca de US$ 1.305 por mês: aqui cada partição do Cassandra é um nó inteiro, com muito mais espaço que uma partição do DynamoDB, então um registro popular cabe. É a mesma lição em um tamanho maior: um registro popular continua vivendo em um só lugar, e um lançamento maior o encheria.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum são os mesmos App Servers sobre uma tabela DynamoDB com os valores padrão: 4 partições, sem escritas condicionais e sem cache. Os pedidos leem a contagem e depois a gravam. Custa cerca de US$ 1.786 por mês, a maior parte pelas leituras que um cache teria absorvido, e passa em "Um dia normal" com um p95 de cerca de 27,7 ms. A tabela já fica cerca de 44% ocupada.

"Um lançamento de tênis" a quebra de imediato. Desde o primeiro segundo do pico, cerca de 53% das requisições falham a cada segundo, e cerca de 44,4% falham ao longo de toda a execução. A partição que guarda o registro popular não dá conta, e as outras estão cheias com os pedidos do lançamento.

"As últimas unidades de um item popular" a quebra de uma segunda forma. Seus erros são baixos, cerca de 0,1%, mas 2.311 unidades são vendidas duas vezes em um minuto: pares de pedidos que leram a mesma contagem e os dois gravaram "uma a menos". O teste não permite nenhuma.

O ponto é este: mais partições espalham muitas chaves, mas nunca dividem uma chave popular, então leituras populares que podem estar um pouco atrasadas pertencem a um cache. E uma contagem que precisa ser exata é alterada com uma escrita condicional, nunca com uma leitura e uma escrita separada.

## O que o simulador deixa de fora

O DynamoDB real divide uma partição popular com o tempo e adiciona capacidade de burst, e o DAX é o cache gerenciado que normalmente se coloca na frente dele; aqui as partições são fixas e o Redis faz o papel do cache. Um pedido aqui tira uma unidade de um armazém: recorrer ao próximo armazém quando um esgota, reservar estoque enquanto um pagamento é processado e devolver estoque em devoluções não são simulados. Escritas condicionais no Cassandra (lightweight transactions) custam várias idas e voltas na vida real; aqui custam o mesmo que uma escrita normal.

## O que experimentar

- Desligue as escritas condicionais na referência e rode "As últimas unidades de um item popular". Conte as vendas além do estoque.
- Remova o Cache Redis da referência e aumente as partições para 32. Rode "Um lançamento de tênis" e compare seus erros com os da referência.
- Defina o TTL do cache em 60 s e rode "Um dia normal". Compare quantas leituras de estoque estão desatualizadas com um TTL de 5 s.
