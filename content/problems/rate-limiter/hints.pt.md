## 1

Quando um cliente se comporta mal, quem deveria pagar por isso: esse cliente, ou todos que compartilham seus App Servers?

## 2

Dê a cada chave de API seu próprio token bucket na borda, para que uma chave que fica sem tokens nunca afete a de mais ninguém.

## 3

Coloque um Rate Limiter na frente dos App Servers em vez de um Load Balancer simples. Defina o limite por chave bem acima do momento mais movimentado de um cliente real, pelo menos o dobro das 59 requisições/s normais, e acrescente uma rajada por cima.
