const test = require("node:test");
const assert = require("node:assert/strict");
const datos = require("../api/datos.js");

async function pedir(fetchFalso, method = "GET") {
  const original = global.fetch;
  global.fetch = fetchFalso;
  datos.olvidarCache();
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(c) { this.cuerpo = c; } };
  try { await datos({ method }, res); } finally { global.fetch = original; }
  return res;
}
const respuesta = (fecha) => async () => ({ ok: true, json: async () => ({ results: [{ resource: { data_updated_at: fecha } }] }) });
const caida = async () => { throw new Error("sin red"); };

test("fuente disponible y sin cambios", async () => {
  const res = await pedir(respuesta("2025-08-05T15:52:56.000Z"));
  const { fuente } = JSON.parse(res.cuerpo);
  assert.equal(res.statusCode, 200);
  assert.equal(fuente.disponible, true);
  assert.equal(fuente.cambio, false);
  assert.match(res.headers["Cache-Control"], /s-maxage=600/);
});

test("avisa si la fuente cambió", async () => {
  const res = await pedir(respuesta("2027-01-01T00:00:00.000Z"));
  assert.equal(JSON.parse(res.cuerpo).fuente.cambio, true);
});

for (const [caso, falso] of [
  ["sin red", caida],
  ["error HTTP", async () => ({ ok: false, status: 503 })],
  ["respuesta inesperada", async () => ({ ok: true, json: async () => ({}) })],
]) {
  test(`con la fuente caída (${caso}) entrega la copia`, async () => {
    const res = await pedir(falso);
    const cuerpo = JSON.parse(res.cuerpo);
    assert.equal(res.statusCode, 200);
    assert.equal(cuerpo.fuente.disponible, false);
    assert.equal(cuerpo.resumen.con_victimas, 137008);
  });
}

test("los totales cuadran y no hay celdas de 1 a 4", async () => {
  const c = JSON.parse((await pedir(caida)).cuerpo);
  const suma = (a) => a.reduce((x, y) => x + (y ?? 0), 0);
  assert.equal(suma(c.ciudad), c.resumen.con_victimas);
  assert.equal(suma(c.horas.map((h) => h.con_victimas)), c.resumen.con_victimas);
  assert.equal(suma(c.comunas.map((x) => x.con_victimas)), c.resumen.con_victimas);
  for (const comuna of c.comunas) {
    assert.equal(comuna.celdas.length, 168);
    assert.ok(comuna.celdas.every((v) => v === null || v === 0 || v >= 5), comuna.nombre);
    assert.ok(comuna.con_muertos === null || comuna.con_muertos === 0 || comuna.con_muertos >= 5);
  }
});

test("solo acepta GET y HEAD", async () => {
  assert.equal((await pedir(caida, "POST")).statusCode, 405);
});

test("las franjas del mapa cuadran y no permiten deducir una celda oculta", async () => {
  const c = JSON.parse((await pedir(caida)).cuerpo);
  const inicios = c.resumen.inicio_franjas;
  const franjaDe = (h) => inicios.findLastIndex((i) => h >= i);
  const ocultas = (a) => a.filter((v) => v === null).length;
  for (const comuna of c.comunas) {
    assert.equal(comuna.franjas.length, inicios.length, comuna.nombre);
    assert.notEqual(ocultas(comuna.franjas), 1, comuna.nombre);
    assert.ok(comuna.franjas.every((v) => v === null || v === 0 || v >= 5));
    if (!ocultas(comuna.franjas)) assert.equal(comuna.franjas.reduce((a, b) => a + b, 0), comuna.con_victimas);
    comuna.franjas.forEach((_, f) => {
      const celdas = comuna.celdas.filter((_, i) => franjaDe(i % 24) === f);
      assert.notEqual(ocultas(celdas), 1, `${comuna.nombre}, franja ${f}`);
    });
    assert.notEqual(ocultas(comuna.celdas), 1, comuna.nombre);
  }
  for (let f = 0; f < inicios.length; f++) {
    assert.notEqual(ocultas(c.comunas.map((x) => x.franjas[f])), 1, `franja ${f}`);
  }
  for (let i = 0; i < 168; i++) {
    assert.notEqual(ocultas(c.comunas.map((x) => x.celdas[i])), 1, `celda ${i}`);
  }
});
