# Solução comentada

## Para onde vai a carga

Os serviços fazem pouco: repassam cada pergunta e esperam a resposta. A carga está nos modelos, e no modelo grande ela é contada em tokens por minuto.

A contagem de tokens varia de pergunta para pergunta, e algumas são muito mais longas que a típica, então as médias ficam um pouco acima dos números do enunciado: cerca de 1.420 tokens por pergunta fácil (entrada e saída juntas) e cerca de 4.600 por pergunta difícil. No pico, as perguntas fáceis enviam 8 × 60 × 1.420 ≈ 682.000 tokens por minuto e as difíceis 2 × 60 × 4.600 ≈ 552.000. As perguntas fáceis só são pequenas uma a uma; há quatro vezes mais delas, então são mais da metade dos tokens.

Com todas as perguntas no modelo grande, a chave carrega cerca de 1.234.000 tokens por minuto, 82% dos seus 1.500.000. Um dia normal cabe. A newsletter triplica as perguntas fáceis: cerca de 2.046.000 + 552.000 ≈ 2.600.000 tokens por minuto. A chave guarda a cota de um minuto e a repõe conforme o minuto passa, então ela se esgota depois de cerca de 1.500.000 / (2.600.000 − 1.500.000) de minuto, mais ou menos 80 segundos, e a partir daí recusa cerca de 4 chamadas em 10 com um 429.

A conta segue os mesmos tokens. O modelo grande custa US$ 2 por milhão de tokens de entrada e US$ 10 por milhão de tokens de saída (os preços de tabela do provedor, como o registro os cita), então só as perguntas fáceis custam cerca de US$ 86.000 por mês nele. Um nó de GPU do vLLM custa US$ 734 por mês (um nó da classe g5.xlarge), não importa o que sirva.

## O design de referência

Um cliente Web com Timeout de 60.000 ms envia perguntas a um API Gateway Kong, que passa as fáceis a 2 App Servers Go e as difíceis a 2 Microservices. Os App Servers chamam um card de vLLM on GPU rodando o modelo pequeno, com 4 Instâncias (16 Slots de lote cada, o padrão) e a Velocidade de saída em 150. Os Microservices chamam um card de Claude API com o Limite de tokens por minuto em 1.500.000. Isso custa cerca de US$ 112.826 por mês: US$ 109.462 pelos tokens das perguntas difíceis na Claude API, US$ 2.936 pelos 4 nós de GPU, US$ 148 pelo gateway e US$ 140 cada pelos App Servers e pelos Microservices.

Em um dia normal só as perguntas difíceis chegam à chave: cerca de 552.000 tokens por minuto, 37% do seu limite. Uma resposta fácil ocupa um slot de lote por cerca de 1,3 s, então 8 por segundo mantêm cerca de 11 dos 64 slots ocupados: 17%. O p95 da resposta inteira é de cerca de 18,0 s, definido pelas respostas difíceis (1.200 tokens a 100 por segundo são 12 s), não há erros, e o tempo até o primeiro token fica abaixo da meta de 2,5 s.

"O dobro de perguntas difíceis" dobra o tráfego difícil por 2 minutos. A chave agora carrega cerca de 1.100.000 tokens por minuto, 74% do seu limite. O p95 é de cerca de 19,8 s, não há erros, e o tempo até o primeiro token fica abaixo de 2,5 s: o primeiro token de uma pergunta difícil leva o 1,1 s do provedor mais o tempo de ler o seu prompt, e com mais perguntas difíceis na mistura, mais dos primeiros tokens mais lentos são delas.

"Uma newsletter traz o triplo de perguntas fáceis" dura 3 minutos. A chave nem a vê. As GPUs recebem 24 perguntas fáceis por segundo, cerca de 36 slots ocupados de 64; cada resposta decodifica um pouco mais devagar quando mais slots estão ocupados, mas fica em torno de um segundo e meio. O p95 é de cerca de 12,8 s (mais do tráfego são respostas curtas) e não há erros.

