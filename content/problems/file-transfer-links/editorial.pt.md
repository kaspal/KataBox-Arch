# Solução comentada

## Para onde vai a carga

A maioria das requisições nunca chega aos seus servidores. No pico, 300 downloads de partes e 100 uploads de partes por segundo vão direto do navegador para o S3 com um link assinado. O app só vê dois tipos de requisição: 50 criações de link e 50 uploads concluídos por segundo.

Uma criação de link é rápida: uma escrita no banco de dados. Um upload concluído não é. Antes de o link dele entrar no ar, o arquivo é analisado, e uma análise leva cerca de 1,5 segundo na mediana e até cerca de 4 segundos. Quem espera a análise segura um slot durante todo esse tempo. Na mediana, 50 análises por segundo × 1,5 s mantêm cerca de 75 slots ocupados. O teste oculto soma 4 segundos a toda análise por 40 segundos: aí 50 × 5,5 s dão cerca de 275 slots ocupados, e qualquer requisição que espera mais de 5 segundos é abandonada pelo navegador.

## O design de referência

O Client chega direto ao S3 para as partes dos arquivos, e à Link API (Go, 2 instâncias, atrás de um AWS ALB) para os links e os uploads concluídos. A Link API grava no PostgreSQL. Para um upload concluído, ela registra o upload, publica um job de análise em uma fila SQS e responde. Workers de análise Celery (3 instâncias, concorrência 64) pegam os jobs, chamam o analisador e marcam o link como no ar no PostgreSQL.

Ele custa cerca de US$ 2.489 por mês: S3 US$ 1.697 (a maior parte são os 100 uploads de partes por segundo, cada um cobrado como uma escrita a US$ 5,00 por milhão), PostgreSQL US$ 260, os workers de análise US$ 210, SQS US$ 157, a Link API US$ 140 e o ALB US$ 25. "Um dia normal" passa sem erros e com um p95 de cerca de 1.635 ms: o p95 é o tempo de um upload concluído até o link dele estar no ar, que é quase todo a análise. A Link API fica cerca de 1% ocupada; os workers de análise, cerca de 45%.

"O provedor de análise fica lento" roda 120 segundos, com 4 segundos somados a toda análise de 20 s a 60 s, e permite um p95 de 60 s. Ele passa sem erros, sem análises perdidas e com um p95 de cerca de 2.791 ms. A Link API não percebe: ela responde um upload concluído assim que o job está na fila. Os workers de análise sobem para cerca de 70% ocupados em média, e os links entram no ar alguns segundos mais tarde que o normal.

Estas props diferem dos padrões:
- **Workers de análise: 3 instâncias, concorrência 64** (padrões 2 e 8). Um slot de worker é segurado durante a análise inteira, e o teste lento precisa de cerca de 275 ao mesmo tempo; 3 × 64 = 192 slots absorvem a maior parte, e a fila guarda o resto por alguns segundos. Com 2 instâncias (128 slots) o teste ainda passa, mas os workers ficam cerca de 93% ocupados e o p95 cresce para cerca de 11,4 s. Um slot de análise passa a maior parte do tempo esperando o provedor, então uma concorrência alta é barata.

Para o desafio de custo, um design de prova custa cerca de US$ 1.962, 79% da referência. Os dois designs pagam um preço de escrita por cada parte enviada, que é a maior parte de qualquer uma das duas contas.

## Por que a primeira tentativa quebra

O primeiro design óbvio tem o mesmo caminho direto para o S3, ALB, Link API e PostgreSQL, mas a Link API chama o analisador ela mesma, dentro da requisição de upload concluído, e responde quando o link está no ar. Ele custa cerca de US$ 2.122 por mês. Passa em "Um dia normal" com um p95 de cerca de 1.511 ms e cerca de 0,017% de erros (as análises mais lentas já encostam no limite de 5 segundos do navegador). A Link API fica cerca de 63% ocupada: os seus 128 slots passam a maior parte do tempo esperando análises.

O analisador lento o quebra. Cada upload concluído agora segura um slot da Link API por 5 segundos ou mais. 50 por segundo precisam de mais slots do que a Link API tem, então as requisições ficam na fila atrás deles e o navegador desiste depois de 5 segundos. Cerca de 3,285% de todas as requisições falham, contra um limite de 0,1%. A Link API fica em média cerca de 78% ocupada na execução de 120 segundos, embora a lentidão seja só um terço dela. Nada quebrou do seu lado: um serviço externo ficou mais lento, e o seu app segurou as threads enquanto esperava.

A lição: o trabalho do app é assinar e registrar. Os bytes vão direto para o armazenamento de objetos, e qualquer coisa lenta que não precisa acontecer enquanto o usuário espera, como uma análise de malware, passa por uma fila até workers dimensionados para ela.

## O que o simulador deixa de fora

A transferência de bytes em si quase não é modelada: o upload de uma parte custa uma escrita no armazenamento de objetos, e o download de uma parte, uma leitura mais o preço de transferência de uma resposta pequena, seja qual for o tamanho real da parte, e a largura de banda da rede não é simulada. É por isso que, nos dois designs, os bytes nunca tocam os seus servidores: a rota manda as partes dos arquivos direto para o armazenamento de objetos, então o problema não consegue mostrar quanto custaria passar gigabytes por um App Server (na vida real, placas de rede e conexões mantidas por muito tempo). Assinar um link é uma escrita no banco de dados aqui; a assinatura real é um cálculo local com uma chave secreta. O tempo da análise que depende do tamanho é uma única curva de latência, e o veredito do provedor (limpo ou infectado) não é simulado.

## Coisas para tentar

- Remova a fila da referência para que a Link API faça a análise inline, e execute o teste oculto. Quais tipos de requisição falham?
- Coloque os workers de análise da referência em 2 instâncias e execute o teste oculto. Observe a fila e o p95.
- Adicione uma CDN na frente do S3 para os downloads. Os downloads mudam algo que dê para medir aqui?
