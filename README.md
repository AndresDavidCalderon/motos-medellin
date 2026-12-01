# Motos en Medellín

**Pregunta:** entre los incidentes con moto que dejan heridos o muertos, ¿cuándo y dónde se concentran, y cuándo son más graves?

## Fuente
- Alcaldía de Medellín, Secretaría de Movilidad: incidentes viales con motos, [datos.gov.co](https://www.datos.gov.co), conjunto "Incidentes Viales con Motos", identificador `6v9g-zujz`.
- Licencia: CC BY-SA 4.0.
- Registros: 1 de enero de 2015 a **31 de agosto de 2021** (fecha de corte).

## La app
URL pública: https://motos-medellin.vercel.app/

Muestra el hallazgo, un mapa interactivo por comuna (cantidad por franja horaria o proporción con muertos), un mapa de calor de día por hora, el ranking de comunas, la consulta "Antes de salir" y las fuentes con sus límites.

| Parte | Qué hace |
|---|---|
| `public/` | Página estática, sin dependencias |
| `api/datos.js` | Función de servidor: entrega los agregados, consulta el catálogo de la fuente (espera máxima de 3 s), guarda en caché 10 minutos y sigue funcionando con la copia si la fuente falla |
| `api/limites.js` | Función de servidor: límites de comunas para el mapa |
| `data/` | Agregados que genera el script |
| `pruebas/` | Pruebas de la función (fuente caída, totales, privacidad) |

La app **no descarga las filas en vivo**: usa la copia agregada. A la fuente solo le pregunta si cambió.

## Cómo correrla
Requiere Node 18 o superior. No hay que instalar paquetes.
```
npm test
node local.js        # abre http://localhost:3000
```

## Límites del mapa
`api/limites.js` los pide al servidor de mapas de la Alcaldía ([capa LimiteComunaCorregimiento](https://www.medellin.gov.co/servidormapas/rest/services/ServiciosCiudad/CartografiaBase/MapServer/11)), simplificados y con caché de un día.

**Licencia:** CC BY-SA según la [ficha del catálogo geográfico](https://www.medellin.gov.co/giscatalogacion/giscatalogacion/api/records/a8a2a1b1-4c8b-4e7a-aef0-28605e7df171) "Comunas y Corregimientos". La página de la capa del servidor de mapas no muestra licencia; se asume que es la misma información. Crédito: Distrito de Medellín (GeoMedellín), Departamento Administrativo de Planeación.

**Copia de respaldo:** `public/comunas.geojson`, generada con `scripts/preparar_mapa.py` a partir de la consulta a la capa 11 descargada el 26 de noviembre de 2026 (de 5,9 MB a 96 KB). La app la usa si la consulta en vivo falla. Se conservan las 16 comunas y los 5 corregimientos; se descartan `SN01` y `SN02`, que no tienen nombre.

Para regenerarla, guardar el resultado de esta consulta y ejecutar `python3 scripts/preparar_mapa.py archivo.geojson`:

```
https://www.medellin.gov.co/servidormapas/rest/services/ServiciosCiudad/CartografiaBase/MapServer/11/query?where=1%3D1&outFields=codigo,nombre&outSR=4326&f=geojson
```

## Cómo desplegarla
```
git init && git add . && git commit -m "MVP motos Medellín"
gh repo create motos-medellin --public --source=. --push
npx vercel --prod
```
En Vercel: preset "Other", sin comando de compilación. No hay variables de entorno.

## Cómo correr la limpieza
```
pip install pandas
python3 scripts/limpiar.py ruta/al/incidentes_viales_motos.csv data
```

## Qué se limpió
| Problema | Regla |
|---|---|
| Secuencias escritas como texto (`\r`, `\xD1`, `\xF3`) | Se convierten o eliminan |
| Fechas `dd/mm/aaaa` y `dd/mm/aa` | Se unifican |
| 52.726 filas repetidas (23,6 % del archivo), ocultas por el formato de fecha | Se eliminan las idénticas tras unificar |
| Nombres de zona inconsistentes | 16 comunas, 5 corregimientos y "Sin comuna identificada" |
| Radicado y dirección | No se publican |
| Conteos de 1 a 4 | Se ocultan (`null`), con supresión complementaria |

Quedan 8 radicados que aparecen dos veces con fecha u hora distinta. No se eliminan porque no se sabe cuál registro es el correcto.

## Diccionario de columnas
| Columna original | Contenido | Uso |
|---|---|---|
| NRO_RADICADO | Identificador del caso | Solo para revisar repetidos |
| AÑO_INCIDENTE | Año | Control |
| FECHA_INCIDENTE | Fecha | Año y día de la semana |
| HORA_INCIDENTE | Hora | Hora (0 a 23) |
| CLASE_INCIDENTE | Choque, atropello, caída, volcamiento, etc. (4 vacíos) | No se usa aún |
| GRAVEDAD_INCIDENTE | HERIDO, MUERTO, SOLO DAÑOS | Filtro y gravedad |
| DIRECCION | Dirección (3 vacías; hay valores "999") | Se descarta |
| ZONA | Comuna, corregimiento u otro texto | Comuna |
| Diseño Vía | Tramo, intersección, glorieta, etc. | No se usa aún |

## Cifras clave
| Cifra | Valor |
|---|---|
| Incidentes sin repetidos | 170.713 |
| Con víctimas (heridos o muertos) | 137.008 |
| Con muertos | 683 |
| Con muertos por cada 1.000 con víctimas, 00:00 a 04:59 | 14,2 |
| Lo mismo, 05:00 a 21:59 | 4,3 |
| La Candelaria, incidentes con víctimas | 19.914 |

Todas salen de `scripts/limpiar.py` (`data/resumen.json`, `data/comunas.json`).

## Cómo se usó la IA
Claude (Anthropic) perfiló el CSV, propuso las reglas de limpieza, escribió el script, la app y las pruebas, y redactó los borradores del brief, este README y el guion. El equipo eligió el tema y aprobó hacer la app sin Next.js.

Tras un producto inicial, se pidió un mapa interactivo con los filtros especificos para informar al motociclista.
Tras una evalaución, el equipo pidió un mejor manejo de los datos faltantes.

## Integrantes
1. Juanita Valentina Rosero Rosero
2. Andres David Calderon Jimenez
3. Andrea Merino Mesa
4. Elver Noé Tunubala
5. Santiago Jiménez 



## Video
[En youtube](https://youtu.be/OC1NPp7GyYk?si=xTivlJ4LqrgwFek4) (guion en `GUION.md`)
