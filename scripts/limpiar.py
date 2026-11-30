"""Limpia el CSV de incidentes viales con motos y genera agregados en JSON.

Uso:  python3 scripts/limpiar.py ruta/al/incidentes_viales_motos.csv [carpeta_salida]
Requiere: pandas.  No escribe filas individuales, direcciones ni radicados.
"""
import json
import sys
from pathlib import Path

import pandas as pd

COMUNAS = {
    1: "Popular", 2: "Santa Cruz", 3: "Manrique", 4: "Aranjuez", 5: "Castilla",
    6: "Doce de Octubre", 7: "Robledo", 8: "Villa Hermosa", 9: "Buenos Aires",
    10: "La Candelaria", 11: "Laureles-Estadio", 12: "La América", 13: "San Javier",
    14: "El Poblado", 15: "Guayabal", 16: "Belén", 50: "Palmitas",
    60: "San Cristóbal", 70: "Altavista", 80: "San Antonio de Prado", 90: "Santa Elena",
}
CORREGIMIENTOS = {
    "CORREGIMIENTO PALMITAS Jurisdicción": 50,
    "CORREGIMIENTO SAN CRISTOBAL Jurisdicción": 60,
    "CORREGI. BELEN ALTAVISTA Jurisdicción": 70,
    "SAN ANTONIO DE PRADO Jurisdicción": 80,
    "CORREGIMIENTO SANTA ELENA Jurisdicción": 90,
}
SIN_COMUNA = 0
# Franjas del mapa: hora inicial de cada una (la última termina a las 23:59)
FRANJAS = [0, 5, 10, 16, 20]
DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
COLUMNAS = ["radicado", "anio", "fecha", "hora", "clase", "gravedad", "direccion", "zona", "diseno"]


def cargar(ruta):
    df = pd.read_csv(ruta, dtype=str, keep_default_na=False, encoding="utf-8")
    if len(df.columns) != len(COLUMNAS):
        sys.exit(f"Se esperaban {len(COLUMNAS)} columnas y llegaron {len(df.columns)}")
    df.columns = COLUMNAS
    for c in COLUMNAS:
        # El archivo trae secuencias escritas como texto: \r, \xD1, \xF3
        df[c] = (df[c].str.replace(r"\\r|\r", "", regex=True)
                      .str.replace(r"\\x([0-9A-Fa-f]{2})", lambda m: chr(int(m[1], 16)), regex=True)
                      .str.strip())
    return df


def limpiar(df):
    # Conviven dd/mm/aaaa y dd/mm/aa
    partes = df["fecha"].str.split("/", expand=True)
    anio = partes[2].where(partes[2].str.len() == 4, "20" + partes[2])
    df["fecha"] = pd.to_datetime(anio + "-" + partes[1] + "-" + partes[0], format="%Y-%m-%d")
    # Al unificar la fecha aparecen las filas repetidas
    sin_dup = df.drop_duplicates().copy()
    sin_dup["hora_n"] = sin_dup["hora"].str.split(":").str[0].astype(int)
    sin_dup["dia"] = sin_dup["fecha"].dt.dayofweek
    numero = sin_dup["zona"].str.extract(r"(?i)^comuna (\d+)$")[0].astype(float)
    numero = numero.fillna(sin_dup["zona"].map(CORREGIMIENTOS))
    sin_dup["comuna"] = numero.where(numero.isin(list(COMUNAS)), SIN_COMUNA).astype(int)
    sin_dup["victimas"] = sin_dup["gravedad"].isin(["HERIDO", "MUERTO"])
    sin_dup["muertos"] = sin_dup["gravedad"] == "MUERTO"
    return sin_dup


def suprimir(tabla, columna, margenes):
    """Oculta conteos de 1 a 4 y, si en un total publicado queda una sola celda
    oculta, oculta otra para que no se pueda deducir restando."""
    oculta = tabla[columna].between(1, 4)
    cambio = True
    while cambio:
        cambio = False
        for margen in margenes:
            claves = [tabla[m] for m in margen] if margen else [pd.Series(0, index=tabla.index)]
            for _, grupo in tabla.groupby(claves):
                if oculta[grupo.index].sum() != 1:
                    continue
                libres = grupo[~oculta[grupo.index]]
                # Si no queda otra celda con casos, se oculta una en cero
                candidatas = libres[libres[columna] > 0] if (libres[columna] > 0).any() else libres
                if candidatas.empty:
                    sys.exit(f"No se puede proteger {columna} en el margen {margen}")
                oculta[candidatas[columna].idxmin()] = True
                cambio = True
    return tabla[columna].astype("Int64").mask(oculta)


