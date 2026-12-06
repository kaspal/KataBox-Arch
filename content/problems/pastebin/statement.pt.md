# Pastebin

## O produto

As pessoas colam um bloco de texto, de um comando de uma linha a um arquivo de log de 1 MB, e recebem um link que podem compartilhar. Qualquer pessoa com o link pode ler o paste. A maioria das visitas são leituras, e um punhado de pastes, como um link postado em um chat movimentado, é lido muito mais vezes que o resto. As escritas são menos numerosas, mas cada uma pode ser grande.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.000 requisições/s |
| Leituras | 85% das requisições |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 8.000 por mês |

## O tráfego

- **Ler um paste** (85%). A requisição pode passar por um componente de borda, como um Load Balancer, e depois chega a um App Server. O App Server pode consultar primeiro um Cache e, caso contrário, lê o armazenamento de dados. Há 5 milhões de pastes, e a popularidade deles segue uma curva Zipf de 1,0: alguns pastes são lidos muito mais que outros.
- **Criar um paste (até 1 MB)** (15%). O App Server grava o corpo do paste em um armazenamento. Considere que cada criação tem um corpo completo de 1 MB.

Você escolhe qual armazenamento guarda os pastes. Pense em como cada tipo de armazenamento lida com payloads grandes.

## Os testes

Um teste é visível, e você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **Uma rajada de pastes grandes** e **Cache frio depois de um reinício**. O seu design precisa passar nos três.
