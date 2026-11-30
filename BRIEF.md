# BRIEF: Motos en Medellín, las horas que más pesan (26 nov 2026)

## Problema
Entre los incidentes con moto que dejan heridos o muertos, ¿cuándo y dónde se concentran, y cuándo son más graves?

## Usuario y decisión
Motociclistas y equipos de seguridad vial: a qué horas extremar el cuidado o enfocar campañas y controles.

## Hallazgo (2015 a agosto de 2021)
De cada 1.000 incidentes con víctimas, **14,2 tuvieron muertos entre las 00:00 y las 04:59**, frente a **4,3 entre las 05:00 y las 21:59**: 3,3 veces más. El volumen, en cambio, se concentra en las horas de desplazamiento al trabajo y de regreso.

## Funcionalidades
1. **Cuándo:** mapa de calor de día por hora, con filtro de comuna.
2. **Qué tan grave:** muertos por cada 1.000 incidentes con víctimas, por hora (toda la ciudad).
3. **Antes de salir:** comuna, día y hora, comparados con el promedio de esa comuna.

4. **Mapa interactivo** (agregado el 26 nov a pedido del equipo): comunas coloreadas por cantidad en cada franja o por proporción con muertos. Los límites salen del servidor de mapas de la Alcaldía (`/api/limites`).

## Pantallas y datos
| Pantalla | Archivo |
|---|---|
| Inicio con el hallazgo | `resumen.json`, `horas.json` |
| Cuándo | `ciudad_dia_hora.json`, `comuna_dia_hora.json` |
| Comunas (ranking; mapa si hay límites) | `comunas.json` |
| Antes de salir | `comuna_dia_hora.json` |
| Acerca de | `resumen.json`, `anual.json` |

## Plan técnico (aprobado el 26 nov)
- Página estática (HTML, CSS y JavaScript, sin dependencias) en Vercel.
- Una función de servidor `/api/datos` que entrega los agregados con caché, consulta la fecha de actualización de la fuente y sigue respondiendo con la copia JSON si la fuente falla.
- Sin Supabase ni llaves.

## Limitaciones que la app debe decir
- Son datos históricos: el último registro es del 31 de agosto de 2021. 2021 está incompleto y 2020 tuvo pandemia.
- Cuenta incidentes, no víctimas. "Con muertos" no dice quién murió.
- Que el conjunto es solo de motos se toma de su nombre; no hay columna que lo confirme.
- Un conteo alto no es un riesgo alto: no se sabe cuántas motos circulan a cada hora o en cada zona.
- De madrugada hay pocos casos, y si los incidentes leves se reportan menos, la proporción de fatales sube.

## Versión 2
Datos más recientes, mapa por comuna, tasas por flujo vehicular, cruce con lluvia.

## Roles (completar)
Datos ___ · Producto ___ · Front ___ · Back ___ · Pitch y QA ___
