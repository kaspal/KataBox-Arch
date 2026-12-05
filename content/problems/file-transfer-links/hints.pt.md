## 1

Os downloads e os uploads já pulam os seus servidores. Qual requisição ainda faz o app esperar segundos, e o que o app faz com as outras requisições enquanto espera?

## 2

Toda requisição que espera o analisador segura um dos slots do app. Se o analisador ficar mais lento, o mesmo tráfego precisa de mais slots, e o navegador desiste depois de 5 segundos de qualquer jeito. Deixe o app registrar o upload e responder na hora, e deixe outra coisa esperar o analisador.

## 3

Faça a Link API publicar um job de análise em uma fila SQS depois de registrar o upload. Consuma-o com workers de análise Celery (3 instâncias, concorrência 64) que chamam o analisador e depois marcam o link como no ar no PostgreSQL. Mantenha o Client ligado direto ao S3 para as partes dos arquivos.
