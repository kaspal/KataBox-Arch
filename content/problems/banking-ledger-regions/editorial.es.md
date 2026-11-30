# Solución comentada

## Adónde va la carga

A 2000 peticiones por segundo, 1400 son lecturas de saldo y 600 son apuntes. La capacidad no es lo difícil: cada miembro de PostgreSQL está ocupado menos de un 10 %. Lo difícil es de qué depende un apunte confirmado.

Con replicación asíncrona, el primario confirma un apunte en cuanto está en su propio disco y lo envía a las réplicas unos 50 ms después. A 600 apuntes por segundo, siempre hay unos 30 apuntes confirmados en ese hueco. Si muere la región del primario, mueren con ella. La conmutación devuelve el banco, pero no devuelve esos apuntes.

La cura tiene un precio, y es la latencia. Un commit que espera a otra región espera un viaje de ida y vuelta entre regiones, unos 140 ms. Los apuntes de las dos regiones sin el primario además cruzan hasta él y vuelven. Por eso el NFR admite un p95 de 800 ms.

## El diseño de referencia

Route 53 reparte las apps y las sucursales del banco entre tres regiones: us-east, us-central y us-west. Cada región tiene un AWS ALB, una Go Ledger API de 4 instancias, un miembro de etcd de 1 instancia y un miembro de PostgreSQL. El primario está en us-east, conectado con aristas Replicate a los miembros de las otras dos; las tres tarjetas de etcd se unen con aristas Replicate en un solo clúster. Cuesta unos 1926 $ al mes: 840 $ de los App Servers, 780 $ de PostgreSQL, 210 $ de etcd, 75 $ de los ALB y 21 $ de DNS.

Cada cambio respecto a los valores por defecto tiene un motivo:
- **"El commit espera a" es "Una mayoría (quórum)".** Un apunte solo se confirma cuando lo tienen dos de los tres miembros. Cuando cae una región entera, las otras dos siguen teniendo cada apunte confirmado, y siguen siendo mayoría, así que siguen confirmando los nuevos. Con solo dos regiones, el miembro promovido no tiene a nadie que confirme sus commits: cada apunte se queda bloqueado tras la conmutación, y "Se apaga la región del primario" falla con alrededor de un 24,6 % de errores.
- **"Tiempo de failover" es 5 s.** Un commit con quórum no pierde nada en la conmutación, así que no hay motivo para esperar los 30 s por defecto de PostgreSQL antes de promover. Con 30 s, "Se apaga la región del primario" sigue superándose con alrededor de un 8,1 % de errores, pero la prueba de la partición falla con alrededor de un 13,4 %.
- **"Conmutación en una partición" es "Automática (riesgo de cerebro dividido)", con un bloqueo de etcd.** Cuando la región del primario queda aislada pero sigue funcionando, el valor por defecto espera a que muera el primario, cosa que nunca pasa: ningún apunte sale bien durante 30 segundos, y la prueba de la partición falla con alrededor de un 13,4 % de errores. La conmutación automática promueve una réplica al otro lado; los apuntes de allí llevan un bloqueo de etcd, que solo consigue un lado con dos de sus tres miembros, así que el nuevo primario es el de la mayoría. Sin el bloqueo, el mismo diseño falla con unos 13 477 conflictos: apuntes aceptados por un primario que nadie eligió.
- **Los "Tokens de exclusión (fencing)" están activados.** La base de datos comprueba que una escritura viene de quien tiene el bloqueo ahora, no de alguien cuyo lado perdió la mayoría después de recibirlo. En estas pruebas nunca tiene que rechazar ninguna: el commit con quórum ya impide que el primario aislado confirme nada, y desactivar el fencing da los mismos números. No cuesta nada, y es la protección para el caso que las pruebas no cubren.
- **La Ledger API tiene 4 instancias y un "Tiempo límite de llamada" de 1000 ms.** Un apunte desde otra región ocupa su hueco del App Server durante todo su viaje de ida y vuelta, así que los App Servers de esas regiones están ocupados alrededor de un 36 % en un día normal. Durante una partición, una escritura enviada hacia el primario aislado no recibe respuesta; sin el tiempo límite ocupa el hueco hasta que el cliente se rinde a los 5 s, los App Servers se llenan, y la prueba de la partición falla por su p95 (alrededor de 1,1 s, con alrededor de un 6 % de errores).

