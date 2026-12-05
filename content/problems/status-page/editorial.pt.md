# Solução comentada

## Para onde vai a carga

Em um dia tranquilo, a página recebe cerca de 400 requisições por segundo: 396 visualizações e 4 relatórios de monitores. É pouco. A parte difícil é o momento: a página só importa enquanto o produto está quebrado, e é exatamente aí que o tráfego salta 20 vezes, para cerca de 8.000 requisições por segundo.

Então duas coisas decidem o design. Primeiro, a página não pode depender de nada de que o produto depende, senão cai junto com ele. Segundo, a enxurrada de visualizações não pode chegar a servidor nenhum. Há só 200 páginas, e algumas delas recebem a maior parte das visualizações, então um cache de borda responde a quase toda requisição. Com um TTL de 30 s, a origem vê no máximo 200 / 30 ≈ 7 falhas de cache por segundo, não importa quantas pessoas estejam olhando.

## O design de referência

O Client fala só com uma CDN CloudFront com TTL de 30 s. Atrás dela, um Load Balancer NGINX manda as falhas de cache e os relatórios dos monitores para um App Server Go, o serviço de status. Ele lê as páginas do Object Storage S3 e grava ali os resultados dos monitores. Nada no design é compartilhado com o produto: nenhum PostgreSQL, nenhum App Server do produto.

Custa cerca de US$ 1.304 por mês: US$ 1.149 pela CDN, US$ 60 pelo S3, US$ 70 pelo App Server e US$ 25 pelo Load Balancer. Um dia tranquilo tem um p95 de cerca de 7,9 ms.

"Espalha-se a notícia de uma lentidão" multiplica o tráfego por 20 durante 30 segundos. A CDN o absorve: o p95 é de cerca de 7,1 ms, não há erros, e o App Server fica no máximo cerca de 5% ocupado.

"O banco de dados do produto cai" derruba todos os bancos de dados SQL aos 20 segundos, de vez, e multiplica o tráfego por 20 a partir do mesmo momento. A página de status não tem banco de dados SQL, então nada muda para ela: nenhum erro, um p95 de cerca de 7,1 ms, e o App Server fica cerca de 6% ocupado. Os monitores continuam informando, então a página mostra a queda enquanto ela acontece.

Duas propriedades diferem do padrão:
- **TTL da CDN 30 s** (padrão 3.600 s). Durante um incidente, uma página de uma hora atrás é inútil. 30 s mantêm a página quase ao vivo e ainda respondem a quase toda visualização na borda.
- **Instâncias do App Server 1** (padrão 2). O serviço de status recebe cerca de 11 requisições por segundo (falhas de cache e relatórios); uma instância fica cerca de 1% ocupada.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia acrescenta a página de status ao produto: o Client passa pelo Load Balancer do produto até os dois App Servers Go dele, que leem o status no PostgreSQL do produto e gravam lá os resultados dos monitores. Custa cerca de US$ 425 por mês e passa nos dois testes visíveis: um p95 de cerca de 29,4 ms em um dia tranquilo e cerca de 28,8 ms durante o pico, com os App Servers cerca de 45% ocupados.

Então o banco de dados do produto morre, e a página de status morre junto: cerca de 97,5% das requisições falham. Toda visualização e todo relatório precisam do PostgreSQL. A página apaga no único momento em que as pessoas precisam dela, e nem consegue registrar que o produto está fora do ar.

Uma CDN na frente do mesmo design não o salva. Ele ainda falha no teste oculto, com cerca de 1,0% de erros: as visualizações que ela tem em cache sobrevivem, mas toda falha de cache e todo relatório de monitor ainda vão para o banco de dados morto.

A lição é esta: uma página de status é um sistema separado, em infraestrutura separada. Se ela compartilha um banco de dados, um servidor ou uma implantação com o produto, ela compartilha as quedas do produto.

## O que o simulador deixa de fora

Uma página de status real muitas vezes é hospedada por outra empresa, ou pelo menos em outra conta de nuvem e outra região, para sobreviver a um dia ruim do provedor do produto; aqui a única falha é a do banco de dados do produto. A equipe publicando notas de incidente, assinaturas por e-mail e SMS, e a invalidação da CDN quando o status muda não são simuladas. O TTL da CDN decide o frescor. O simulador conta como desatualizada uma visualização servida a partir de uma cópia mais antiga do que o último relatório de monitor, mas este problema não avalia visualizações desatualizadas.

## Coisas para experimentar

- Ligue o Client tanto à CDN quanto ao Load Balancer, e observe quanto do pico chega ao App Server.
- Defina o TTL da CDN como 3.600 s. O custo quase não muda; pense no que um visitante vê uma hora depois do início de um incidente.
- Remova a CDN e, em vez dela, ponha um Cache Redis no serviço de status. De quantos App Servers o pico precisa, e quanto isso custa?
