## 1

O que o cliente que pediu uma pessoa realmente precisa ouvir de volta? É "o número do seu ticket é 4182" ou "uma pessoa vai responder em breve"? E o que acontece com a requisição desse cliente quando o helpdesk leva 20 s para responder e o cliente desiste depois de 5?

## 2

O ticket não precisa existir antes de você responder ao cliente; ele precisa existir, mais cedo ou mais tarde, com certeza. Coloque a passagem em uma Queue e deixe um Worker abrir o ticket. Assim um helpdesk lento só faz o Worker esperar, e um helpdesk fora do ar faz o Worker tentar de novo. Conte as novas tentativas: uma queda de 45 s precisa caber dentro delas.

## 3

Mantenha os App Servers Go (2 instâncias) chamando um cartão Model Inference Claude API com os padrões. Publique as passagens em uma Queue Amazon SQS com Máximo de novas tentativas 10, consumida por um Celery Worker com os padrões que chama o helpdesk.
