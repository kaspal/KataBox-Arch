# API SaaS multi-tenant

## O produto

Você opera a API pública de um software empresarial. Cerca de 300 empresas pagam por ele, e cada uma conecta os próprios sistemas com uma chave de API: os apps delas leem e atualizam registros o dia inteiro, e de vez em quando alguém pede a exportação de um relatório. Todos os tenants compartilham os mesmos servidores e o mesmo banco de dados. Isso mantém o produto barato de operar, mas também significa que um tenant pode prejudicar os outros.

Todo plano permite até 50 chamadas por segundo por tenant, com rajadas de até 100. Um tenant que passa do plano pode receber um HTTP 429 (requisições demais): isso está no contrato, e não conta como erro. Qualquer outra falha conta, e um tenant que fica dentro do plano espera que toda chamada funcione.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 2.000 requisições/s |
| Tenants | 300 |
| Limite do plano por tenant | 50 chamadas/s, rajadas de 100 |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 900 por mês |

## O tráfego

- **Uma chamada à API de um tenant** (96%). Ela passa por componentes de borda, como um Load Balancer, e chega à API, um App Server, que lê ou grava os registros do tenant no banco de dados. As chamadas se distribuem entre as chaves de API dos 300 tenants.
- **Uma exportação de relatório de um tenant** (3%). A API pede ao motor de relatórios, um serviço separado, que gere o arquivo, e depois registra a exportação no banco de dados. O motor leva cerca de 400 ms por exportação. Uma exportação que não pode ser gerada falha, e conta como erro. Enquanto o motor está com problemas, algumas exportações podem falhar; o resto da API não pode.
- **Chamadas do script de sincronização de um tenant** (1%). Um tenant grande roda um script que sincroniza os registros dele. Em um dia normal, ele fica bem dentro do plano.

O App Server mantém o slot de uma requisição enquanto ela espera o banco de dados ou o motor de relatórios.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O script de sincronização de um tenant sai do controle** e **O motor de relatórios fica lento**. O seu design precisa passar nos três. Os erros precisam ficar abaixo de 0,1%, exceto as exportações que falham enquanto o motor de relatórios está com problemas.
