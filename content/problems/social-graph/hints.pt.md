## 1
Duas perguntas muito diferentes atingem o mesmo armazenamento: "mostre este perfil" e "quem as pessoas que eu sigo seguem?". Quanto custa cada uma, e qual armazenamento responde a segunda percorrendo em vez de fazer join?

## 2
Uma consulta de amigos de amigos em SQL lê cada linha de follow pelo caminho, então leva muito mais tempo que uma leitura de perfil, e uma página de sugestões mais movimentada multiplica isso. Um banco de dados de grafos guarda os follows de cada membro junto do membro e os percorre. As visualizações de perfil são o grosso do tráfego e se apoiam em alguns membros famosos: guarde os perfis e as contagens de seguidores em um cache em memória, e grave a nova contagem nele quando alguém segue.

## 3
Coloque um AWS ALB na frente de 8 App Servers Go, um Cache Redis para os perfis (cache-aside, com os follows gravados via write-through) e um Graph Database Neo4j com 2 instâncias como único armazenamento.
