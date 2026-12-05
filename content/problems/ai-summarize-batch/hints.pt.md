## 1

Conte os tokens, não as requisições. Quantos tokens a fila acumulada inteira precisa, e quantos a sua conta permite em um minuto? Depois faça a mesma pergunta para uma fila acumulada três vezes maior. Ninguém espera por um resumo específico: esse trabalho precisa mesmo da API em tempo real?

## 2

O cartão Model Inference tem um "Modo da API". Em tempo real, cada chamada conta contra os limites por minuto, e adicionar Workers só adiciona chamadas recusadas. No modo em lote o preço do token cai pela metade, e os limites por minuto não se aplicam, então o único teto que sobra é quantas chamadas os seus próprios Workers conseguem segurar ao mesmo tempo: documentos por segundo × segundos por chamada.

## 3

Scheduler (Airflow) → Publicar → Queue Amazon SQS (Máximo de novas tentativas 10) → Consumir → Worker Celery, 2 instâncias com concorrência de 64. Ligue a Queue a uma Dead-Letter Queue com Publicar. O Worker chama um cartão Model Inference Claude API por HTTP, com o "Modo da API" em "Lote (mais barato, mais lento)".
