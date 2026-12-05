## 1

Duas coisas diferentes podem dar errado: a renderização pode atrasar, e o mapa pode ficar lento. Para a renderização, encontre a maior tarefa: 360 s de trabalho em um executor, contra um prazo de 300 s. Para o mapa, pergunte pelo que um carregamento de tile espera quando não há nada entre os apps e o bucket.

## 2

Mais nós não conseguem encurtar uma tarefa; "Salting (dividir tarefas quentes)" consegue. Divida as maiores células em pedaços de algumas dezenas de segundos, e a duração da renderização passa a ser o trabalho total dividido pelos executores. Para os tiles, uma CDN responde os populares com a própria cópia, então a velocidade do bucket só importa nas poucas falhas de cache. O TTL dela decide quantas falhas de cache acontecem: aqui, o mais longo que o enunciado permite é o melhor.

## 3

Um Client (500 requisições/s) chama uma CDN Amazon CloudFront (TTL 600 s, "Agrupar misses (proteção contra stampede)" ativado) ligada por HTTP a um cartão de Object Storage Amazon S3. Um cartão de Batch Compute Apache Spark on Amazon EMR com 5 instâncias (4 executores por nó) e "Salting (dividir tarefas quentes)" em 16 é ligado por Query ao mesmo bucket.
