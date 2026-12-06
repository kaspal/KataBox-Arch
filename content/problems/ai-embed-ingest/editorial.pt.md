# Solução comentada

## Para onde vai a carga

5 documentos por segundo de cerca de 625 tokens cada são cerca de 3.100 tokens por segundo, ou cerca de 190.000 tokens por minuto: um terço dos 600.000 que a sua conta permite. O limite de requisições está longe: 300 requisições por minuto contra 3.000. Então os tokens são o limite que importa. Em documentos, 600.000 tokens por minuto são 600.000 / 625 = 960 documentos por minuto, cerca de 16 por segundo.

O provedor não conta por segundo. Ele dá a cota de um minuto de cada vez e a reabastece continuamente, então uma rajada curta pode gastar tokens mais rápido que o limite até a cota acabar. Aí toda chamada acima da taxa de reabastecimento recebe um 429.

Cada embedding leva cerca de 1 s no provedor para um documento típico: 890 ms antes de a resposta começar e cerca de 0,1 s para ler 500 tokens a 5.000 tokens por segundo. Quem faz a chamada segura uma vaga durante todo esse tempo.

## O design de referência

Um Cliente web envia os uploads para 2 App Servers Go. Cada um publica o documento em uma Queue Amazon SQS com Máximo de novas tentativas em 10, e responde. Um Worker Celery com 3 instâncias e concorrência de 12 consome a fila: chama o cartão OpenAI API (Tipo de modelo Embeddings, 3.000 requisições e 600.000 tokens por minuto) e escreve o vetor em um Banco de dados vetorial pgvector. Custa cerca de US$ 16.958 por mês: US$ 16.332 são tokens de embedding, US$ 260 o Banco de dados vetorial, US$ 210 os Workers, US$ 140 os App Servers e US$ 16 a fila. Um dia normal tem p95 até concluir de cerca de 1.342 ms, e os Workers ficam cerca de 16% ocupados.

Por que 36 vagas de Worker? Um documento segura uma vaga por cerca de 1,13 s (os 100 ms do próprio Worker, a chamada de embedding e a escrita do vetor), então 36 vagas dão conta de cerca de 32 documentos por segundo: o dobro do limite constante de 16. Isso basta para gastar a cota do minuto durante uma rajada em vez de deixá-la sem uso. Mais vagas do que isso não compram nada: o limite do provedor é o teto.

"Um cliente importa o arquivo dele (×10 por 45 s)" envia 50 documentos por segundo do segundo 20 ao segundo 65, em uma execução de 120 s. A fila recebe todos de uma vez, e os Workers geram embeddings de cerca de 32 por segundo, gastando a cota mais rápido do que ela se reabastece. O resto espera na fila, cerca de 800 documentos no fim da importação, e termina uns 30 s depois. Quando a cota acaba, as chamadas começam a receber 429. Cada mensagem assim volta para a fila e é tentada de novo depois de 1 s, 2 s, 4 s e assim por diante, então um 429 custa tempo, não um documento. Nenhum upload falha, nada se perde, e o p95 até concluir fica em cerca de 35,2 s. Este teste permite um p95 de 60 s: uma importação grande pode levar um pouco mais para ficar pesquisável, mas todo documento precisa chegar lá.

"A API de embeddings fica lenta" soma 5 s a cada embedding a partir do segundo 20, por 30 segundos. Cada documento agora segura uma vaga de Worker por cerca de 6,1 s, então as 36 vagas dão conta de cerca de 5,9 documentos por segundo enquanto chegam 5: cerca de 31 delas ficam ocupadas, e a fila continua curta. Os uploads nem percebem: os App Servers só publicam. O p95 até concluir fica em cerca de 6,4 s, sem erros.

Não há desafio de custo para este problema: os tokens são 96% da conta, e todo documento precisa passar pelo embedding uma vez, pelo mesmo preço. A prova mais barata que a busca encontrou custa US$ 16.888, 100% da referência.

## Por que a primeira tentativa falha

Uma primeira tentativa comum não tem fila: os 2 App Servers Go chamam a API de embeddings e o Banco de dados vetorial eles mesmos enquanto o upload espera. Custa cerca de US$ 16.732 e passa em "Um dia normal" com p95 de cerca de 1.191 ms.

A importação a quebra. 50 documentos por segundo são cerca de 31.000 tokens por segundo, contra um reabastecimento de 10.000 por segundo, então a cota do minuto de 600.000 tokens acaba depois de cerca de 600.000 / 21.000 ≈ 28 s. Do segundo 49 até o fim da importação, só cerca de 16 de cada 50 documentos por segundo passam, e o resto é recusado com um 429. Nada os guarda para depois, então cada recusa é um upload que falhou: cerca de 15,9% dos documentos da execução falham.

A lentidão também a quebra. Um embedding típico agora leva cerca de 6 s, mais que o timeout de 5 s do Cliente web, então todo upload nesses 30 segundos estoura o tempo: cerca de 24,4% dos documentos da execução falham. Não faltam vagas aos App Servers (eles ficam cerca de 4% ocupados em um dia normal); o upload simplesmente está esperando o modelo de outra pessoa.

A lição é esta: um provedor lento e com limite de taxa fica atrás de uma fila. Um 429 quer dizer "agora não", então dê ao documento um lugar durável para esperar e tente de novo com backoff. Dimensione os Workers pelos limites do provedor, não pelo tráfego: vagas suficientes para gastar a cota, e não mais.

## O que o simulador deixa de fora

Só latência, vazão, limites, custo e falhas são medidos. Se os embeddings são bons, e se a busca encontra os documentos certos, não é simulado de forma alguma. Dividir documentos longos em pedaços, interpretar arquivos e construir o índice vetorial também não são simulados. O preço do token é o preço de modelo de chat do registro para a variante OpenAI API (US$ 2 por milhão de tokens de entrada), não um preço de embeddings; confira o preço de embeddings do seu provedor. A janela de entrega da API em lote não é simulada como tempo; em vez disso, uma chamada em lote para um trabalho que alguém está esperando (como aqui) falha. Os limites do provedor são um balde por minuto para requisições e um para tokens; provedores reais podem contar de outro jeito e enviar um cabeçalho Retry-After, que não é simulado. O backoff da fila dobra de 1 s até 32 s e não é configurável. Um documento em uma Fila de mensagens mortas conta contra você, mas reenviá-lo não é simulado. Neste simulador um modelo hospedado não tem limite de vagas, então uma lentidão custa as vagas dos seus Workers, não a capacidade do provedor.

## Coisas para testar

- Defina o Máximo de novas tentativas da fila em 3 e execute a importação. Documentos recusados quatro vezes seguidas se perdem: cerca de 116 deles. Conecte uma Fila de mensagens mortas à fila e execute de novo: os mesmos documentos esperam lá, e o teste continua falhando, porque nenhum deles chegou à busca.
- Reduza os Workers para concorrência de 6 (18 vagas) e execute a importação. Os Workers não conseguem gastar a cota durante a rajada, e a fila acumulada leva mais de um minuto para esvaziar.
- Aumente os Workers para 8 instâncias com concorrência de 16 e execute a importação. O p95 quase não se mexe (cerca de 33 s): o limite do provedor é o teto, e as vagas extras só colecionam 429.
