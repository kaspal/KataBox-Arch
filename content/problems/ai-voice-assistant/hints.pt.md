## 1

Um turno espera três modelos, um depois do outro, então o usuário ouve a soma dos tempos deles. Some-os para um turno típico e para um longo. Quanto sobra de 1,2 s? E o que acontece com essa sobra quando uma etapa fica mais lenta, ou quando três vezes mais pessoas falam ao mesmo tempo?

## 2

Escolha modelos cujo tempo fixo de partida seja pequeno: o primeiro token das APIs hospedadas leva de 500 a 600 ms, metade do orçamento antes de uma única palavra ser escrita. Um modelo de linguagem próprio começa mais rápido, mas em uma GPU cada slot ocupado deixa os outros mais lentos, e uma GPU cheia põe turnos na fila. Dimensione as GPUs para que fiquem quase ociosas no pico e a três vezes o pico; esse tempo ocioso é a sobra de que o orçamento do turno precisa.

## 3

Um Cliente móvel se conecta por uma borda WebSocket a um WebSocket Gateway Socket.IO (2 instâncias), que repassa os turnos a 2 App Servers Go. Os App Servers chamam três cartões de Inferência de modelo: um NVIDIA Triton com o Tipo de modelo "Embeddings" e uma Velocidade do prompt de 50.000 tokens/s para fala para texto, um vLLM em GPU com 4 instâncias e uma Velocidade do prompt de 10.000 tokens/s para o modelo de linguagem, e um NVIDIA Triton com o Tipo de modelo "Classificador" e uma Velocidade do prompt de 50.000 tokens/s para texto para fala.
