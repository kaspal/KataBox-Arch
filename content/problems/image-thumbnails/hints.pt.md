## 1

Redimensionar uma foto leva um quinto de segundo. O que o upload deve fazer enquanto isso acontece, e o que acontece com o job se a máquina que o executa desaparece no meio do caminho?

## 2

Coloque os jobs de miniatura em uma fila e deixe os Workers os pegarem no próprio ritmo. Conte quantas vagas de Worker o pico mantém ocupadas, depois garanta que perder um cartão de Worker ainda deixe o suficiente para acompanhar.

## 3

Publique cada job em uma Queue SQS e conecte a ela dois cartões Worker Celery separados, cada um grande o bastante para carregar o pico inteiro sozinho: cerca de 12 instâncias com a concorrência padrão de 8. Se um cartão morre, o outro continua, e o timeout de visibilidade da fila devolve a ele os jobs inacabados do cartão morto.
