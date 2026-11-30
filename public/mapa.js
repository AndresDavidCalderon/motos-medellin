"use strict";
// Mapa por comuna en SVG, sin librerías ni teselas.
// Pide los límites a /api/limites y, si falla, usa public/comunas.geojson
// (copia opcional que genera scripts/preparar_mapa.py).
const MINIMO_MUERTOS = 10; // con menos casos la proporción cambia demasiado

async function pedirLimites() {
  for (const ruta of ["/api/limites", "comunas.geojson"]) {
    try {
      const respuesta = await fetch(ruta, { signal: AbortSignal.timeout(12000) });
      if (respuesta.ok) return await respuesta.json();
    } catch (error) {
      console.warn(ruta, error.message);
    }
  }
  return null;
}

async function pintarMapa(datos) {
  const geo = await pedirLimites();
  if (!geo) {
    $("mapa-aviso").textContent = "El mapa no está disponible en este momento. Las cifras por comuna están en la sección Comunas.";
    return;
  }

  const porNumero = new Map(datos.comunas.map((c) => [c.comuna, c]));
  const zonas = geo.features
    .map((f) => ({
      info: porNumero.get(f.properties.comuna),
      anillos: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat(),
    }))
    .filter((z) => z.info);
  if (!zonas.length) throw new Error("El GeoJSON no tiene comunas reconocibles");

  const inicios = datos.resumen.inicio_franjas;
  const nombresFranja = inicios.map((h, i) =>
    `${String(h).padStart(2, "0")}:00 a ${String((inicios[i + 1] ?? 24) - 1).padStart(2, "0")}:59`);
  llenar($("m-franja"), [["todo", "Todo el día"], ...nombresFranja.map((t, i) => [i, t])]);

  // Longitud y latitud a plano: se corrige el ancho por la latitud
  const k = Math.cos((6.25 * Math.PI) / 180);
  const punto = ([lon, lat]) => [lon * k * 10000, -lat * 10000];
  for (const z of zonas) {
    z.puntos = z.anillos.map((a) => a.map(punto));
    const mayor = z.puntos.reduce((a, b) => (b.length > a.length ? b : a));
    const xs = mayor.map((p) => p[0]);
    const ys = mayor.map((p) => p[1]);
    z.centro = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  }

  let elegida = null;

  const valor = (z) => {
    if ($("m-medida").value === "gravedad") {
      const { con_muertos: m, con_victimas: v } = z.info;
      return m === null || m < MINIMO_MUERTOS ? null : (m / v) * 1000;
    }
    const f = $("m-franja").value;
    return f === "todo" ? z.info.con_victimas : z.info.franjas[Number(f)];
  };

  const describir = (z) => {
    const v = valor(z);
    if ($("m-medida").value === "gravedad") {
      return v === null
        ? `${z.info.nombre}: muy pocos casos con muertos para calcular una proporción.`
        : `${z.info.nombre}: ${num(v, 1)} de cada 1.000 incidentes con víctimas tuvieron muertos (${num(z.info.con_muertos)} de ${num(z.info.con_victimas)}).`;
    }
    const f = $("m-franja").value;
    const cuando = f === "todo" ? "todo el día" : nombresFranja[Number(f)];
    return v === null
      ? `${z.info.nombre}, ${cuando}: No hay datos.`
      : `${z.info.nombre}, ${cuando}: ${num(v)} incidentes con víctimas.`;
  };

  const dibujar = () => {
    const gravedad = $("m-medida").value === "gravedad";
    // La proporción con muertos solo se calcula para todo el día
    $("m-franja").disabled = gravedad;
    if (gravedad) $("m-franja").value = "todo";

    const visibles = zonas.filter((z) => $("m-area").value === "todo" || z.info.comuna <= 16);
    const lista = visibles.length ? visibles : zonas;
    const todos = lista.flatMap((z) => z.puntos.flat());
    const limite = (i, f) => todos.reduce((a, p) => f(a, p[i]), todos[0][i]);
    const [x0, x1, y0, y1] = [limite(0, Math.min), limite(0, Math.max), limite(1, Math.min), limite(1, Math.max)];
    const margen = (x1 - x0) * 0.02;
    const svg = $("m-svg");
    svg.setAttribute("viewBox", `${x0 - margen} ${y0 - margen} ${x1 - x0 + 2 * margen} ${y1 - y0 + 2 * margen}`);
    svg.style.setProperty("--letra", `${(x1 - x0) / 28}px`);
    svg.replaceChildren();

    const maximo = Math.max(1, ...lista.map((z) => valor(z) ?? 0));
    const SVG = "http://www.w3.org/2000/svg";
    const rotulos = [];
    for (const z of lista) {
      const v = valor(z);
      const trazo = document.createElementNS(SVG, "path");
      trazo.setAttribute("d", z.puntos.map((a) => `M${a.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L")}Z`).join(""));
      trazo.style.fill = v === null ? "var(--dia)" : `var(--c${v === 0 ? 0 : Math.ceil((v / maximo) * 6)})`;
      trazo.setAttribute("tabindex", "0");
      trazo.setAttribute("role", "button");
      trazo.setAttribute("aria-label", describir(z));
      trazo.setAttribute("aria-pressed", String(elegida === z));
      trazo.dataset.comuna = z.info.comuna;
      const elegir = () => {
        elegida = z;
        marcar(svg, trazo);
        $("m-lectura").textContent = describir(z);
        $("m-detalle").hidden = false;
      };
      trazo.addEventListener("click", elegir);
      trazo.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(); }
      });
      svg.append(trazo);
      const rotulo = document.createElementNS(SVG, "text");
      rotulo.setAttribute("x", z.centro[0]);
      rotulo.setAttribute("y", z.centro[1]);
      rotulo.textContent = z.info.comuna;
      rotulos.push(rotulo);
    }
    svg.append(...rotulos);

    $("m-lectura").textContent = elegida && lista.includes(elegida)
      ? describir(elegida)
      : "Los números del mapa son los de cada comuna o corregimiento.";

    const leyenda = $("m-leyenda");
    leyenda.replaceChildren();
    const tono = (color, texto) => {
      const item = crear("span", null, { class: "tono" });
      const muestra = crear("i");
      muestra.style.background = color;
      item.append(muestra, texto);
      leyenda.append(item);
    };
    const dec = gravedad ? 1 : 0;
    tono("var(--c1)", `hasta ${num(maximo / 6, dec)}`);
    tono("var(--c3)", `hasta ${num(maximo / 2, dec)}`);
    tono("var(--c6)", `hasta ${num(maximo, dec)}`);
    tono("var(--dia)", gravedad ? "pocos casos" : "No hay datos");
  };

  $("m-detalle").addEventListener("click", () => {
    if (!elegida || elegida.info.comuna === 0) return;
    for (const id of ["zona-calor", "c-zona"]) {
      $(id).value = elegida.info.comuna;
      $(id).dispatchEvent(new Event("change", { bubbles: true }));
    }
    $("cuando").scrollIntoView();
  });
  for (const id of ["m-medida", "m-franja", "m-area"]) $(id).addEventListener("change", dibujar);
  $("mapa-aviso").hidden = true;
  $("mapa-contenido").hidden = false;
  dibujar();
}