Não há desafio de custo para este problema. Os tokens das perguntas difíceis são 97% da conta e o tráfego os define; o design mais barato que a busca encontrou e que passa em todos os testes custa cerca de US$ 110.868, 98% da referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo gateway e os mesmos serviços, com os App Servers e os Microservices chamando um único card de Claude API. Custa cerca de US$ 196.056 por mês, abaixo do orçamento, e passa em "Um dia normal" com o mesmo p95 de cerca de 18,0 s.

"O dobro de perguntas difíceis" também passa: cerca de 1.786.000 tokens por minuto é mais do que a chave permite, mas o minuto guardado dura cerca de 5 minutos nesse ritmo, e o teste dura 2. Uma onda mais longa a quebraria.

A newsletter a quebra com cerca de 17,9% de erros. Por volta de 77 segundos, o minuto guardado da chave se esgota, e a partir daí, segundo após segundo, de 10% a 50% das chamadas são recusadas com um 429, perguntas difíceis tanto quanto fáceis. Os serviços não são o problema: em um dia normal os App Servers ficam cerca de 16% ocupados e os Microservices cerca de 21%. O problema é o limite de tokens da chave.

Novas tentativas não resolvem. Com 3 em Novas tentativas, um Backoff entre tentativas de 200 ms e o Jitter do backoff em Completo (espera aleatória) no cliente, os erros caem para cerca de 10,4%, ainda uma falha: uma nova tentativa espera uma fração de segundo, e a chave precisa de um minuto para se repor.

O roteamento da referência com poucas GPUs também falha: com 2 Instâncias no card de vLLM, as 24 perguntas fáceis por segundo enchem os 32 slots, as respostas ficam na fila e ficam mais lentas, e a newsletter termina com cerca de 20,7% de erros e um p95 de cerca de 57,8 s. 3 Instâncias passam; a referência mantém 4 para ter folga.

A questão é esta: um modelo grande é caro em dinheiro e em cota, e a maioria das perguntas não precisa dele. Envie cada tipo de pergunta ao modelo mais barato que consegue atendê-la. Assim os tokens por minuto do modelo grande, e a sua conta, vão para o trabalho que precisa deles, e uma onda de perguntas fáceis cai em capacidade que você dimensiona e paga por mês.

## O que o simulador deixa de fora

O simulador não avalia respostas. Se as respostas do modelo pequeno às perguntas fáceis são boas o suficiente é a verdadeira pergunta por trás deste design, e você precisa respondê-la fora do simulador: com um conjunto de avaliação, feedback dos usuários e uma forma de repassar uma pergunta ao modelo grande quando o pequeno não tem certeza. Aqui as perguntas chegam já rotuladas como fáceis ou difíceis; um roteador real precisa decidir, com regras ou um classificador, e às vezes erra. A velocidade do modelo pequeno é a Velocidade de saída que você define, não um modelo medido. Aqui os nós de GPU iniciam instantaneamente e nunca falham; os reais levam minutos para carregar um modelo e precisam de reservas. O nível do provedor é definido pelo problema: os cards de Claude API mostram os seus limites somente leitura. Cache de prompt, streaming além do primeiro e do último token e as filas do próprio provedor não são simulados. Os preços dos tokens e o preço do nó de GPU são os números do registro, a partir dos preços de tabela dos provedores.

## Coisas para testar

- Coloque o card de vLLM em 2 Instâncias e rode a newsletter. Encontre o segundo em que as respostas começam a ficar na fila.
- Conecte os App Servers ao card de Claude API além do card de vLLM. Que parcela das perguntas fáceis agora gasta os tokens da chave, e o que isso faz com a conta?
- Conecte os Microservices ao card de vLLM em vez da Claude API, e olhe os slots das GPUs e o p95. O simulador deixa; se as respostas ainda seriam boas o suficiente é a pergunta que ele não consegue resolver.
