# Solução comentada

## Para onde vai a carga

Chegam 20.000 requisições por segundo, e o provedor aceita no máximo 200 chamadas por segundo. Sem um cache, 99% das requisições seriam recusadas. Então o cache faz o trabalho real, e a pergunta é com que frequência ele precisa perguntar ao provedor.

Há 40.000 cidades. Com um TTL de 600 s, cada cidade expira cerca de uma vez a cada 10 minutos, então um cache quente pede ao provedor cerca de 40.000 / 600 ≈ 67 previsões por segundo, muito abaixo do limite de 200. Um cache frio é outra história: reabastecer todas as 40.000 cidades a 200 chamadas por segundo leva 200 s, e enquanto isso a maioria das requisições falha no cache.

Os testes ocultos tiram cada metade disso. Quando o provedor fica fora do ar por 40 segundos, cerca de 67 cidades por segundo continuam expirando, e ninguém consegue atualizá-las. Quando o nó de cache reinicia, a própria cópia some.

## O design de referência

Um AWS ALB envia o tráfego a 8 App Servers Go com um Timeout da chamada de 200 ms. Eles leem de um Cache Redis de 2 GB com um TTL de 600 s, "Servir dados antigos em caso de erro por" em 3.600 s, a proteção contra stampede ligada e um Tempo de failover de 5 s. Ele está ligado com Replicate a um segundo Cache Redis com as mesmas configurações. Em uma falha de cache, o App Server chama o provedor e a resposta enche o cache. Isso custa cerca de US$ 634 por mês: US$ 560 pelos App Servers, US$ 25 pelo ALB e US$ 24 por cada Redis. Um dia normal tem um p95 de cerca de 19,0 ms, nenhum erro e 0,58% de leituras desatualizadas.

"O provedor de clima cai por 40 s" para o provedor a partir dos 20 segundos, por 40 segundos, em uma execução de 90 segundos. Quando uma cidade expirou e a chamada ao provedor falha, o cache serve a cópia expirada em vez de um erro, e as requisições esperando a falha de cache da mesma cidade também recebem essa cópia. O p95 fica em cerca de 22,3 ms, sem erros e com 2,98% de leituras desatualizadas. O preço de servir dados antigos em caso de erro é que a requisição primeiro espera a chamada falhar. Conforme mais cidades expiram durante a queda, mais requisições esperam ao mesmo tempo. É por isso que os App Servers têm folga e um timeout de chamada curto: com 6 instâncias e um timeout de 300 ms, os últimos 10 segundos da queda chegaram a até 24% de erros, porque todos os slots de App Server estavam cheios.

"Um nó de cache reinicia" derruba o primeiro Cache Redis aos 20 segundos, por 5 segundos. Este teste permite 3% de erros e 97% de disponibilidade. O design falha em cerca de 1,65% das requisições, todas nos cerca de 2 segundos antes de as verificações de saúde perceberem o nó morto; então a réplica assume. Quando o nó volta, ele ressincroniza a cópia da réplica em vez de começar vazio, então o provedor nunca vê uma enxurrada. O p95 fica em cerca de 19,0 ms.

Para o desafio de custo, um design de prova sai por 72% do custo da referência, abaixo da meta de 75%. Ele mantém a mesma forma e as mesmas configurações de cache, com menos App Servers e caches bem menores: 40.000 previsões ocupam muito pouca memória.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é a mesma borda com 6 App Servers Go e sem timeout de chamada, e um único Cache Redis de 2 GB com um TTL de 600 s: sem servir dados antigos em caso de erro, sem proteção contra stampede e sem réplica. Ela custa cerca de US$ 469 e passa em "Um dia normal" com um p95 de cerca de 18,6 ms.

Durante a queda, toda cidade que expira não tem resposta para dar: a chamada ao provedor falha e a requisição falha junto. Cerca de 26,7% das requisições falham, e o p95 sobe para cerca de 519 ms enquanto as requisições esperam chamadas que nunca dão certo.

O reinício é pior: cerca de 59,3% de erros. O cache volta vazio, e 20.000 requisições por segundo falham no cache de uma vez. O provedor recusa tudo acima de 200 chamadas por segundo, e reabastecer 40.000 cidades nesse ritmo leva minutos.

A questão é esta: na frente de um provedor lento e limitado, o cache é a sua disponibilidade, não só a sua velocidade. Uma cópia expirada é melhor que um erro, então guarde-a para quando o provedor falhar. E nunca deixe o cache voltar vazio: uma réplica que pode assumir e ressincronizá-lo mantém a carga inteira longe do provedor.

## O que o simulador deixa de fora

A persistência do Redis (snapshots RDB ou o log AOF) não é simulada, então um Redis sozinho sempre volta vazio. Um stale-while-revalidate real responde com a cópia antiga na hora e a atualiza em segundo plano; aqui a requisição primeiro espera a chamada com falha. Uma previsão real muda no cronograma do provedor, não quando o seu TTL acaba. O preço por chamada do provedor não é cobrado, e cabeçalhos Retry-After não são simulados.

## Coisas para tentar

- Desligue a proteção contra stampede e execute a queda de novo. Veja quantas chamadas a mais chegam ao provedor e como os erros mudam.
- Coloque os App Servers em 6 instâncias e o Timeout da chamada em 300 ms, e execute a queda. Olhe os últimos 10 segundos dela.
- Remova a réplica e execute o reinício. Compare os erros dele com o limite de 200 chamadas por segundo do provedor.
