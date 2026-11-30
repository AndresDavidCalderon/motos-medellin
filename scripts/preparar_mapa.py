"""Convierte el GeoJSON de comunas de GeoMedellín en public/comunas.geojson.

Uso:  python3 scripts/preparar_mapa.py ruta/al/limites.geojson [salida]
Fuente: GeoMedellín, "Limite Comuna Corregimiento", descarga en formato GeoJSON.
Deja solo el número de cada zona y simplifica los bordes. No requiere paquetes.
"""
import json
import sys
import unicodedata
from pathlib import Path

NOMBRES = {
    "popular": 1, "santacruz": 2, "manrique": 3, "aranjuez": 4, "castilla": 5,
    "docedeoctubre": 6, "robledo": 7, "villahermosa": 8, "buenosaires": 9,
    "lacandelaria": 10, "candelaria": 10, "laurelesestadio": 11, "laureles": 11,
    "laamerica": 12, "america": 12, "sanjavier": 13, "elpoblado": 14, "poblado": 14,
    "guayabal": 15, "belen": 16, "palmitas": 50, "sansebastiandepalmitas": 50,
    "sancristobal": 60, "altavista": 70, "sanantoniodeprado": 80, "santaelena": 90,
}
TOLERANCIA = 0.00008  # grados, unos 9 metros


def normalizar(texto):
    plano = unicodedata.normalize("NFD", str(texto).lower())
    letras = "".join(c for c in plano if c.isalpha() and c.isascii())
    for prefijo in ("corregimientode", "corregimiento", "comuna"):
        letras = letras.removeprefix(prefijo)
    return letras


def numero_de_zona(propiedades):
    # Primero por nombre; si no, por un campo de código o comuna
    for valor in propiedades.values():
        if isinstance(valor, str) and normalizar(valor) in NOMBRES:
            return NOMBRES[normalizar(valor)]
    for clave, valor in propiedades.items():
        if clave.lower() in ("codigo", "comuna", "cod_comuna", "codigo_comuna"):
            texto = str(valor).strip()
            if texto.isdigit() and int(texto) in NOMBRES.values():
                return int(texto)
    return None


def simplificar(puntos, tolerancia):
    """Douglas-Peucker sin recursión."""
    conservar = {0, len(puntos) - 1}
    pendientes = [(0, len(puntos) - 1)]
    while pendientes:
        i, f = pendientes.pop()
        (x1, y1), (x2, y2) = puntos[i], puntos[f]
        dx, dy = x2 - x1, y2 - y1
        largo = (dx * dx + dy * dy) ** 0.5
        peor, indice = 0.0, None
        for j in range(i + 1, f):
            x, y = puntos[j]
            if largo:
                d = abs(dy * (x - x1) - dx * (y - y1)) / largo
            else:
                d = ((x - x1) ** 2 + (y - y1) ** 2) ** 0.5
            if d > peor:
                peor, indice = d, j
        if peor > tolerancia:
            conservar.add(indice)
            pendientes += [(i, indice), (indice, f)]
    return [puntos[j] for j in sorted(conservar)]


def reducir(anillo):
    puntos = [(p[0], p[1]) for p in anillo]
    corto = simplificar(puntos, TOLERANCIA)
    if len(corto) < 4:
        corto = puntos
    return [[round(x, 5), round(y, 5)] for x, y in corto]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    salida = Path(sys.argv[2] if len(sys.argv) > 2 else "public/comunas.geojson")
    geo = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
    zonas, sin_nombre = {}, []
    for f in geo["features"]:
        geometria = f.get("geometry") or {}
        if geometria.get("type") not in ("Polygon", "MultiPolygon"):
            continue
        numero = numero_de_zona(f["properties"])
        if numero is None:
            sin_nombre.append(f["properties"])
            continue
        poligonos = geometria["coordinates"]
        if geometria["type"] == "Polygon":
            poligonos = [poligonos]
        lon, lat = poligonos[0][0][0][:2]
        if not (-77 < lon < -74 and 5 < lat < 8):
            sys.exit("Las coordenadas no son longitud y latitud (WGS84). Descargue el GeoJSON en WGS84.")
        zonas.setdefault(numero, []).extend([[reducir(a) for a in p] for p in poligonos])

    faltan = sorted(set(NOMBRES.values()) - set(zonas))
    if sin_nombre:
        print(f"Zonas sin identificar ({len(sin_nombre)}), por ejemplo: {sin_nombre[0]}")
    if faltan:
        sys.exit(f"No se encontraron las zonas {faltan}. No se escribió el archivo.")
    resultado = {"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"comuna": n},
         "geometry": {"type": "MultiPolygon", "coordinates": c}}
        for n, c in sorted(zonas.items())]}
    salida.write_text(json.dumps(resultado, separators=(",", ":")), encoding="utf-8")
    print(f"{salida}: {len(zonas)} zonas, {salida.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
