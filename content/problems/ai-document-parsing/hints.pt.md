## 1

Há dois tipos de falha aqui. Uma queda do OCR é temporária: tente de novo mais tarde e o documento passa. Um arquivo danificado é permanente: toda tentativa falha do mesmo jeito. O que a sua Queue faz com cada tipo, e para onde vai um documento depois da última tentativa?

## 2

Conecte uma Dead-Letter Queue à Queue, para que um documento que falha em todas as tentativas fique guardado para a equipe de sinistros em vez de se perder. Depois escolha o "Máximo de novas tentativas" a partir do backoff: some 1 + 2 + 4 + … segundos até as esperas durarem mais que uma queda de 30 segundos. Não vá muito além disso: um documento danificado continua contando como atrasado até a última tentativa terminar.

## 3

App Server de envio → Amazon S3 e → Queue Amazon SQS (Máximo de novas tentativas 6), com uma Dead-Letter Queue conectada → Consumir → Workers Celery, 2 instâncias com Concorrência por instância de 32 → S3, a Claude API e um banco de dados de sinistros PostgreSQL. Seis novas tentativas esperam 1 + 2 + 4 + 8 + 16 + 32 = 63 segundos no total.
