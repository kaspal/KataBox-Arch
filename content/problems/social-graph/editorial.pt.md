# Solução comentada

## Para onde vai a carga
A 12.000 requisições por segundo, cerca de 10.200 são visualizações de perfil, 960 são pedidos de sugestão e 840 são follows. As visualizações de perfil são o grosso, e se apoiam fortemente em alguns membros famosos. As sugestões são poucas, mas cada uma é uma pergunta grande: cerca de 3.660 relacionamentos de seguir para olhar.

O custo dessa pergunta depende do armazenamento:
- **SQL:** o self-join lê cerca de 384 KB, então uma sugestão leva ao banco de dados cerca de 5 × (1 + 384 / 64) = 35 ms na mediana. A 960 por segundo, isso mantém cerca de 34 das 100 conexões do PostgreSQL ocupadas.
- **Banco de dados de grafos:** o Neo4j percorre os 3.660 relacionamentos a 500 por milissegundo, mais 1 ms: cerca de 8,3 ms. A 960 por segundo, são cerca de 8 dos seus slots.

"As sugestões vão para a tela inicial" multiplica os pedidos de sugestão por 4, para 3.840 por segundo. Em SQL, isso é trabalho para cerca de 134 conexões com 100 conexões. No banco de dados de grafos, são cerca de 32 slots. "Uma celebridade entra" triplica todo o tráfego por 30 segundos, para 36.000 requisições por segundo, e acentua a popularidade para um Zipf de 1,4: a maioria das visualizações de perfil é de uma ou duas pessoas.

## O design de referência
Um AWS ALB envia os membros a 8 App Servers Go. Os perfis e as contagens de seguidores são lidos através de um Cache Redis (cache-aside) na frente de um Graph Database Neo4j com 2 instâncias, que guarda os membros, os perfis e os follows. Um follow é gravado no Neo4j, e então o perfil do membro seguido e a nova contagem são gravados no Redis (write-through). As sugestões vão direto ao Neo4j.

Ele custa cerca de US$ 977 por mês: US$ 560 pelos App Servers, US$ 368 pelo Neo4j, US$ 25 pelo ALB e US$ 24 pelo Redis. Duas props diferem dos padrões:
- **O Neo4j tem 2 instâncias, não 1.** Uma instância roda 32 consultas ao mesmo tempo. O teste da tela inicial precisa de cerca de 32 slots só para as sugestões na mediana, e mais nos momentos mais lentos. Com 1 instância, mesmo com o Redis na frente, esse teste falha com cerca de 11,4% de erros.
- **8 App Servers, não 2.** Cada App Server segura um slot enquanto a sua chamada roda, e o teste da celebridade triplica o tráfego. 8 os mantêm abaixo de 40% ocupados ali.

O Redis mantém os 2 GB padrão, espaço para cerca de um milhão de perfis de 2 KB: todos os membros famosos e muitos mais.

Em "Uma noite normal" o p95 fica em cerca de 21,8 ms; os App Servers ficam cerca de 20% ocupados, o Redis cerca de 12% e o Neo4j cerca de 21%. "As sugestões vão para a tela inicial" sobe o Neo4j para cerca de 68% ocupado, com um p95 de cerca de 27,7 ms e sem erros. "Uma celebridade entra" tem um p95 de cerca de 21,4 ms e nenhum erro: o Redis sobe para cerca de 24% ocupado e responde as visualizações do perfil da celebridade, então o Neo4j fica em cerca de 35%.

O cache é o que faz 2 instâncias de Neo4j bastarem. Sem o Redis, as mesmas 2 instâncias falham em "Uma celebridade entra" com cerca de 8,4% de erros, porque toda visualização de perfil chega ao grafo. Uma terceira instância passaria, mas aí o design custa cerca de US$ 1.137 por mês; o Redis custa US$ 24.

Para o desafio de custo, um design de prova sai por 77% do custo da referência, abaixo da meta de 80%. Ele mantém a mesma forma, com 5 App Servers e um Redis de 0,5 GB.

## Por que a primeira tentativa quebra
Uma primeira tentativa comum mantém o mesmo ALB, os 8 App Servers e o Redis, mas guarda tudo em um único banco de dados PostgreSQL e responde as sugestões com o self-join. Ela custa cerca de US$ 869 por mês e passa em "Uma noite normal" com um p95 de cerca de 40,3 ms, mas o PostgreSQL já fica cerca de 59% ocupado, a maior parte por causa das sugestões.

"As sugestões vão para a tela inicial" a quebra. Quatro vezes as sugestões são mais trabalho de join do que 100 conexões conseguem fazer. O PostgreSQL roda 100% ocupado, a fila dele transborda, os App Servers enchem esperando por ele, e cerca de 46,2% das requisições falham, com um p95 de cerca de 712 ms. "Uma celebridade entra" também a quebra, com cerca de 23,5% de erros: o triplo do tráfego significa o triplo de joins.

A questão: escolha o armazenamento cujo padrão de acesso combina com a pergunta. "Quem as pessoas que eu sigo seguem?" é uma caminhada pelos relacionamentos. Um banco de dados de grafos guarda esses relacionamentos para poder percorrê-los, enquanto o SQL os reconstrói com um join toda vez. E, seja qual for o armazenamento escolhido, as visualizações de alguns perfis famosos pertencem a um cache.

## O que o simulador deixa de fora
Todo membro aqui segue cerca de 60 contas; contagens reais de follows variam muito, e uma consulta de sugestões normalmente faz uma amostragem ou um limite delas. As sugestões muitas vezes são pré-calculadas em segundo plano e guardadas em cache; aqui elas são calculadas em toda requisição. Um armazenamento com 50 milhões de membros seria particionado em shards, o que este card de grafo não modela. Em "Uma celebridade entra", a aba Métricas mostra cerca de 9,5% de leituras desatualizadas: visualizações de perfil que leem a contagem de seguidores da celebridade no instante entre o commit de um follow e a sua escrita no Redis. O problema não as limita, porque uma contagem de seguidores um instante atrasada não faz mal.

## Coisas para tentar
- Remova o Redis da referência e execute "Uma celebridade entra". Depois adicione instâncias de Neo4j até passar, e compare o custo.
- Reduza o Neo4j para 1 instância e execute "As sugestões vão para a tela inicial".
- Na primeira tentativa, adicione shards ou réplicas de leitura ao PostgreSQL até o teste da tela inicial passar. Compare a conta com a do banco de dados de grafos.
