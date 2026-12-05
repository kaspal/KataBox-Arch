# Solução comentada

## Para onde vai a carga

A 500 rps, 400 requisições por segundo são votos e 100 são leituras dos totais de uma enquete. 10% dos votos, 40 por segundo, vêm de só 300 contas de fã-clubes, então o voto da mesma conta muitas vezes chega duas vezes em poucos milissegundos. Quando o apresentador diz "votem agora", o tráfego salta para 15 vezes o pico, 7.500 rps, por 20 segundos: 6.000 votos por segundo, 600 deles dessas 300 contas, cerca de duas cópias por conta a cada segundo.

Então há duas preocupações separadas. Cópias do voto de uma conta disputam entre si o "ler, depois gravar", e uma verificação seguida de escrita que deixa as duas passarem registra um voto duplo. E por 20 segundos os votos chegam muito mais rápido do que um design constante os registra.

## O design de referência

Um AWS ALB envia os espectadores para a Voting API, 2 instâncias Go. A API publica cada voto em uma fila RabbitMQ e responde na hora. 10 Celery Workers com um Tempo de serviço de 5 ms pegam os votos da fila e os registram em uma tabela DynamoDB: uma leitura ("este espectador já votou nesta enquete?"), depois a escrita. A tabela tem "Escritas condicionais (verificar e gravar em um passo)" ligado e 16 partições. A Voting API lê os totais da mesma tabela. Isso custa cerca de US$ 1.756 por mês: US$ 821 pelo DynamoDB, US$ 700 pelos Workers, US$ 140 pela API, US$ 70 pela fila e US$ 25 pelo ALB. Em "Uma noite com o programa no ar" os votos são registrados com um p95 de cerca de 49 ms, sem erros, e os Workers ficam cerca de 12% ocupados.

A escrita condicional é o voto, gravado como "guarde este voto só se não existir voto para este espectador e esta enquete" (uma condition expression do DynamoDB). Quando duas cópias do voto de uma conta disputam, as duas podem ler "ainda não votou", mas só a primeira escrita dá certo; a segunda é recusada e o voto simplesmente não é contado de novo.

"O apresentador diz “votem agora”" roda por 90 segundos, multiplica o tráfego por 15 a partir dos 20 segundos por 20 segundos, permite um p95 de 30 segundos e nenhum conflito. A Voting API só publica, então fica cerca de 11% ocupada e nada é recusado. Os votos esperam na fila, e os 80 slots de Worker os registram o mais rápido que conseguem: a fila acumulada some cerca de 18 segundos depois do fim do pico. O p95 é de cerca de 15 s, com cerca de 0,07% de erros, nenhum voto perdido e 0 conflitos.

As configurações dos Workers e as partições andam juntas. Registrar um voto é pouco trabalho, então 5 ms em vez dos 100 ms padrão. 10 instâncias dão 80 slots, que esvaziam a rajada bem dentro do limite de 30 s. O DynamoDB tem 4 partições por padrão, e uma escrita usa três vezes a capacidade de uma leitura: com 4 partições a tabela não acompanha 80 Workers, cerca de 6% das requisições falham e cerca de 2.173 votos se perdem. Com 16 ela fica cerca de 20% ocupada ao longo do teste. Neste modelo de preços didático, o DynamoDB sob demanda cobra por requisição, não por partição, então as partições extras não custam nada.

Este problema não tem desafio de custo. O design mais barato que a busca encontrou que passa nos dois testes custa cerca de US$ 1.476, 84% da referência: a maior parte da conta é por voto, não importa o que você escolha.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem a mesma borda e 2 App Servers Go, que leem e gravam direto em um único PostgreSQL: sem fila e sem escrita condicional. Custa cerca de US$ 425 por mês e fica Aceito em "Uma noite com o programa no ar", com um p95 de cerca de 39 ms. Mas ela já deixa passar votos duplos: 4 conflitos acontecem nessa execução; esse teste só não os avalia.

"Votem agora" a quebra duas vezes. Os App Servers seguram um slot enquanto esperam as duas chamadas ao banco de dados, e 15 vezes o tráfego é mais do que seus 128 slots conseguem segurar: eles recusam cerca de 19.451 requisições, e cerca de 10,5% de todas as requisições falham. Enquanto isso as cópias das contas de fã-clubes disputam o ler-depois-gravar: cerca de 291 votos duplos. Uma camada de App Servers maior resolveria os erros, mas nem um único voto duplo.

A questão é esta: "um para cada" é uma propriedade da escrita, não do servidor. Só uma escrita condicional com espectador e enquete como chave faz a segunda cópia falhar. Desligue as escritas condicionais na referência e a fila ainda absorve a rajada, mas cerca de 285 votos duplos voltam.

## O que o simulador deixa de fora

Um armazenamento de votos real costuma guardar os registros por espectador separados dos totais acumulados, e um worker soma os votos contados aos totais em lotes. Uma única linha de contador que todo voto atualiza também faria os votos esperarem os locks de linha uns dos outros; o simulador não cobra nada por essa espera, e não modela os totais separadamente.

A fila aqui nunca entrega um voto a dois Workers. Na vida real um Worker que cai no meio de um voto recebe sua mensagem de novo, e a escrita condicional é o que impede essa nova tentativa de contar duas vezes.

## Coisas para testar

- Desligue "Escritas condicionais (verificar e gravar em um passo)" na referência e rode "votem agora". Conte os conflitos.
- Volte a tabela DynamoDB para 4 partições e rode "votem agora" de novo. Observe de onde vêm os erros.
- Remova a fila para que a Voting API registre os votos sozinha, e rode "votem agora". Quantas instâncias de App Server são necessárias para acabar com os erros?
