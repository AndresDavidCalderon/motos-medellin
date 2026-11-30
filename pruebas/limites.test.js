const test = require("node:test");
const assert = require("node:assert/strict");
const limites = require("../api/limites.js");

async function pedir(fetchFalso) {
  const original = global.fetch;
  global.fetch = fetchFalso;
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(c) { this.cuerpo = c; } };
  try { await limites({ method: "GET" }, res); } finally { global.fetch = original; }
  return res;
}
const zona = (codigo) => ({ type: "Feature", properties: { codigo, nombre: "x" }, geometry: { type: "Polygon", coordinates: [] } });
const con = (features) => async () => ({ ok: true, json: async () => ({ type: "FeatureCollection", features }) });
const comunas = Array.from({ length: 16 }, (_, i) => zona(String(i + 1).padStart(2, "0")));
const caida = async () => { throw new Error("sin red"); };

test("normaliza el código y descarta zonas desconocidas", async () => {
  limites.olvidarCache();
  const res = await pedir(con([...comunas, zona("50"), zona("SN01")]));
  const geo = JSON.parse(res.cuerpo);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(geo.features.map((f) => f.properties.comuna).slice(-2), [16, 50]);
});

for (const [caso, falso] of [
  ["sin red", caida],
  ["error de ArcGIS", async () => ({ ok: true, json: async () => ({ error: { message: "x" } }) })],
  ["faltan comunas", con(comunas.slice(0, 3))],
  ["respuesta demasiado pesada", con([...comunas, { ...zona("50"),
    geometry: { type: "Polygon", coordinates: [new Array(200000).fill([-75.12345, 6.12345])] } }])],
]) {
  test(`responde 502 sin guardar en caché (${caso})`, async () => {
    limites.olvidarCache();
    const res = await pedir(falso);
    assert.equal(res.statusCode, 502);
    assert.equal(res.headers["Cache-Control"], "no-store");
  });
}

test("la copia de respaldo trae las 16 comunas y los 5 corregimientos", () => {
  const ruta = require("node:path").join(__dirname, "../public/comunas.geojson");
  const geo = JSON.parse(require("node:fs").readFileSync(ruta, "utf-8"));
  assert.deepEqual(geo.features.map((f) => f.properties.comuna),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 50, 60, 70, 80, 90]);
});
