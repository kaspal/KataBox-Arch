## 1

Um leilão espera seus licitantes, e o mais lento decide quando a espera termina. O que acontece com sua latência, e com seus App Servers, em um dia em que um licitante fica lento?

## 2

Um lance que chega depois de o leilão fechar não vale nada, então não adianta esperar por ele. Dê um prazo à chamada aos licitantes: um licitante atrasado vira então um lance perdido, não um leilão lento, e o slot do App Server fica livre de novo a tempo. Depois garanta que você tem slots suficientes para um pico de tráfego, não só para uma hora normal.

## 3

Coloque um AWS ALB na frente de App Servers Go que leem os perfis de um Redis Cache. Defina o Timeout da chamada dos App Servers em cerca de 60 ms, bem dentro da meta de p95 de 100 ms, mas acima dos 30 ms habituais dos licitantes. 8 instâncias com Concorrência por instância 256 deixam espaço para o dobro do tráfego normal.
