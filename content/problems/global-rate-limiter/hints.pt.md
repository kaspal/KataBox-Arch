## 1

Um limitador em uma região veria todas as chamadas e contaria cada chave com exatidão, mas metade das chamadas atravessaria o oceano para chegar a ele. Dois limitadores, um por região, mantêm as chamadas locais. O que cada um deles sabe sobre o que o outro deixou passar?

## 2

Cada limitador só vê as chamadas da própria região, então se os dois permitem a uma chave os 500 por segundo inteiros, uma chave chamando das duas regiões recebe 1.000. Em vez disso, dê a cada região uma parcela do limite global, de modo que as parcelas somem 500. Confira o outro lado também: as chamadas legítimas do maior cliente ainda precisam caber na parcela de cada região. Depois decida o que um limitador deve fazer quando seu armazenamento de contadores some.

## 3

Coloque um Rate Limiter em cada região, na frente da Lookup API daquela região, com um limite de 250 requisições por segundo por chave (metade de 500, já que o tráfego se divide igualmente) e On failure definido como Open. O maior cliente envia cerca de 195 por segundo em cada região, abaixo de 250. Cada região precisa só das 2 instâncias padrão de App Server Go.
