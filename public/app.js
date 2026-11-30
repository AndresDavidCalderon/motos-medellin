"use strict";
const $ = (id) => document.getElementById(id);
const num = (n, dec = 0) => n.toLocaleString("es-CO", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: "always" });
const franja = (h) => `${String(h).padStart(2, "0")}:00 a ${String(h).padStart(2, "0")}:59`;
const fechaLarga = (iso) => new Date(`${iso}T12:00:00-05:00`).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Con menos de 5 casos por franja en promedio no se comparan franjas entre sí
const MINIMO_PROMEDIO = 5;
const pocosCasos = (zona) => zona.comuna !== "ciudad" && zona.con_victimas / 168 < MINIMO_PROMEDIO;

function crear(etiqueta, texto, atributos = {}) {
  const e = document.createElement(etiqueta);
  if (texto !== undefined && texto !== null) e.textContent = texto;
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

function tabla(encabezados, filas) {
  const t = crear("table");
  const cabeza = t.createTHead().insertRow();
  encabezados.forEach((x) => cabeza.append(crear("th", x, { scope: "col" })));
  const cuerpo = t.createTBody();
  filas.forEach((f) => {
    const fila = cuerpo.insertRow();
    f.forEach((x, i) => fila.append(crear(i ? "td" : "th", x)));
  });
  return t;
}

function marcar(contenedor, boton) {
  contenedor.querySelectorAll('[aria-pressed="true"]').forEach((b) => b.setAttribute("aria-pressed", "false"));
  boton.setAttribute("aria-pressed", "true");
}

function pintarHallazgo({ resumen: r, horas }) {
  const noche = r.muertos_por_1000_de_00_a_05;
  const resto = r.muertos_por_1000_de_05_a_22;
  $("texto-hallazgo").textContent =
    `Entre las 00:00 y las 04:59, ${num(noche, 1)} de cada 1.000 incidentes con víctimas tuvieron muertos. ` +
    `Entre las 05:00 y las 21:59 fueron ${num(resto, 1)}. Es ${num(noche / resto, 1)} veces más.`;

  const maximo = Math.max(...horas.map((h) => h.muertos_por_1000));
  const leer = (h) => {
    $("lectura-horas").textContent =
      `${franja(h.hora)}: ${num(h.muertos_por_1000, 1)} por cada 1.000 ` +
      `(${num(h.con_muertos)} con muertos de ${num(h.con_victimas)} con víctimas).`;
  };
  horas.forEach((h) => {
    const b = crear("button", null, {
      type: "button", "aria-pressed": "false",
      "aria-label": `${franja(h.hora)}: ${num(h.muertos_por_1000, 1)} por cada 1.000`,
    });
    if (h.hora < 5) b.className = "noche";
    const barra = crear("span");
    barra.style.height = `${(h.muertos_por_1000 / maximo) * 100}%`;
    b.append(barra);
    const elegir = () => { marcar($("reloj"), b); leer(h); };
    b.addEventListener("click", elegir);
    b.addEventListener("pointerenter", elegir);
    b.addEventListener("focus", elegir);
    $("reloj").append(b);
    if (h.muertos_por_1000 === maximo) elegir();
  });

  const pico = horas.reduce((a, b) => (b.con_victimas > a.con_victimas ? b : a));
  $("texto-volumen").textContent =
    `En cantidad ocurre lo contrario: la hora con más incidentes con víctimas es de ${franja(pico.hora)} ` +
    `(${num(pico.con_victimas)} entre 2015 y agosto de 2021).`;

  const razones = r.madrugada_por_anio.map((a) => a.de_00_a_05 / a.resto_del_dia);
  if (Math.min(...razones) >= 2) {
    $("texto-anios").textContent =
      `El patrón se repite: en cada uno de los ${razones.length} años, la proporción de madrugada fue ` +
      `al menos el doble que la del resto del día.`;
  }
  $("tabla-horas").append(tabla(
    ["Hora", "Con víctimas", "Con muertos", "Por 1.000"],
    horas.map((h) => [`${h.hora} h`, num(h.con_victimas), num(h.con_muertos), num(h.muertos_por_1000, 1)])));
}

function zonas(datos) {
  const conComuna = datos.comunas.filter((c) => c.comuna !== 0).sort((a, b) => a.comuna - b.comuna);
  return [{ comuna: "ciudad", nombre: "Toda la ciudad", celdas: datos.ciudad }, ...conComuna];
}

function llenar(select, opciones) {
  opciones.forEach(([valor, texto]) => select.append(crear("option", texto, { value: valor })));
}

function pintarCalor(datos) {
  const dias = datos.resumen.dias;
  const lista = zonas(datos);
  const select = $("zona-calor");
  llenar(select, lista.map((z) => [z.comuna, z.nombre]));

  const dibujar = () => {
    const zona = lista.find((z) => String(z.comuna) === select.value);
    const maximo = Math.max(1, ...zona.celdas.filter((v) => v !== null));
    const calor = $("calor");
    calor.replaceChildren(crear("span"));
    dias.forEach((d) => calor.append(crear("b", mayus(d.slice(0, 3)), { title: d })));
    const dicho = (d, h, v) => v === null
      ? `${mayus(dias[d])}, ${franja(h)}: No hay datos.`
      : `${mayus(dias[d])}, ${franja(h)}: ${num(v)} incidentes con víctimas.`;
    for (let h = 0; h < 24; h++) {
      calor.append(crear("b", `${h} h`));
      for (let d = 0; d < 7; d++) {
        const v = zona.celdas[d * 24 + h];
        const b = crear("button", null, { type: "button", tabindex: "-1", "aria-pressed": "false", "aria-label": dicho(d, h, v), title: dicho(d, h, v) });
        if (v === null) b.className = "oculta";
        else b.style.background = `var(--c${v === 0 ? 0 : Math.ceil((v / maximo) * 6)})`;
        b.addEventListener("click", () => { marcar(calor, b); $("lectura-calor").textContent = dicho(d, h, v); });
        calor.append(b);
      }
    }
    const visibles = zona.celdas.map((v, i) => [v ?? -1, i]).sort((a, b) => b[0] - a[0]);
    const [valor, i] = visibles[0];
    $("lectura-calor").textContent = pocosCasos(zona)
      ? `${zona.nombre} suma ${num(zona.con_victimas)} incidentes con víctimas en todo el periodo: son muy pocos para comparar franjas.`
      : `Franja con más casos: ${dicho(Math.floor(i / 24), i % 24, valor)}`;
    $("tabla-calor").replaceChildren(tabla(
      ["Hora", ...dias.map(mayus)],
      Array.from({ length: 24 }, (_, h) => [`${h} h`, ...dias.map((_, d) => {
        const v = zona.celdas[d * 24 + h];
        return v === null ? "No hay datos" : num(v);
      })])));
  };
  select.addEventListener("change", dibujar);
  dibujar();
}

function pintarRanking({ comunas }) {
  const lista = comunas.filter((c) => c.comuna !== 0).sort((a, b) => b.con_victimas - a.con_victimas);
  const maximo = lista[0].con_victimas;
  lista.forEach((c) => {
    const li = crear("li");
    const fila = crear("div", null, { class: "fila" });
    fila.append(crear("span", c.nombre), crear("span", num(c.con_victimas)));
    const barra = crear("div", null, { class: "barra" });
    barra.style.width = `${(c.con_victimas / maximo) * 100}%`;
    li.append(fila, barra, crear("small", c.con_muertos === null ? "Con muertos: No hay datos" : `Con muertos: ${num(c.con_muertos)}`));
    $("ranking").append(li);
  });
  const sin = comunas.find((c) => c.comuna === 0);
  if (sin) $("sin-comuna").textContent = `Además, ${num(sin.con_victimas)} incidentes con víctimas no tienen una comuna identificable en la fuente.`;
}

function pintarConsulta(datos) {
  const { resumen: r, horas } = datos;
  const lista = zonas(datos);
  llenar($("c-zona"), lista.map((z) => [z.comuna, z.nombre]));
  llenar($("c-dia"), r.dias.map((d, i) => [i, mayus(d)]));
  llenar($("c-hora"), horas.map((h) => [h.hora, franja(h.hora)]));

  // Arranca en el día y la hora actuales de Medellín
  const ahora = new Date(Date.now() - 5 * 3600 * 1000);
  $("c-dia").value = (ahora.getUTCDay() + 6) % 7;
  $("c-hora").value = ahora.getUTCHours();

  const responder = () => {
    const zona = lista.find((z) => String(z.comuna) === $("c-zona").value);
    const d = Number($("c-dia").value);
    const h = Number($("c-hora").value);
    const v = zona.celdas[d * 24 + h];
    const total = zona.comuna === "ciudad"
      ? zona.celdas.reduce((a, b) => a + b, 0)
      : zona.con_victimas;
    const promedio = total / 168;
    const lugar = zona.comuna === "ciudad" ? "toda la ciudad" : zona.nombre;
    $("r-conteo").textContent = v === null
      ? `${mayus(lugar)}, ${r.dias[d]} de ${franja(h)}: No hay datos.`
      : `${mayus(lugar)}, ${r.dias[d]} de ${franja(h)}: ${num(v)} incidentes con víctimas entre 2015 y agosto de 2021.`;
    $("r-comparacion").textContent = pocosCasos(zona)
      ? `${zona.nombre} tiene muy pocos casos en total para comparar franjas.`
      : v === null ? "" :
      `Una franja promedio de ${lugar} tiene ${num(promedio, 1)}. Esta tiene ${num(v / promedio, 1)} veces ese promedio.`;
    $("r-gravedad").textContent =
      `Gravedad a esa hora en toda la ciudad y todos los días: ${num(horas[h].muertos_por_1000, 1)} de cada 1.000 incidentes con víctimas tuvieron muertos.`;
  };
  $("consulta").addEventListener("change", responder);
  $("consulta").addEventListener("submit", (e) => e.preventDefault());
  responder();
}

function pintarFuentes({ resumen: r, fuente }) {
  $("texto-corte").textContent =
    `Datos históricos: del ${fechaLarga(r.primer_registro)} al ${fechaLarga(r.fecha_de_corte)} (fecha de corte). No son información en vivo.`;
  $("texto-fuente").textContent = !fuente.disponible
    ? "El catálogo de la fuente no respondió en este momento. Se muestra la copia guardada, con las mismas cifras."
    : fuente.cambio
      ? `La fuente publicó cambios el ${fechaLarga(fuente.actualizada)}. Esta copia todavía no los incluye.`
      : `Catálogo consultado: la fuente no registra cambios desde el ${fechaLarga(fuente.actualizada)}.`;
  $("texto-limpieza").textContent =
    `El archivo traía ${num(r.filas_originales)} filas. Al unificar dos formatos de fecha aparecieron ${num(r.filas_duplicadas)} repetidas, ` +
    `que se eliminaron. Quedan ${num(r.incidentes)} incidentes: ${num(r.con_victimas)} con víctimas y, de ellos, ${num(r.con_muertos)} con muertos.`;
}

async function iniciar() {
  $("estado").textContent = "Cargando datos…";
  $("reintentar").hidden = true;
  try {
    const respuesta = await fetch("/api/datos", { signal: AbortSignal.timeout(10000) });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const datos = await respuesta.json();
    $("contenido").hidden = false;
    $("estado").textContent = "";
    pintarHallazgo(datos);
    pintarCalor(datos);
    pintarMapa(datos).catch((error) => {
      console.error(error);
      $("mapa-aviso").textContent = "No se pudo dibujar el mapa. Las cifras por comuna están en la sección Comunas.";
    });
    pintarRanking(datos);
    pintarConsulta(datos);
    pintarFuentes(datos);
  } catch (error) {
    console.error(error);
    $("contenido").hidden = true;
    $("estado").textContent = "No se pudieron cargar los datos. Revise su conexión y vuelva a cargar la página.";
    $("reintentar").hidden = false;
  }
}

$("reintentar").addEventListener("click", () => location.reload());
iniciar();
