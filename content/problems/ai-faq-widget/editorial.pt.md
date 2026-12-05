# Solução comentada

## Para onde vai a carga

A maior parte das 200 requisições por segundo são visualizações de página carregando o script do widget: cerca de 187 por segundo, o mesmo arquivo de 40 KB por site para todo visitante. Elas não precisam de servidor nenhum. As perguntas são a parte cara: cerca de 10 por segundo de 998 sites, 2 do site com mais tráfego e meia requisição por segundo do script abusivo em um dia normal.

Uma pergunta usa cerca de 400 + 80 = 480 tokens. A conta permite 400.000 tokens por minuto, cerca de 6.700 por segundo, então no máximo cerca de 14 perguntas por segundo podem chegar ao modelo, para todos os sites juntos. É um único pool compartilhado. Nada na conta sabe de qual site veio uma chamada.

Os testes ocultos pressionam esse pool por dois lados. "Um script inunda o widget de um site com perguntas inventadas" multiplica o script abusivo por 60, para cerca de 30 perguntas por segundo de uma chave de site, perguntas aleatórias que nenhum cache consegue responder. "A hora de mais tráfego: todos os sites recebem 1,5 vez os visitantes" aumenta todos os sites reais de uma vez.

## O design de referência

As visualizações de página vão para uma CDN CloudFront na frente de um bucket Amazon S3 que guarda o script. As perguntas passam por um Rate Limiter Redis token bucket (um Limite de 4 por segundo e uma Rajada de 40 por chave de site) até App Servers Go (2 instâncias), que leem um Cache Redis com Modo "Semântico (quase repetições)" e, em uma falha de cache, chamam um card Model Inference Claude API com os valores padrão.

Ele custa cerca de US$ 24.970 por mês: cerca de US$ 24.247 pelos tokens do modelo, US$ 528 pela CDN, US$ 140 pelos App Servers, US$ 30 pelo limitador e US$ 24 pelo cache. Em um dia normal o cache semântico responde a maioria das quase repetições, então cerca de 6 perguntas por segundo chegam ao modelo, cerca de 170.000 tokens por minuto, 42% do limite. O p95 fica em cerca de 25 ms, porque cerca de 94% das requisições são carregamentos do script respondidos pela CDN; não há erros.

Cada mudança em relação a um padrão tem um motivo:
- **O Limite de 4 por segundo do limitador** é por chave de site. O site real com mais tráfego envia cerca de 2 perguntas por segundo no pico e 3 na hora de mais tráfego, então 4 nunca recusa os visitantes dele; os outros sites enviam algumas perguntas por minuto cada. Uma chave que inunda recebe 4 por segundo, cerca de um décimo do que o modelo aguenta.
- **A Rajada de 40** deixa passar as rajadas curtas de um site real (dez segundos no limite) sem deixar um script gastar mais do que isso.
- **O Modo "Semântico (quase repetições)" do cache**: em 1.000 sites há cerca de 200.000 formulações, e a mesma pergunta raramente é escrita do mesmo jeito duas vezes. No Modo "Chaves exatas" o mesmo design custa cerca de US$ 57.811, porque quase toda pergunta vai ao modelo: acima do orçamento, com cerca de 397.000 tokens por minuto em um dia normal, bem no limite.

No teste da inundação, o limitador recusa todas as 30 perguntas por segundo do script, menos 4, e recusar abuso não é um erro. O modelo recebe cerca de 10 perguntas por segundo, cerca de 290.000 tokens por minuto, 72% do limite, e o teste termina sem erros e com um p95 de cerca de 44 ms. Na hora de mais tráfego, cerca de 8 perguntas por segundo chegam ao modelo, cerca de 236.000 tokens por minuto, sem erros.

O desafio de custo não encontrou um design a 80% deste custo ou menos: os tokens do modelo são cerca de 97% da conta, e a parcela de perguntas que um cache pode responder é definida pelo tráfego.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design sem o limitador: CDN, App Servers, cache semântico e modelo. Ela custa cerca de US$ 24.940 e passa em "Um dia normal" sem erros, porque em um dia normal o script envia só meia pergunta por segundo.

Quando o script inunda o widget de um site, todas as 30 perguntas por segundo dele chegam aos App Servers, falham no cache e vão ao modelo. O modelo recebe cerca de 22 perguntas por segundo, cerca de 625.000 tokens por minuto, contra um limite de 400.000. O balde guarda a cota de um minuto, então os primeiros segundos passam; depois as chamadas começam a receber 429, e elas falham para todos os sites, não só para o inundado. O teste termina com cerca de 6,2% de todas as requisições falhando (quase todas perguntas, já que os carregamentos do script nunca tocam o modelo) e um p95 de cerca de 1.994 ms, acima do limite de 2% dele.

A hora de mais tráfego não a pega: 1,5 vez os visitantes reais ainda cabe abaixo do limite do modelo. A lição é sobre o tráfego de um site, não sobre o total.

A questão é esta: quando muitos clientes compartilham uma conta de provedor, o limite do provedor é um recurso compartilhado, e o seu design é o único lugar que sabe a qual cliente uma chamada pertence. Dê a cada chave de cliente a própria cota na frente da chamada cara, dimensionada acima do seu maior cliente honesto, para que um cliente só possa gastar a própria parte.

## Trade-offs

- **Um limite mais apertado** de 1 por segundo com uma Rajada de 10 ainda passa em todos os testes aqui, mas recusa cerca de três em cada dez perguntas dos visitantes reais do site com mais tráfego: cerca de 0,29% de todas as requisições em um dia normal, e 0,57% na hora de mais tráfego. São clientes reais. Dimensione o limite a partir do seu maior site honesto e depois dê folga.
- **A CDN.** Sem ela, os clientes leem o script direto do S3. O simulador ainda passa, mas cada carregamento do script leva então cerca de 50 ms no S3 em vez de cerca de 2 ms na CDN, e vem de um único lugar: o p95 vai de 25 ms para 155 ms. Em uma página real o widget apareceria mais tarde, e a requisição de cada visitante atravessaria a internet até o seu bucket.
- **Um limite de tokens em vez de um limite de requisições.** A Contagem do limitador pode ser "Tokens (prompt + resposta)", que cobra de cada pergunta os tokens dela. Aqui todos os sites fazem perguntas parecidas, então um limite de requisições é mais simples e chega perto o bastante.

## O que o simulador deixa de fora

O simulador não modela a qualidade das respostas nem o conteúdo do FAQ de um site, e não verifica se uma resposta em cache pertence ao site que perguntou: um cache semântico real precisa manter as respostas de cada site separadas (a chave de site faz parte da chave do cache). Cada chave de site recebe o próprio balde do tamanho dado; produtos reais costumam vender planos com cotas diferentes. O script abusivo é declarado pelo tráfego; na vida real você também olharia sinais como o endereço de origem ou a falta de uma visualização de página antes da pergunta. A CDN cobra cada carregamento do script como uma resposta pequena, não como os 40 KB do script. Os preços são os preços didáticos do registro para um modelo hospedado da classe Sonnet.

## Coisas para tentar

- Remova o limitador e execute o teste da inundação. Veja os erros aparecerem nas perguntas de todos os sites, não só do inundado.
- Mude o Modo do cache para "Chaves exatas" e execute "Um dia normal". Compare o custo do modelo com o orçamento.
- Mude o Limite do limitador para 1 por segundo e execute a hora de mais tráfego. Veja quais requisições são recusadas.
