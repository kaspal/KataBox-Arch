## 1

Quase toda requisição só lê um cupom, e os mesmos poucos cupons são lidos sem parar. Uma requisição em cada vinte muda uma contagem, e muitas delas atingem o mesmo cupom no mesmo momento. São três preocupações diferentes: as leituras, a corrida pela contagem e o que acontece quando o único banco de dados para.

## 2

Os cupons mudam raramente em comparação com a frequência com que são verificados, então um cache na frente do banco tira dele a maioria das consultas e libera os App Servers mais cedo. Uma contagem mostrada no checkout pode estar um pouco atrasada; o que precisa ser exato é o resgate. Ler e depois escrever deixa dois compradores pegarem o último uso; uma escrita que verifica a contagem e tira um no mesmo passo deixa só um deles ganhar. E um único primário sem nada para fazer failover derruba todos os resgates junto com ele.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go. Adicione um Cache Redis (0,5 GB é bastante, TTL 60 s) para as consultas. No cartão PostgreSQL, ative "Escritas condicionais (verificar e gravar em um passo)" e defina o Tempo de failover em 10 s, depois conecte com uma conexão Replicar a um segundo cartão PostgreSQL com as mesmas configurações.
