## 1

Conte o que o modelo aguenta: 400.000 tokens por minuto são cerca de 6.700 por segundo, e uma pergunta usa cerca de 480. Isso dá cerca de 14 perguntas por segundo para os 1.000 sites juntos. Quantas chegam em um dia normal, e o que acontece com as outras se um único site começar a enviar 30 por segundo?

## 2

O script do widget é o mesmo arquivo para todo visitante de um site: sirva-o da borda, não dos seus servidores. A maioria das perguntas quer dizer o mesmo que uma anterior, mas com outras palavras, então compare-as por significado. E dê a cada chave de site sua própria pequena cota antes do App Server, acima do que o seu maior site real envia, para que uma chave só possa gastar a própria parte do modelo.

## 3

Coloque uma CDN CloudFront na frente de um bucket Amazon S3 para o script. Envie as perguntas por um Rate Limiter Redis token bucket com um Limite de 4 por segundo e uma Rajada de 40, para App Servers Go (2 instâncias) que leem um Cache Redis com Modo "Semântico (quase repetições)" e chamam um card Model Inference Claude API com os valores padrão.
