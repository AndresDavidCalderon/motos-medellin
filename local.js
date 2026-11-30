// Servidor para probar en el computador, sin instalar nada: node local.js
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const datos = require("./api/datos.js");
const limites = require("./api/limites.js");

const PUBLICO = path.join(__dirname, "public");
const TIPOS = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
const PUERTO = process.env.PORT || 3000;

http.createServer((req, res) => {
  const ruta = new URL(req.url, "http://localhost").pathname;
  if (ruta === "/api/datos") return datos(req, res);
  if (ruta === "/api/limites") return limites(req, res);
  const archivo = path.join(PUBLICO, ruta === "/" ? "index.html" : ruta);
  if (!archivo.startsWith(PUBLICO + path.sep)) { res.statusCode = 404; return res.end(); }
  fs.readFile(archivo, (error, contenido) => {
    if (error) { res.statusCode = 404; return res.end("No encontrado"); }
    res.setHeader("Content-Type", `${TIPOS[path.extname(archivo)] || "application/octet-stream"}; charset=utf-8`);
    res.end(contenido);
  });
}).listen(PUERTO, () => console.log(`http://localhost:${PUERTO}`));
