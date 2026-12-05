# Solução comentada

## Para onde vai a carga

Os App Servers fazem pouco: repassam cada mensagem e esperam a resposta. Os limites reais são os do provedor, e eles são contados em tokens por minuto, por chave. A sua conta já está no nível mais alto, 1.000.000 de tokens por minuto por chave, então a única forma de conseguir mais é ter mais chaves.

Uma mensagem envia cerca de 800 tokens e recebe cerca de 300 de volta: 1.100 tokens. No pico de 5 mensagens por segundo, isso dá 5 × 60 × 1.100 = 330.000 tokens por minuto, 33% do 1.000.000 de uma chave. Uma chave basta de sobra para um dia normal. O limite de requisições não é o problema: 300 requisições por minuto contra 4.000.

O lançamento multiplica isso por 4: 1.320.000 tokens por minuto, mais do que uma chave permite. Uma chave guarda a cota de um minuto e a recompõe conforme o minuto passa, então uma única chave se esgota depois de cerca de 1.000.000 / (1.320.000 − 1.000.000) de minuto, um pouco mais de 3 minutos pela conta. Depois disso ela deixa passar apenas 1.000.000 de cada 1.320.000 tokens, e o resto é recusado com um 429.

O teste de sobrecarga é diferente: a partir dos 20 segundos, por 20 segundos, um card Model Inference falha em todas as chamadas. Com um só provedor, todas as mensagens desses 20 segundos falham.

O corte de limite é diferente de novo: a partir dos 20 segundos, por 40 segundos, o provedor corta o limite de um card para 50.000 tokens por minuto, e a cota guardada junto. O card continua no ar e continua respondendo, então os health checks não veem nada de errado; ele apenas recusa a maioria das chamadas com um 429.

## O design de referência

Um cliente Web com Timeout de 30.000 ms, 3 Novas tentativas, Backoff entre tentativas de 200 ms e o Jitter do backoff em Completo (espera aleatória) envia mensagens para um AWS ALB, que as distribui entre 2 App Servers Go. Eles chamam dois cards Model Inference alternadamente: um Claude API e um Amazon Bedrock, cada um no nível de lançamento de 1.000.000 de tokens por minuto. Isso custa cerca de US$ 62.553 por mês, e os tokens são quase tudo: cerca de US$ 31.204 no Claude API e US$ 31.185 no Bedrock, US$ 140 pelos App Servers e US$ 25 pelo ALB. Duas chaves não custam mais do que uma: a cobrança é por token, e os tokens são os mesmos. Um dia normal tem um tempo até o primeiro token (TTFT) p95 de cerca de 1,45 s, um p95 da resposta inteira de cerca de 7,5 s e nenhum erro.

"Dia de lançamento" multiplica o tráfego por 4 a partir dos 30 segundos, por 4 minutos, em uma execução de 5 minutos. Um lançamento real dura horas; 4 minutos bastam para gastar a cota guardada de uma chave, então o que sobra é o ritmo constante. As duas chaves aceitam juntas 2.000.000 de tokens por minuto, e o lançamento usa 66% disso. Não há erros, o TTFT p95 fica em cerca de 1,43 s e a resposta inteira em cerca de 7,1 s.

"O provedor do modelo fica sobrecarregado por 20 s" derruba um card Model Inference a partir dos 20 segundos, por 20 segundos, em uma execução de 90 segundos. Uma chamada a ele falha na hora. Por 2 a 4 segundos, até dois health checks seguidos o acharem fora do ar, os App Servers continuam mandando metade das mensagens para lá; depois disso toda mensagem vai para o outro provedor, que tem bastante folga no tráfego normal (330.000 dos seus 1.000.000 de tokens por minuto). As mensagens que falharam nesses segundos são tentadas de novo pelo cliente depois de uma espera aleatória de até 200 ms, e os App Servers alternam entre os dois cards, então com 3 novas tentativas uma delas quase sempre chega ao provedor que ainda funciona. Cerca de 0,2% das mensagens falham, o TTFT p95 fica em cerca de 1,5 s e a resposta inteira em cerca de 8,8 s.

"O provedor do modelo corta o seu limite por 40 s" corta o card Claude API para 50.000 tokens por minuto a partir dos 20 segundos, por 40 segundos, em uma execução de 90 segundos. Os App Servers ainda mandam a ele metade das mensagens, cerca de 165.000 tokens por minuto, porque o card não caiu. Os 50.000 tokens guardados duram cerca de 20 segundos; depois disso ele recusa cerca de duas chamadas em cada três. O cliente tenta de novo cada mensagem recusada, e a tentativa seguinte normalmente vai para o Bedrock, que não sofreu corte. Cerca de 0,7% das mensagens falham, o TTFT p95 fica em cerca de 1,5 s e a resposta inteira em cerca de 7,4 s.

