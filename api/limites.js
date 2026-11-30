// GET /api/limites: pide al servidor de mapas de la Alcaldía los límites de comunas
// y corregimientos, ya simplificados, y los entrega con caché.
const SERVICIO = "https://www.medellin.gov.co/servidormapas/rest/services/ServiciosCiudad/CartografiaBase/MapServer/11/query";
const CONSULTA = new URLSearchParams({
  where: "1=1",
  outFields: "codigo,nombre",
  outSR: "4326",             // longitud y latitud
  maxAllowableOffset: "0.0001", // simplifica los bordes (unos 11 m)
  geometryPrecision: "5",
  f: "geojson",
});
const ZONAS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 50, 60, 70, 80, 90];
const ESPERA_MS = 5000;
// Si el servicio no simplifica (la capa completa pesa unos 6 MB), se usa la copia local
const MAXIMO_BYTES = 1.5 * 1024 * 1024;
const CACHE_MS = 24 * 60 * 60 * 1000;

let memoria = null; // { hasta, cuerpo }

async function consultar() {
  const r = await fetch(`${SERVICIO}?${CONSULTA}`, { signal: AbortSignal.timeout(ESPERA_MS) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const geo = await r.json();
  // ArcGIS puede responder 200 con un objeto de error
  if (!Array.isArray(geo.features)) throw new Error(geo.error?.message || "Respuesta sin features");

  const features = [];
  for (const f of geo.features) {
    const comuna = Number.parseInt(f.properties?.codigo, 10);
    const tipo = f.geometry?.type;
    if (!ZONAS.includes(comuna) || (tipo !== "Polygon" && tipo !== "MultiPolygon")) continue;
    features.push({ type: "Feature", properties: { comuna }, geometry: f.geometry });
  }
  const presentes = new Set(features.map((f) => f.properties.comuna));
  const faltan = ZONAS.filter((z) => z <= 16 && !presentes.has(z));
  if (faltan.length) throw new Error(`Faltan las comunas ${faltan.join(", ")}`);
  const cuerpo = JSON.stringify({ type: "FeatureCollection", features });
  if (Buffer.byteLength(cuerpo) > MAXIMO_BYTES) throw new Error("La respuesta llegó sin simplificar");
  return cuerpo;
}

module.exports = async function limites(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    return res.end();
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (!memoria || Date.now() > memoria.hasta) {
    try {
      memoria = { cuerpo: await consultar(), hasta: Date.now() + CACHE_MS };
    } catch (error) {
      console.warn("Límites no disponibles:", error.message);
      // Si hubo una respuesta anterior, se sigue usando
      if (!memoria) {
        res.statusCode = 502;
        res.setHeader("Cache-Control", "no-store");
        return res.end(JSON.stringify({ error: "El servidor de mapas de la Alcaldía no respondió" }));
      }
    }
  }
  res.statusCode = 200;
  res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
  res.end(memoria.cuerpo);
};

// Solo para las pruebas
module.exports.olvidarCache = () => { memoria = null; };