def registros(tabla):
    return json.loads(tabla.to_json(orient="records", force_ascii=False))


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    salida = Path(sys.argv[2] if len(sys.argv) > 2 else "data")
    salida.mkdir(parents=True, exist_ok=True)
    crudo = cargar(sys.argv[1])
    d = limpiar(crudo)
    v = d[d["victimas"]]

    # Ciudad por hora
    horas = v.groupby("hora_n").agg(con_victimas=("victimas", "size"), con_muertos=("muertos", "sum"))
    horas["muertos_por_1000"] = (horas["con_muertos"] / horas["con_victimas"] * 1000).round(1)
    horas = horas.reset_index().rename(columns={"hora_n": "hora"})

    # Ciudad por día y hora
    ciudad = v.groupby(["dia", "hora_n"]).size().rename("con_victimas").reset_index()
    ciudad = ciudad.rename(columns={"hora_n": "hora"})
    if ciudad["con_victimas"].between(1, 4).any():
        sys.exit("La tabla ciudad por día y hora tiene celdas pequeñas")

    # Comuna por día y hora (con supresión primaria y complementaria)
    indice = pd.MultiIndex.from_product(
        [sorted(v["comuna"].unique()), range(7), range(24)], names=["comuna", "dia", "hora"])
    celdas = (v.groupby(["comuna", "dia", "hora_n"]).size().rename_axis(["comuna", "dia", "hora"])
                .reindex(indice, fill_value=0).rename("con_victimas").reset_index())
    celdas["franja"] = (pd.cut(celdas["hora"], FRANJAS + [24], right=False, labels=False)).astype(int)

    # Comuna por franja horaria (para el mapa)
    franjas = celdas.groupby(["comuna", "franja"])["con_victimas"].sum().reset_index()
    franjas["con_victimas"] = suprimir(franjas, "con_victimas", [["comuna"], ["franja"]])

    celdas["con_victimas"] = suprimir(celdas, "con_victimas",
                                      [["comuna"], ["dia", "hora"], ["comuna", "franja"]])
    celdas = celdas.drop(columns="franja")

    # Total por comuna
    comunas = v.groupby("comuna").agg(con_victimas=("victimas", "size"),
                                      con_muertos=("muertos", "sum")).reset_index()
    comunas["con_muertos"] = suprimir(comunas, "con_muertos", [[]])
    comunas.insert(1, "nombre", comunas["comuna"].map(COMUNAS).fillna("Sin comuna identificada"))

    anual = d.groupby([d["fecha"].dt.year.rename("anio"), "gravedad"]).size().unstack(fill_value=0)

    noche = v["hora_n"] < 5
    dia_normal = v["hora_n"].between(5, 21)
    tasa = lambda m: round(float(v.loc[m, "muertos"].mean() * 1000), 1)
    anio_v = v["fecha"].dt.year
    por_anio = []
    for a in sorted(anio_v.unique()):
        de_noche, resto = v[(anio_v == a) & noche], v[(anio_v == a) & ~noche]
        if min(de_noche["muertos"].sum(), resto["muertos"].sum()) < 5:
            sys.exit(f"{a}: muy pocos casos para publicar la comparación anual")
        por_anio.append({"anio": int(a),
                         "de_00_a_05": round(float(de_noche["muertos"].mean() * 1000), 1),
                         "resto_del_dia": round(float(resto["muertos"].mean() * 1000), 1)})
    resumen = {
        "fuente": "Alcaldía de Medellín, Secretaría de Movilidad: incidentes viales con motos (datos.gov.co, 6v9g-zujz)",
        "licencia": "CC BY-SA 4.0",
        "primer_registro": d["fecha"].min().date().isoformat(),
        "fecha_de_corte": d["fecha"].max().date().isoformat(),
        "filas_originales": len(crudo),
        "filas_duplicadas": len(crudo) - len(d),
        "incidentes": len(d),
        "con_victimas": len(v),
        "con_muertos": int(v["muertos"].sum()),
        "sin_comuna_con_victimas": int((v["comuna"] == SIN_COMUNA).sum()),
        "muertos_por_1000_de_00_a_05": tasa(noche),
        "muertos_por_1000_de_05_a_22": tasa(dia_normal),
        "madrugada_por_anio": por_anio,
        "dias": DIAS,
        "inicio_franjas": FRANJAS,
    }

    archivos = {
        "resumen.json": resumen,
        "horas.json": registros(horas),
        "ciudad_dia_hora.json": registros(ciudad),
        "comuna_dia_hora.json": registros(celdas),
        "comunas.json": registros(comunas),
        "comuna_franja.json": registros(franjas),
        "anual.json": registros(anual.reset_index()),
    }
    for nombre, contenido in archivos.items():
        (salida / nombre).write_text(json.dumps(contenido, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(resumen, ensure_ascii=False, indent=2))
    print(comunas.sort_values("con_victimas", ascending=False).to_string(index=False))
    print("Celdas ocultas comuna×día×hora:", int(celdas["con_victimas"].isna().sum()), "de", len(celdas))


if __name__ == "__main__":
    main()