Não há desafio de custo para este problema. Os tokens são mais de 99% da conta e o tráfego os define, então o design mais barato encontrado que passa em todos os testes custa o mesmo que o de referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é um cliente Web com o Timeout em 30.000 ms e sem novas tentativas, o mesmo ALB e 2 App Servers, e um Claude API. Ela custa os mesmos US$ 62.553 e passa em "Um dia normal" com os mesmos números.

No dia de lançamento ela quebra com cerca de 12,0% de erros. Uns 2 minutos depois do início do lançamento, o minuto guardado da chave se esgota, e a partir daí cerca de 3 chamadas em 10 são recusadas com um 429, segundo após segundo, até o lançamento terminar. Isso é mais cedo do que a conta acima: as contagens de tokens do enunciado são valores típicos, e as mensagens longas puxam a média para cima. Os App Servers não são o problema: eles ficam só cerca de 16% ocupados em um dia normal. O limite do provedor é.

A sobrecarga dá cerca de 27,9% de erros: toda mensagem desses 20 segundos falha na hora, porque não há outro lugar para onde mandá-la. O corte de limite dá cerca de 28,3% de erros: uns 8 segundos depois do corte, a reserva da chave está vazia, e a partir daí a maioria das mensagens é recusada até o corte terminar.

Corrigir só metade não basta:

- Um Claude API com as mesmas novas tentativas falha nos três testes ocultos: o lançamento com cerca de 7,4% de erros, a sobrecarga com cerca de 26,5% e o corte de limite com cerca de 26,7%. Cada nova tentativa volta para a mesma chave, e novas tentativas com backoff de 200 ms esperam no máximo cerca de 1,4 s no total; elas não conseguem esperar passar uma chave que fica sem cota por minutos, um provedor que fica fora do ar por 20 segundos ou um corte que dura 40.
- Duas chaves Claude API com as mesmas novas tentativas passam no lançamento e falham nos outros dois: a sobrecarga com cerca de 26,5% de erros e o corte de limite com cerca de 11,3%. Um dia ruim de um provedor atinge todas as chaves que você tem com ele, então uma segunda chave no mesmo provedor acrescenta capacidade, mas não uma alternativa.
- Os dois provedores da referência sem novas tentativas passam no lançamento e falham nos outros dois. A sobrecarga dá cerca de 2,7% de erros: as mensagens enviadas ao card que falhou antes de os health checks perceberem. O corte de limite dá cerca de 7,3%: os health checks nunca percebem um corte, então toda mensagem que os App Servers mandam ao Claude API depois que a reserva dele se esgota pode ser recusada, e nada a tenta de novo.

A lição é esta: os limites de um modelo hospedado fazem parte do seu planejamento de capacidade. Calcule os tokens por minuto no seu pico e no seu lançamento, e tenha chaves suficientes para cobri-los em ritmo constante, não por sorte. E um único provedor é um ponto único de falha: um segundo, mais novas tentativas no cliente com backoff e espera aleatória, transforma o dia ruim dele, esteja fora do ar ou apenas recusando, em respostas um pouco mais lentas.

## O que o simulador deixa de fora

A qualidade das respostas não é simulada: os cards Claude API e Bedrock dão as mesmas respostas, com a mesma velocidade e o mesmo preço, no que diz respeito ao simulador. Um segundo provedor real pode exigir outro prompt e dar respostas diferentes. O nível é dado aqui; um provedor real o decide, muitas vezes com base no seu histórico de gastos, e subir de nível pode levar tempo. Uma sobrecarga real normalmente devolve erros 429 ou 529 para algumas chamadas em vez de falhar em todas; aqui o card simplesmente cai. A sobrecarga e o corte de limite atingem todos os cards do primeiro provedor colocado, como o dia ruim de um provedor real atinge todas as chaves que você tem com ele. Cabeçalhos Retry-After, cache de prompt, históricos de conversa que crescem e a fila do próprio provedor não são simulados. O streaming é modelado apenas como tempo: o tempo até o primeiro token e o tempo até o último. Os preços dos tokens são os valores didáticos do registro.

## Coisas para experimentar

- Remova o card Bedrock e execute "Dia de lançamento". Encontre o segundo em que os erros começam e compare com a conta acima.
- Defina Novas tentativas como 0 no cliente Web e execute o corte de limite. Encontre o segundo em que os erros começam.
- Defina Novas tentativas como 0 no cliente Web e execute a sobrecarga. Observe os primeiros segundos.
