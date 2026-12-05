# Pipeline de tiles de mapa

## O produto

Um app de navegação desenha o trânsito ao vivo no mapa: as vias coloridas conforme a velocidade dos carros nelas. As cores chegam como tiles de mapa, pequenas imagens quadradas, uma para cada pedaço do mapa em cada nível de zoom. A cada 10 minutos, um trabalho de Batch Compute renderiza de novo a camada de trânsito com as leituras de velocidade mais recentes e grava os tiles novos em um bucket de Object Storage (Amazon S3). Os apps de mapa buscam os tiles de que precisam quando os usuários movem o mapa e dão zoom.

A renderização divide o mapa em 1.000 células, uma tarefa por célula. As células não são iguais: uma célula dá tanto trabalho quanto as vias que contém, e uma cidade densa tem muito mais vias do que a zona rural. A célula da cidade mais densa é cerca de 13% de toda a renderização.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de tiles | 500 carregamentos de tiles/s |
| Latência p95 (um carregamento de tile) | 250 ms ou menos |
| Renderização | 2.700 segundos-executor em 1.000 tarefas desbalanceadas, começando em 0 s |
| Prazo da renderização | todos os tiles novos gravados em até 300 s do início da renderização |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 5.650 por mês |

## O tráfego

- **Um app de mapa carrega um tile de trânsito** (todas as requisições). A requisição pode passar por uma CDN e lê um tile (cerca de 20 KB) do Object Storage. O mapa tem cerca de 200.000 tiles em uso, e a popularidade deles é muito desigual: os centros das cidades nos níveis de zoom mais comuns são carregados o tempo todo, as áreas remotas raramente. Os tiles mudam a cada renderização, então uma CDN pode guardar um tile por no máximo um intervalo de renderização: mantenha o TTL dela em 600 s ou menos.
- **Renderizar os tiles da camada de trânsito** (um trabalho). Ele começa em 0 s e se divide em 1.000 tarefas, uma por célula. A célula mais densa tem cerca de 360 segundos-executor de trabalho, a seguinte cerca da metade disso, e a maioria das células leva menos de 2 s. Cada tarefa espera um executor livre, ocupa-o durante o seu trabalho (cada execução varia um pouco, até cerca de 1,5 vez no pior caso, mais o overhead por tarefa) e depois grava seus tiles no Object Storage. O trabalho termina quando a última tarefa termina.

Um nó de Batch Compute tem 4 vCPUs, então mantenha "Executores por nó" em 4: o que você dimensiona é o número de nós. Uma tarefa roda em um único executor: mais executores nunca deixam uma tarefa isolada mais curta. "Salting (dividir tarefas quentes)" divide cada uma das 1% maiores tarefas nesse número de pedaços iguais, que rodam em executores diferentes.

Um nó de Batch Compute custa US$ 175 por mês. Uma CDN custa US$ 1 por milhão de requisições e US$ 0,085 por GB que envia aos clientes; o Object Storage, US$ 0,40 por milhão de leituras e US$ 0,09 por GB lido diretamente pelos clientes. Os preços são os preços didáticos do registro.

## Os testes

Cada teste roda uma renderização enquanto os apps de mapa carregam tiles.

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma renderização normal, com tráfego do mapa**: o tráfego acima.

Mais um teste é oculto, e você vê apenas o nome dele: **O bucket de tiles está lento: cada leitura demora 300 ms a mais**. Seu design precisa passar nos dois.
