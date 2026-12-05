# Solução comentada

## Para onde vai a carga

Uma pergunta usa cerca de 500 + 120 = 620 tokens. A conta permite 400.000 tokens por minuto, cerca de 6.700 por segundo, então no máximo cerca de 10,75 perguntas por segundo podem chegar ao modelo. O pico é de 12 por segundo: enviar toda pergunta ao modelo já passa do limite em um dia normal, e cada pergunta enviada custa cerca de um quinto de centavo (500 tokens de entrada a US$ 2 por milhão, 120 de saída a US$ 10 por milhão).

Então a questão é quantas delas o modelo realmente precisa responder. O tráfego diz: 60% das perguntas do dia a dia significam o mesmo que uma anterior, e 95% das do assunto viral também. Mas o mesmo significado raramente é o mesmo texto. Um cache de chave exata só acerta nas redações comuns e idênticas (aqui cerca de um terço das perguntas); um cache semântico compara significados e consegue responder a toda quase repetição que já viu.

Os testes ocultos pressionam as duas metades. "Uma pergunta viraliza: o triplo do tráfego" multiplica o assunto viral por 41, então ele vira cerca de dois terços de 36 perguntas por segundo, escritas de 50.000 formas diferentes. "O pico da noite, e um nó de cache reinicia" roda 1,5 vez o tráfego por 180 s e derruba o cache aos 20 s, por 5 s.

## O design de referência

O cliente Web envia as perguntas a um card App Server Go (2 instâncias). O App Server lê um Cache Redis com Modo "Semântico (quase repetições)" e 2 GB de memória, ligado com Replicar a um segundo Cache Redis com as mesmas configurações. Em uma falha de cache ele chama um card Model Inference Claude API com os valores padrão e coloca a resposta no cache. 100.000 redações de 8 KB cada (a resposta e seu embedding) dão cerca de 800 MB, então 2 GB comportam todas.

Ele custa cerca de US$ 27.743 por mês: cerca de US$ 27.554 para os tokens do modelo, US$ 140 para os App Servers e US$ 24 para cada Redis. Quase tudo é token. Em um dia normal cerca de 4,6 perguntas por segundo chegam ao modelo, cerca de 171.000 tokens por minuto, 43% do limite. O p95 é de cerca de 3.144 ms, definido pelas perguntas que vão ao modelo; uma busca semântica acrescenta cerca de 15 ms (o embedding e a busca), muito menos que qualquer chamada ao modelo. Os 0,14% de erros são as respostas mais longas, que passam do timeout de 5 s do cliente.

No teste viral, as quase repetições ajudam mais onde são necessárias: cerca de 5,8 perguntas por segundo chegam ao modelo, cerca de 215.000 tokens por minuto, mesmo chegando três vezes mais perguntas. O p95 cai para cerca de 2.683 ms, porque mais respostas vêm do cache, e os erros ficam em 0,07%.

No teste de reinício, o nó derrubado faz falhar as requisições que chegam a ele nos cerca de 2 segundos antes de os health checks perceberem; depois a réplica responde. Quando o nó volta, ele ressincroniza a cópia da réplica em vez de começar vazio. Os erros ficam em cerca de 0,75%, abaixo dos 3% do teste.

O desafio de custo não encontrou um design mais barato que passe (nenhum desafio, depois de 60 avaliações): os tokens do modelo são mais de 99% da conta, e a parcela de perguntas que um cache consegue responder é definida pelo tráfego, não pelo design.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo App Server e o mesmo modelo com um Cache Redis de 2 GB no Modo padrão, "Chaves exatas", com o TTL padrão de 300 s. Ela custa cerca de US$ 46.259, porque cerca de dois terços das perguntas ainda chegam ao modelo, e passa em "Um dia normal" com um p95 de cerca de 3.271 ms e cerca de 283.000 tokens por minuto, 71% do limite.

Quando o assunto viraliza, o cache exato quase não ajuda: 50.000 redações espalhadas por igual quase nunca se repetem palavra por palavra. Cerca de 32 perguntas por segundo chegam ao modelo, perto de 1,2 milhão de tokens por minuto, três vezes o limite. O token bucket guarda a cota de um minuto, então o primeiro meio minuto ainda passa; a partir de cerca de 26 s, perto de metade das chamadas recebe um 429, e o teste termina com cerca de 43% de erros.

O teste de reinício não a pega. O cache volta vazio, mas toda resposta do modelo é colocada de volta nele, e as redações comuns são perguntadas de novo em segundos, então ele logo volta a responder seu terço das perguntas. As requisições que chegam ao nó derrubado nos 2 segundos antes de os health checks perceberem falham, e o teste termina com cerca de 1,3% de erros, abaixo dos seus 3%. Ela só passa porque o teste é curto: a 1,5 vez o tráfego o cache exato ainda manda ao modelo um pouco mais que seu limite de tokens por minuto, então o bucket se esvazia aos poucos. Em uma execução de 25 minutos os 429 começam por volta dos 5 minutos, e ela termina com cerca de 4,2% de erros.

Um único cache semântico, sem a réplica, falha no teste de reinício (cerca de 21% de erros): ele precisa ver as perguntas de novo antes de conseguir compará-las, e ver 100.000 redações de novo a 18 por segundo leva horas.

A questão é esta: na frente de um modelo hospedado, o cache decide quanto do seu limite de tokens e da sua conta você gasta. Compare as perguntas pelo significado, porque é assim que as pessoas as repetem, e mantenha viva a cópia desse cache, porque sem ela todo o tráfego cai no modelo de uma vez.

## O que o simulador deixa de fora

O simulador modela taxas de acerto, a latência da busca, limites de tokens e custo de tokens, não a qualidade das respostas. Um cache semântico real pode devolver uma resposta errada para uma pergunta que só parece semelhante, e o limiar de similaridade que troca acertos por esses erros não é uma configuração aqui: a taxa de acerto é declarada pelo tráfego, e nenhum design consegue aumentá-la. O passo de embedding é fixo em 15 ms e não é cobrado. As respostas no cache nunca ficam desatualizadas quando um artigo de ajuda muda. A latência é contada até o último token; streaming não é simulado. A janela de entrega da Batch API não é simulada como tempo; em vez disso, uma chamada em lote para uma pergunta pela qual alguém está esperando falha. O card aceita qualquer limite de taxa que você digitar, e é por isso que o enunciado os fixa. Os preços são os preços didáticos do registro para um modelo hospedado da classe Sonnet. A persistência do Redis não é simulada, então um Redis sozinho sempre volta vazio. Os dois tipos de cache se reabastecem de forma diferente aqui. Um cache de chave exata é preenchido chave por chave: ele começa aquecido (toda redação perguntada pelo menos uma vez por TTL está nele), e cada resposta do modelo é colocada de volta nele, então depois de um reinício as redações populares voltam em segundos. O reabastecimento de um cache semântico é uma curva mais simples: ele acerta uma quase repetição na proporção de quantas redações distintas já viu desde que foi esvaziado, sem favorecer as populares, então reaprende mais devagar do que um real faria.

## Coisas para testar

- Troque os caches do design de referência para "Chaves exatas" e rode o teste viral. Compare os tokens por minuto com o limite de 400.000.
- Remova a réplica e rode o teste de reinício. Veja quando os 429 começam, e quanto tempo o cache levaria para ver 100.000 redações de novo.
- Mande toda pergunta direto ao modelo, sem cache, e rode "Um dia normal". Descubra por que falha a partir de 620 tokens × 12 perguntas por segundo.
