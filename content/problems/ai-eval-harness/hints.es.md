## 1

Cuenta los tokens de la batería completa en un minuto y compáralos con la cuenta. Luego pregúntate quién espera: ¿el ingeniero detrás de una prueba de humo, o nadie? ¿Qué les pasa a las pruebas de humo cuando la batería vacía la cuenta por la noche?

## 2

Dale a cada tipo de evaluación su propia tarjeta de modelo: las pruebas de humo en una tarjeta en tiempo real, la batería en una tarjeta en modo por lotes, que se salta los límites por minuto y cuesta la mitad. Luego dimensiona el camino de la batería para el plazo: casos por segundo × segundos por caso es cuántos huecos de Worker están ocupados, y una noche lenta del proveedor suma 2 segundos a cada llamada. Haz lo mismo con el almacén: escrituras por segundo × 0,3 s es cuántos de sus huecos están ocupados.

## 3

Ejecutores de la CI (Tiempo límite 30 000 ms) → Servidor de aplicaciones Go → API de Claude (tiempo real). Planificador Airflow → Cola de Amazon SQS, con una Cola de mensajes fallidos → Workers de Celery, 6 instancias con una Concurrencia por instancia de 64 → API de Claude con el "Modo de API" en "Lotes (más barato, más lento)". Tanto el Servidor de aplicaciones como los Workers escriben en un Almacén de datos ClickHouse con 4 instancias.
