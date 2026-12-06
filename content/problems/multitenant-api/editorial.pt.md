# Solução comentada

## Para onde vai a carga

No pico, a API recebe cerca de 1.920 chamadas por segundo de 300 tenants, cerca de 6 por segundo por tenant, mais 60 exportações e 20 chamadas do script de sincronização do tenant grande. O trabalho é pequeno: uma chamada segura um slot do App Server pelos seus poucos milissegundos e uma consulta ao banco de dados. As exportações são diferentes. Cada uma segura o seu slot pelos 400 ms de que o motor de relatórios precisa, então 60 exportações por segundo mantêm cerca de 24 slots ocupados: uma parcela grande para 3% das requisições.

Em um dia normal, três instâncias Node.js, 192 slots, ficam cerca de 35% ocupadas. O perigo não é o dia normal. É que todos os tenants tiram dos mesmos 192 slots, então quem pega mais deixa menos para o resto: um tenant enviando muito mais do que o seu plano, ou uma funcionalidade cujas requisições de repente seguram os slots dez vezes mais tempo.

## O design de referência

Um Load Balancer (AWS ALB) manda o tráfego para um Rate Limiter (token bucket no Redis) com limit_rps 50 e burst 100, os números do plano. Os buckets dele são mantidos por chave de API, então cada tenant tem a sua própria cota: um tenant que gasta toda a dele não toca na de ninguém. Atrás dele, três instâncias de App Server Node.js com o bulkhead ligado chamam o PostgreSQL e o motor de relatórios (um microsserviço com 2 instâncias e tempo de serviço de 400 ms). O design custa cerca de US$ 665 por mês: o banco de dados US$ 260, os App Servers US$ 210, o motor de relatórios US$ 140, o limitador US$ 30 e o Load Balancer US$ 25. O p95 é de cerca de 49 ms.

"O script de sincronização de um tenant sai do controle" multiplica as chamadas do script de sincronização por 400: cerca de 8.000 chamadas por segundo de uma chave de API. O limitador deixa passar 50 por segundo, o plano, e responde o resto com um 429, que o contrato permite. Nada atrás dele percebe: os App Servers continuam cerca de 35% ocupados, e o p95 continua em cerca de 49 ms sem erros.

"O motor de relatórios fica lento" acrescenta 3 segundos a toda exportação a partir dos 20 segundos, por 30 segundos, em uma execução de 90 segundos. Como as exportações podem falhar enquanto o motor está com problemas, ele permite 1,5% de erros. Cada exportação agora segura um slot por cerca de 3,4 s, e 60 por segundo precisariam de cerca de 204 slots, mais do que os 192 que existem. O bulkhead impede isso. Ele divide os slots do App Server igualmente entre as duas dependências: 96 para o banco de dados e 96 para o motor de relatórios. Quando os 96 do motor estão todos esperando, a próxima exportação falha na hora em vez de esperar por um slot. As chamadas ao banco de dados mantêm os seus próprios 96 slots. Cerca de 0,53% das requisições falham, todas exportações, e o p95 fica em cerca de 48 ms.

O limite e o bulkhead protegem coisas diferentes, e você precisa dos dois. Só com o limitador, o motor lento faz falhar 9,1% das requisições. Só com o bulkhead, o script descontrolado faz falhar 14,1% delas, porque as chamadas dele vão para o mesmo banco de dados que as de todo mundo, então dividem o mesmo pool.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo Load Balancer, os mesmos App Servers, banco de dados e motor de relatórios, sem limitador e sem bulkhead. Custa cerca de US$ 635 por mês e passa em "Um dia normal" com um p95 de cerca de 48 ms.

Quando o script de sincronização sai do controle, as 8.000 chamadas por segundo dele caem nos mesmos 192 slots que as de todo mundo. Os App Servers ficam 100% ocupados, as filas deles enchem e eles descartam requisições: 14,1% de todas as requisições falham, a maioria dos 299 tenants que não fizeram nada de errado, e o p95 chega a cerca de 221 ms.

Quando o motor de relatórios fica lento, as exportações seguram os slots por mais de 3 segundos cada e enchem todos os 192. Chamadas que nunca tocam no motor esperam atrás delas e são descartadas: 9,1% das requisições falham e o p95 chega a cerca de 1.396 ms. A API de todos os tenants cai por causa de uma funcionalidade que só 3% das requisições usam.

A lição: compartilhar é o que torna o multi-tenant barato, então a capacidade compartilhada precisa de regras. Um limite por tenant decide quanto dela cada tenant pode pegar, e um bulkhead decide quanto dela cada dependência pode segurar.

## O que o simulador deixa de fora

Planos reais são diferentes: um tenant grande muitas vezes paga por um limite maior do que um pequeno. Aqui um único limite vale para toda chave. Limitadores reais também dizem ao cliente quando tentar de novo (um cabeçalho Retry-After), e clientes bem-comportados desaceleram; aqui o script descontrolado nunca desacelera.

## Coisas para experimentar

- Baixe o limite para 5 chamadas por segundo e execute "Um dia normal". O tenant médio envia cerca de 6, então chamadas legítimas agora recebem 429, e essas contam como erros.
- Desligue o bulkhead e, em vez disso, defina o timeout da chamada do App Server como 1.500 ms. Uma exportação lenta agora desiste depois de 1,5 s, então toda exportação falha enquanto o motor está lento (cerca de 1,0% das requisições), e em um dia normal as exportações mais lentas também estouram o timeout. O bulkhead mantém o motor servindo o que consegue.
- Remova o Rate Limiter e acrescente instâncias de App Server até "O script de sincronização de um tenant sai do controle" passar. Compare o custo com o limitador de US$ 30.