En "Un día laborable normal" el p95 es de unos 443 ms, sin errores. "Se apaga la región del primario" mata us-east a los 30 segundos, para siempre, en una ejecución de 120 segundos. Los apuntes fallan hasta que los chequeos de salud lo detectan y la conmutación de 5 s promueve una réplica: alrededor de un 1,7 % de errores, un p95 de unos 443 ms, y nada perdido. "La región del primario queda aislada 30 s" separa us-east del segundo 20 al 50: alrededor de un 3,0 % de errores, un p95 de unos 596 ms, y ningún conflicto.

Para el reto de coste, un diseño de prueba se queda en el 59 % del coste de la referencia, por debajo del objetivo del 60 %. Mantiene los tres miembros con quórum, en Aurora PostgreSQL, pero no tiene App Servers en us-east: esa región solo guarda el primario, y el tráfico del banco entra por us-central (2 instancias) y us-west (3). Sin escritores en el lado del primario, una partición allí no tiene a nadie a quien frenar, así que le basta una tarjeta de etcd sin unir en cada una de las otras dos regiones. Es una concesión: desaparece una región entera de cómputo, y el bloqueo ya no representa la mayoría de nada.

## Por qué falla el primer intento

Un primer intento habitual es el diseño multirregión de "Sobrevivir a la caída de una región": las mismas tres regiones detrás de Route 53, cada una con un ALB, una Go Ledger API de 3 instancias y un miembro de PostgreSQL, con réplicas asíncronas y cada propiedad de la base de datos en su valor por defecto. Cuesta unos 1506 $ al mes, y en un día normal es más rápido que la referencia: un p95 de unos 161 ms, porque ningún commit espera a otra región.

"Se apaga la región del primario" lo rompe en lo único que un banco no puede aceptar. La réplica de us-central se promueve a los 30 segundos y el banco vuelve, con alrededor de un 8,1 % de errores, dentro del 10 % de la prueba. Pero unos 28 apuntes que us-east había confirmado aún iban de camino a las réplicas cuando murió. Se pierden: a los clientes se les dijo «hecho», y el nuevo primario no tiene constancia de ellos.

La partición también lo rompe: el primario está vivo pero fuera de alcance, no se promueve nada, y ningún apunte sale bien durante 30 segundos. Falla alrededor del 10,6 % de las peticiones.

La idea es esta: una réplica en otra región hace que el banco esté disponible tras un desastre, no que sea duradero a través de él. La durabilidad necesita que el commit espere a otra región, y sobrevivir a cualquier región necesita tres y una mayoría. Decidir quién puede escribir durante una partición también necesita una mayoría, mediante un bloqueo con quórum, para que el lado aislado no pueda llevar un libro mayor propio.

## Lo que el simulador deja fuera

El simulador cuenta los apuntes perdidos en la conmutación; un banco real solo los encuentra al conciliar. No devuelve el primario a su sitio tras un fallo, y no se simula que la región del primario antiguo vuelva y se ponga al día. Las bases de datos con quórum reales (Spanner, CockroachDB, o PostgreSQL con réplicas síncronas) difieren en cómo eligen un nuevo primario; aquí ese papel lo hace etcd. Los datos enviados entre regiones no se facturan. Las sagas y retenciones entre cuentas, y la contabilidad de los propios apuntes, no forman parte del modelo.

## Para probar

- Vuelve a poner "El commit espera a" en "Ninguno" en las tres tarjetas de PostgreSQL y ejecuta "Se apaga la región del primario". Cuenta los apuntes perdidos.
- Borra us-west y ejecuta la misma prueba: al miembro que sobrevive no le queda nadie que confirme sus commits.
- Quita las tarjetas de etcd de la referencia y ejecuta la prueba de la partición. Cuenta los conflictos.
