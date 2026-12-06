## 1

Conte o que o modelo aguenta: 400.000 tokens por minuto são cerca de 6.700 por segundo, e uma pergunta usa cerca de 620. Quantas perguntas por segundo podem chegar ao modelo, e quantas chegam? Depois pergunte quais delas o modelo realmente precisa responder.

## 2

Um cache comum só acerta quando a pergunta é escrita exatamente do mesmo jeito, e as pessoas raramente a escrevem do mesmo jeito. Um cache que compara perguntas pelo significado responde às quase repetições, e quando um assunto viraliza quase toda pergunta sobre ele é uma quase repetição. A cópia desse cache é o que mantém o modelo abaixo do limite, então ela não pode voltar vazia depois de um reinício.

## 3

Use um card App Server Go (as 2 instâncias padrão) atrás do cliente Web, e um card Model Inference Claude API com os valores padrão. Leia de um Cache Redis com Modo "Semântico (quase repetições)" e 2 GB de memória, ligado com Replicar a um segundo Cache Redis com as mesmas configurações.
