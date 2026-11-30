// GET /api/datos: entrega los agregados y consulta si la fuente cambió.
// Si la fuente no responde, la app sigue funcionando con la copia de /data.
const resumen = require("../data/resumen.json");
const horas = require("../data/horas.json");
const ciudadFilas = require("../data/ciudad_dia_hora.json");
const celdas = require("../data/comuna_dia_hora.json");
const comunas = require("../data/comunas.json");
const franjas = require("../data/comuna_franja.json");

const CATALOGO = "https://api.us.socrata.com/api/catalog/v1?ids=6v9g-zujz";
// Fecha de actualización que mostraba el catálogo cuando se hizo la copia (26 nov 2026).
const VERSION_COPIA = "2025-08-05";
const ESPERA_MS = 3000;
const CACHE_OK_MS = 10 * 60 * 1000;
const CACHE_FALLO_MS = 60 * 1000;

// 7 días x 24 horas en una sola lista: posición = dia * 24 + hora
function matriz(filas) {
  const m = new Array(168).fill(0);
  for (const f of filas) m[f.dia * 24 + f.hora] = f.con_victimas;
  return m;
}

const agregados = {
  resumen,
  horas,
  ciudad: matriz(ciudadFilas),
  comunas: comunas.map((c) => ({
    ...c,
    celdas: matriz(celdas.filter((f) => f.comuna === c.comuna)),
    franjas: franjas.filter((f) => f.comuna === c.comuna)
      .sort((a, b) => a.franja - b.franja).map((f) => f.con_victimas),
  })),
};

let memoria = null; // { hasta, fuente }

async function consultarFuente() {
  const consultada = new Date().toISOString();
  try {
    const r = await fetch(CATALOGO, { signal: AbortSignal.timeout(ESPERA_MS) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const fecha = (await r.json())?.results?.[0]?.resource?.data_updated_at;
    if (typeof fecha !== "string") throw new Error("Respuesta sin data_updated_at");
    const actualizada = fecha.slice(0, 10);
    return { disponible: true, actualizada, cambio: actualizada > VERSION_COPIA, consultada };
  } catch (error) {
    console.warn("Fuente no disponible:", error.message);
    return { disponible: false, actualizada: VERSION_COPIA, cambio: false, consultada };
  }
}

module.exports = async function datos(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    return res.end();
  }
  if (!memoria || Date.now() > memoria.hasta) {
    const fuente = await consultarFuente();
    memoria = { fuente, hasta: Date.now() + (fuente.disponible ? CACHE_OK_MS : CACHE_FALLO_MS) };
  }
  const segundos = memoria.fuente.disponible ? 600 : 60;
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", `public, s-maxage=${segundos}, stale-while-revalidate=86400`);
  res.end(JSON.stringify({ fuente: memoria.fuente, ...agregados }));
};

// Solo para las pruebas
module.exports.olvidarCache = () => { memoria = null; };
