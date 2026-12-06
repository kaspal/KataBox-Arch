## 1

Calcule quanto tempo uma consulta leva sozinha, sem mais ninguém no warehouse. Quantos arquivos ela abre para um dia normal, e para um dia de promoção? Se só isso já está perto do limite, mais instâncias de warehouse podem ajudar?

## 2

O tempo de uma consulta é o seu overhead, mais os dados que ela lê na taxa de varredura, mais cerca de 20 ms a cada 8 arquivos que ela abre. Arquivos pequenos fazem a última parte dominar: 250 MB em arquivos de 500 KB são 512 arquivos. Junte-os em arquivos grandes em segundo plano, para que cada consulta abra poucos em vez de centenas. Depois verifique se o warehouse tem slots suficientes para quatro vezes mais consultas, e taxa de varredura total suficiente (as suas instâncias a dividem) para as leituras maiores de um dia de promoção.

## 3

Mantenha a Lakehouse Table (Delta Lake) particionada por dia, coloque Compactação em De hora em hora e o tamanho-meta de arquivo em 256 MB. Leia-a de um Data Warehouse (Databricks SQL) com 4 instâncias, concorrência de 8 e taxa de varredura de 5 GB/s, com o cache de resultados ligado. Alimente a tabela por um stream Apache Kafka em 2 instâncias de Apache Flink, atrás de um AWS ALB e 2 App Servers Go, e coloque o timeout do Client em 60.000 ms.
