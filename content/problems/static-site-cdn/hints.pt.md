## 1

O site tem 20.000 arquivos e eles raramente mudam. Um servidor realmente precisa buscar o mesmo arquivo toda vez que alguém abre uma página?

## 2

Guarde os arquivos em cache na borda, perto dos visitantes. Quando a maioria das requisições é respondida ali, a origem sai do caminho quente, e os problemas dela deixam de chegar aos seus visitantes.

## 3

Coloque uma CDN com um TTL longo na frente do Object Storage que guarda os arquivos do site, e conecte o Client só à CDN. Deixe a CDN encaminhar o formulário de contato a um Load Balancer e a um App Server pequeno que grava no banco de dados.
