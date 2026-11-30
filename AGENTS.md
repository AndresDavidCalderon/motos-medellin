# Reglas del proyecto

Contexto: reto "De los datos abiertos al MVP con IA". Leer `BRIEF.md` antes de cualquier cambio. Entrega: miércoles 2 de diciembre de 2026 (URL en Vercel, repositorio con README, video de 2 minutos, nombres de los 5 integrantes).

## Stack
- Página estática en `public/` (HTML, CSS y JavaScript sin dependencias) y una función de servidor en `api/datos.js`, desplegadas en Vercel.
- Probar con `npm test` y `node local.js` antes de cada commit.
- Script de limpieza reproducible en Python (`scripts/`), salida en JSON agregado (`data/`).
- Sin base de datos ni llaves por ahora.

## Datos
- Ninguna cifra inventada: todo número sale del script o de una función verificable.
- La API de la fuente se consume desde el servidor (route handler), con caché y copia de respaldo en JSON.
- Solo agregados; conteos de 1 a 4 suprimidos, también en totales que permitan deducirlos (Ley 1581 de 2012).
- Citar fuente, licencia (CC BY-SA 4.0) y fecha de corte.

## Forma de trabajo
- Mostrar el plan y esperar aprobación antes de escribir código.
- Llaves en variables de entorno; nunca en GitHub.
- Probar en celular, en computador y con la fuente caída.
- Commit cada vez que algo funcione.

## Rúbrica
Uso del dato 25 % · Producto 25 % · Hallazgo 20 % · Calidad técnica 15 % · Video y README 15 %.
El README debe decir: pregunta, fuentes, licencias, fecha de corte, cómo correrlo y cómo se usó la IA.
