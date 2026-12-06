## 1

Uma recarga noturna é um lote de um dia. Mesclar as mudanças em lotes de um minuto ainda é um lote: pergunte quanto tempo a última mudança de um lote espera antes de chegar à dimensão. Depois pergunte o que a dimensão vê quando o job de mesclagem reinicia e volta ao último checkpoint.

## 2

Com uma janela tumbling, uma mudança espera sua janela fechar mais o watermark: uma janela de 60 s sozinha já quebra um limite de 30 s. Mescle cada mudança assim que ela chega (Janela `none`). Depois dimensione para a importação do CRM: 100 mudanças por segundo × 0,3 s são 30 mesclagens em andamento, então dê ao processador, às partições do Stream e ao warehouse espaço para mais que isso. Por fim, uma mudança repetida não pode abrir uma segunda versão: torne a mesclagem idempotente.

## 3

Mantenha o ALB, 2 App Servers Go e o PostgreSQL, com uma ligação Publicar (CDC) até um Stream Apache Kafka de 40 partições. Use um Stream Processor Apache Flink com Janela `none`, 2 instâncias, Concorrência por instância 20 e Intervalo de checkpoint 10 s. Mescle em um Data Warehouse Amazon Redshift com 5 instâncias e "Escritas idempotentes (dedup)" ligado.
