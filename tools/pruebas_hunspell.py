"""Prueba con libhunspell el paquete .zip generado. Uso: pruebas_hunspell.py <work> <zip>"""
import ctypes
import pathlib
import sys
import tempfile
import zipfile

h = ctypes.CDLL("libhunspell-1.7.so.0")
P = ctypes.c_void_p
LISTA = ctypes.POINTER(ctypes.POINTER(ctypes.c_char_p))
h.Hunspell_create.restype = P
h.Hunspell_create.argtypes = [ctypes.c_char_p, ctypes.c_char_p]
h.Hunspell_spell.argtypes = [P, ctypes.c_char_p]
h.Hunspell_analyze.argtypes = [P, LISTA, ctypes.c_char_p]
h.Hunspell_free_list.argtypes = [P, LISTA, ctypes.c_int]

# Formas flexionadas que deben aceptarse y que deben rechazarse
BIEN = ("casas niñas leones felices comieron cantábamos fuimos anduve satisfice roto escrito "
        "dímelo dándoselo rápidamente Madrid Zaragoza España canto cantamos canté cantaste cantó cantaron "
        "comí comiste vivió vivís").split()
MAL = "casass leónes felizes andé satisfací escribido haiga conducí madrid rapidamente atravez".split()
# Datos que el análisis de cada palabra debe traer
ANALISIS = {
    "casas": "po:NOUN is:Gender=Fem is:Number=Plur",
    "niño": "is:Gender=Masc is:Number=Sing",
    "niña": "is:Gender=Fem is:Number=Sing",
    "niños": "is:Gender=Masc is:Number=Plur",
    "niñas": "is:Gender=Fem is:Number=Plur",
    "leones": "is:Gender=Masc is:Number=Plur",
    "mano": "po:NOUN is:Gender=Fem is:Number=Sing",
    "mapa": "po:NOUN is:Gender=Masc is:Number=Sing",
    "fotos": "po:NOUN is:Gender=Fem is:Number=Plur",
    "miércoles": "po:NOUN is:Gender=Masc",
    "cantadas": "is:VerbForm=Part is:Gender=Fem is:Number=Plur",
    "rápidamente": "po:ADV",
    "fuimos": "po:VERB",
    "Zaragoza": "po:PROPN",
    "pero": "po:CCONJ",
    "porque": "po:SCONJ",
    "cantábamos": "is:Person=1 is:Number=Plur is:Tense=Past is:Aspect=Imp is:Mood=Ind",
    "canto": "is:Person=1 is:Number=Sing is:Tense=Pres is:Mood=Ind",
    "cantas": "is:Person=2 is:Number=Sing is:Tense=Pres is:Mood=Ind",
    "canta": "is:Person=3 is:Number=Sing is:Tense=Pres is:Mood=Ind",
    "cantamos": "is:Person=1 is:Number=Plur is:Tense=Pres is:Mood=Ind",
    "cantáis": "is:Person=2 is:Number=Plur is:Tense=Pres is:Mood=Ind",
    "cantan": "is:Person=3 is:Number=Plur is:Tense=Pres is:Mood=Ind",
    "canté": "is:Person=1 is:Number=Sing is:Tense=Past is:Mood=Ind",
    "cantaste": "is:Person=2 is:Number=Sing is:Tense=Past is:Mood=Ind",
    "cantó": "is:Person=3 is:Number=Sing is:Tense=Past is:Mood=Ind",
    "cantasteis": "is:Person=2 is:Number=Plur is:Tense=Past is:Mood=Ind",
    "cantaron": "is:Person=3 is:Number=Plur is:Tense=Past is:Mood=Ind",
    "comí": "is:Person=1 is:Number=Sing is:Tense=Past is:Mood=Ind",
    "comiste": "is:Person=2 is:Number=Sing is:Tense=Past is:Mood=Ind",
    "vivió": "is:Person=3 is:Number=Sing is:Tense=Past is:Mood=Ind",
    "vivís": "is:Person=2 is:Number=Plur is:Tense=Pres is:Mood=Ind",
    "cantabas": "is:Person=2 is:Number=Sing is:Tense=Past is:Aspect=Imp is:Mood=Ind",
    "cantaban": "is:Person=3 is:Number=Plur is:Tense=Past is:Aspect=Imp is:Mood=Ind",
    "comías": "is:Person=2 is:Number=Sing is:Tense=Past is:Aspect=Imp is:Mood=Ind",
    "comíamos": "is:Person=1 is:Number=Plur is:Tense=Past is:Aspect=Imp is:Mood=Ind",
    "comían": "is:Person=3 is:Number=Plur is:Tense=Past is:Aspect=Imp is:Mood=Ind",
    "vivíais": "is:Person=2 is:Number=Plur is:Tense=Past is:Aspect=Imp is:Mood=Ind",
    "cantaré": "is:Person=1 is:Number=Sing is:Tense=Fut is:Mood=Ind",
    "cantarás": "is:Person=2 is:Number=Sing is:Tense=Fut is:Mood=Ind",
    "cantaremos": "is:Person=1 is:Number=Plur is:Tense=Fut is:Mood=Ind",
    "cantarán": "is:Person=3 is:Number=Plur is:Tense=Fut is:Mood=Ind",
    "comeréis": "is:Person=2 is:Number=Plur is:Tense=Fut is:Mood=Ind",
    "vivirán": "is:Person=3 is:Number=Plur is:Tense=Fut is:Mood=Ind",
    "cantarías": "is:Person=2 is:Number=Sing is:Mood=Cnd",
    "cantaríamos": "is:Person=1 is:Number=Plur is:Mood=Cnd",
    "cantaríais": "is:Person=2 is:Number=Plur is:Mood=Cnd",
    "cantarían": "is:Person=3 is:Number=Plur is:Mood=Cnd",
    "cantemos": "is:Person=1 is:Number=Plur is:Tense=Pres is:Mood=Sub",
    "cantéis": "is:Person=2 is:Number=Plur is:Tense=Pres is:Mood=Sub",
    "canten": "is:Person=3 is:Number=Plur is:Tense=Pres is:Mood=Sub",
    "comamos": "is:Person=1 is:Number=Plur is:Tense=Pres is:Mood=Sub",
    "comáis": "is:Person=2 is:Number=Plur is:Tense=Pres is:Mood=Sub",
    "coman": "is:Person=3 is:Number=Plur is:Tense=Pres is:Mood=Sub",
    "cantes": "is:Person=2 is:Number=Sing is:Tense=Pres is:Mood=Sub",
    "comas": "is:Person=2 is:Number=Sing is:Tense=Pres is:Mood=Sub",
}


