# Goal Zero Yeti

Siga sus estaciones de energía **Goal Zero Yeti** en Gladys a través de su
Wi-Fi local: nivel de batería, energía restante, potencias de entrada y
salida, tiempo hasta vacío o lleno, temperatura y el estado de los puertos
**USB, 12 V y AC**. Con la opción «Permitir el control de los puertos»,
Gladys también puede encender y apagar los puertos, desde el panel o en
escenas.

La integración habla directamente con el Yeti en su red, como Home
Assistant: sin cuenta Goal Zero, sin nube.

> **Desarrollada sin el hardware**: se basa en respuestas reales del Yeti
> publicadas por la integración `goalzero` de Home Assistant y por Nicholas
> Andre. Sus comentarios son bienvenidos. Integración independiente.
> Sin relación con Goal Zero.

## Resumen

- Un dispositivo Gladys por Yeti, identificado por su dirección MAC: cambiar
  su dirección IP en la configuración conserva el dispositivo y su historial.
- Los valores se leen cada 30 segundos, y solo los que cambian se envían a
  Gladys.
- Un widget del panel muestra la batería, las potencias, el tiempo restante
  y, si está permitido, un botón por puerto.
- Dos disparadores de escena (batería baja, carga completa) y una acción de
  escena (conmutar varios puertos a la vez).

## Requisitos

- Gladys **5.1.0** o posterior.
- Un Yeti con Wi-Fi: Yeti Lithium **1400** y **3000** con el módulo Wi-Fi,
  serie **X** (1500X, 3000X, 6000X). Los Yeti **300, 500 y 700** y el Yeti
  **PRO** usan otro protocolo y no son compatibles.
- El Yeti conectado a su Wi-Fi con la aplicación Goal Zero, en la misma red
  que Gladys. Asígnele una **dirección IP fija** en su router (reserva DHCP).

## Configuración

1. Instale la integración desde **Integraciones → Instalar desde GitHub** con
   la dirección `https://github.com/guim31/gladys-goalzero`.
2. En la configuración, introduzca la **dirección IP** del Yeti (por ejemplo
   `192.168.1.50`). Varios Yeti: separe las direcciones con comas.
3. Elija el **idioma de los nombres** de las funciones (francés por
   defecto).
4. Active **Permitir el control de los puertos** solo si Gladys debe
   conmutar los puertos. Tenga cuidado con lo que está conectado: una nevera
   o un aparato médico no debe ser cortado por una escena.
5. Pulse **Probar la conexión** y luego añada el Yeti desde la pestaña
   **Descubrimiento**.

## Dispositivos

| Función                    | Tipo Gladys                     | Nota                                          |
| -------------------------- | ------------------------------- | --------------------------------------------- |
| Nivel de batería           | Almacenamiento de batería, %    | limitado a 100 %                              |
| Energía restante           | Almacenamiento de batería, Wh   | energía que queda en la batería               |
| Potencia de entrada        | Potencia, W                     | paneles solares, cargador de red, coche       |
| Potencia de salida         | Potencia, W                     | todo lo que está conectado                    |
| Tiempo hasta vacío o lleno | Duración, minutos               | hasta lleno al cargar, hasta vacío si no      |
| Temperatura                | Temperatura del dispositivo, °C |                                               |
| Cargando                   | Batería cargando                |                                               |
| Entrada detectada          | Entrada                         | solo firmwares recientes                      |
| Puertos USB, 12 V, AC      | Interruptor                     | requiere «Permitir el control de los puertos» |

El tiempo hasta vacío o lleno no tiene valor mientras no circula nada (el
Yeti devuelve -1).

## Widget

El widget **Goal Zero Yeti** muestra un Yeti: indicador de batería,
potencias de entrada y salida, luego el estado (cargando o con batería), el
tiempo restante, la energía restante y la temperatura. Si el control de los
puertos está permitido y el Yeti está añadido a Gladys, un botón por puerto
lo conmuta: un círculo marcado significa encendido. Dos ajustes ocultan los
detalles o los botones de los puertos.

## Disparadores y acciones de escena

- **Batería del Yeti baja**: la batería bajó a un umbral (5 a 50 %). Una vez
  por descarga: de nuevo solo después de volver a subir 5 puntos por encima.
  Información transmitida: nombre del Yeti, nivel de batería, umbral
  alcanzado.
- **Carga del Yeti completa**: la batería llegó al 100 %, o la carga se
  detuvo al 99 % con la entrada aún conectada. Una vez por carga, de nuevo
  después de bajar del 95 %. Información transmitida: nombre del Yeti, nivel
  de batería, energía restante.
- **Conmutar los puertos del Yeti** (acción): USB, 12 V y AC encendidos o
  apagados en una sola orden; un puerto vacío se queda como está. Requiere
  «Permitir el control de los puertos».

Para otros umbrales, use el disparador «Cambio de estado de un dispositivo»
de Gladys sobre la función _Nivel de batería_.

## Ejemplos de escenas

- **Corte de luz**: «Batería del Yeti baja» al 20 % → notificación «Yeti al
  {{triggerEvent.data.battery_level}} %, apague lo que pueda esperar».
- **Proteger la batería**: «Batería del Yeti baja» al 10 % → «Conmutar los
  puertos del Yeti», AC apagado.
- **Carga solar terminada**: «Carga del Yeti completa» → notificación, luego
  encender la toma AC que alimenta el calentador de agua.
- **Por la noche**: a las 23 h → «Conmutar los puertos del Yeti», USB y 12 V
  apagados.

## Solución de problemas

- **«Ningún Yeti responde»**: compruebe que el Yeti está encendido,
  conectado al Wi-Fi (icono Wi-Fi en su pantalla) y en esa dirección; abra
  `http://<dirección>/state` en un navegador de la misma red: debe mostrar
  JSON. La integración lo vuelve a intentar cada 30 segundos.
- **La dirección IP cambió**: introduzca la nueva; el dispositivo sigue
  siendo el mismo.
- **Orden de puerto rechazada**: active «Permitir el control de los puertos»
  en la configuración.
- **Un puerto vuelve a su estado anterior**: el Yeti lo rechaza (batería
  vacía, inversor AC sobrecargado); la orden falla y el estado mostrado es el que da el Yeti.
- Registros detallados: variable `LOG_LEVEL=debug` del contenedor.

## Limitaciones

- **Desarrollada sin el hardware**: probada con respuestas reales publicadas
  por Home Assistant y Nicholas Andre, no con un Yeti. Sus comentarios son
  bienvenidos.
- La API local del Yeti no está documentada por Goal Zero: una actualización
  del firmware puede cambiarla. No tiene contraseña: cualquiera en su red
  puede leer y conmutar los puertos, con o sin Gladys.
- Una petición a la vez por Yeti, cada 30 segundos, como Home Assistant: el
  pequeño módulo Wi-Fi del Yeti no admite más.
- Sin descubrimiento automático en la red: la dirección se introduce a mano.

## Créditos

- El formato de las peticiones procede de la biblioteca
  [`goalzero`](https://github.com/tkdrob/goalzero) de Robert Hillis (MIT) y
  de la integración `goalzero` de Home Assistant (Apache-2.0), cuyas
  respuestas de prueba se reutilizan en las pruebas.
- Descripción de la API por [Nicholas Andre](https://blog.nicholasandre.com/goal-zero-yeti-local-wifi-rest-api/).
- Goal Zero y Yeti son marcas de su propietario.
  Sin relación con Goal Zero.
