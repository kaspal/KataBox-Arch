# Site estático + CDN

## O produto

Uma empresa mantém um site de marketing. Ele é feito de páginas, imagens e scripts que só mudam quando a equipe publica uma nova versão. Há uma parte dinâmica: um formulário de contato que os visitantes preenchem, e que precisa ser salvo em um banco de dados.

Quase todo visitante só lê. Abre a página inicial, rola, olha algumas páginas de produto e vai embora. Um pequeno número deles envia o formulário.

## O que você precisa cumprir

| Requisito | Alvo |
| --- | --- |
| Tráfego de pico | 1.500 requisições/s |
| Arquivos estáticos | 99% das requisições |
| Latência p95 | 60 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 5.100/mês ou menos |

## O tráfego

- **Página, imagem ou script** (99%). O site tem 20.000 arquivos. Alguns deles, como a página inicial e o script principal, são pedidos com muito mais frequência que o resto (uma popularidade Zipf de 1,0). Essas respostas podem ir para o cache. Uma CDN pode servi-las, ou uma origem: um App Server ou o Object Storage.
- **Formulário de contato** (1%). Um App Server recebe o formulário e o grava no banco de dados.

## Os testes

O seu design é avaliado por um teste visível e dois testes ocultos.

- **Dia normal** (visível). Um dia estável no tráfego de pico.
- **Um deploy esvazia a CDN** (oculto).
- **A origem fica lenta** (oculto).

Todos os testes precisam manter os erros abaixo de 0,1%.