def palabra(linea):
    return linea.split("#")[0].split("\t")[0].split("/")[0].strip()


def vale(palabra):
    return bool(h.Hunspell_spell(d, palabra.encode()))


def analizar(palabra):
    lista = ctypes.POINTER(ctypes.c_char_p)()
    n = h.Hunspell_analyze(d, ctypes.byref(lista), palabra.encode())
    res = " | ".join(lista[i].decode() for i in range(n))
    h.Hunspell_free_list(d, ctypes.byref(lista), n)
    return res


work, paquete = map(pathlib.Path, sys.argv[1:3])
with tempfile.TemporaryDirectory() as tmp:
    zipfile.ZipFile(paquete).extractall(tmp)
    aff, dic = (pathlib.Path(tmp) / f"es_ES.{ext}" for ext in ("aff", "dic"))
    d = h.Hunspell_create(str(aff).encode(), str(dic).encode())
    entradas = dic.read_text("utf-8").splitlines()[1:]

lemas = {palabra(linea) for linea in entradas} - {""}
listas = {palabra(linea)
          for ruta in (work / "palabras").rglob("*.txt")
          for linea in ruta.read_text("utf-8-sig").splitlines()} - {""}
marcadas = sum("\tpo:" in linea for linea in entradas)

fallos = [f"lema rechazado: {w}" for w in sorted(lemas) if not vale(w)]
fallos += [f"palabra de lista rechazada: {w}" for w in sorted(listas) if not vale(w)]
fallos += [f"rechazada: {w}" for w in BIEN if not vale(w)]
fallos += [f"aceptada: {w}" for w in MAL if vale(w)]
fallos += [f"análisis de {w} sin {dato}: {analizar(w)}" for w, dato in ANALISIS.items() if dato not in analizar(w)]

print(f"entradas: {len(entradas)}  con po: {marcadas}  lemas: {len(lemas)}  "
      f"palabras de listas: {len(listas)}  fallos: {len(fallos)}")
print("\n".join(fallos[:30]))
sys.exit(1 if fallos or not lemas or not listas else 0)
