# Herramientas de `tools/`

Esta carpeta contiene los scripts que descargan las fuentes de rla-es, añaden la información morfológica, empaquetan el diccionario y lo comprueban. El [README de la raíz](../README.md) explica qué añade el diccionario; este documento explica cómo está hecho el código y cómo se ejecuta.

## Resumen de ficheros

| Fichero | Tipo | Qué hace |
|---|---|---|
| [addmorph.js](addmorph.js) | Script y módulo | Descarga rla-es v2.9, extrae las fuentes en `tools/work` y corrige faltas de ortografía. |
| [addmorph.test.js](addmorph.test.js) | Pruebas | Comprueba la extracción de licencias y listas y las correcciones. |
| [descargar.js](descargar.js) | Módulo | Descarga una URL a un fichero y rechaza las respuestas de error. |
| [descargar.test.js](descargar.test.js) | Pruebas | Comprueba la descarga contra un servidor local. |
| [empaquetar.js](empaquetar.js) | Script y módulo | Añade la morfología al `.aff` y al `.dic`, y genera el `.zip` y el `.oxt`. |
| [empaquetar.test.js](empaquetar.test.js) | Pruebas | Comprueba el etiquetado, las reglas del `.aff` y el contenido de los paquetes. |
| [pruebas_hunspell.py](pruebas_hunspell.py) | Script | Carga el paquete con libhunspell y comprueba palabras, análisis y etiquetas. |
| `work/` | Carpeta generada | Fuentes descargadas y sin etiquetar. Lo crea `addmorph.js`. Git la ignora. |

Los scripts `addmorph.js` y `empaquetar.js` también son módulos: `empaquetar.js` importa de `addmorph.js` las constantes `WORK`, `LOCALE` y `TAG`. Al importarse, ninguno de los dos ejecuta nada: solo se ejecutan cuando se lanzan directamente con `node` (`require.main === module`).

## Requisitos

- **Node 22** (el de la CI). Node ejecuta `node --test` y los scripts `.js`.
- **yarn**, con las dependencias de `yarn.lock`. Se instalan con `yarn install`.
- **Dependencia de npm:** `adm-zip` ^0.6.1, para leer y escribir zips.
- **Conexión a internet** para `addmorph.js`: descarga el `.oxt` y el zip de la etiqueta `v2.9` de GitHub.
- **Python 3** para `pruebas_hunspell.py`. Solo usa la biblioteca estándar, así que no hace falta instalar nada con `uv`.
- **libhunspell 1.7** (`libhunspell-1.7.so.0`) para `pruebas_hunspell.py`. En Debian o Ubuntu: `sudo apt install libhunspell-1.7-0`.

Dónde se ejecuta cada cosa en este equipo (Windows 11):

- **PowerShell 7** (Windows): `yarn install`, `yarn build`, `yarn test`, `node tools/...`.
- **WSL Debian**: `python3 -I tools/pruebas_hunspell.py ...` y la instalación de libhunspell. El repositorio está en `/mnt/c/Users/imigu/OneDrive/Documentos/Proyectos/dictionary-es-morphology`.

## Fichero por fichero

### addmorph.js

Es el primer paso del build. Su constante `TAG` fija la versión de rla-es (`v2.9`) y `LOCALE` el idioma (`es_ES`). `WORK` es `tools/work`, siempre junto al script, así que el resultado no depende de la carpeta desde la que se lance.

Al ejecutarse directamente (`node tools/addmorph.js`), `descargarFuentes()` hace esto, en orden:

1. Borra `tools/work` y lo vuelve a crear.
2. Descarga `es_ES.oxt` (de la release `v2.9`) y el zip de la etiqueta `v2.9`, con `descargar.js`.
3. Del `.oxt` extrae `es_ES.aff` y `es_ES.dic`. Al `.dic` le aplica `corregirDic`: quita las faltas de la tabla y recalcula la primera línea, que es el número de entradas.
4. Del zip extrae las listas de `palabras/RAE`, `palabras/noRAE` y `palabras/toponimos`, con sus subcarpetas `l10n/es_ES`. `extraerListas` falla si encuentra menos de seis carpetas. A `noRAE/Adverbios.txt` le aplica `corregirLista`.
5. Extrae `afijos/l10n/es_ES/afijos.txt` como `work/afijos-es_ES.txt`.
6. Extrae las licencias (`LICENSE.md`, `LICENSE/GPLv3.txt`, `LICENSE/LGPLv3.txt`, `LICENSE/MPL-1.1.txt`) en `work/licencias`. `extraerLicencias` falla si falta alguna. La LGPL 2.1 del tesauro no se distribuye.
7. Borra el `.oxt` y el zip descargados. Solo quedan las fuentes extraídas.

Las correcciones están en la tabla `CORRECCIONES`: siete adverbios mal escritos. Cuatro se sustituyen (`caústicamente` por `cáusticamente`, `enrredosamente`, `exhuberantemente`, `futilmente`) y tres se borran porque la forma correcta ya está en la lista (`ligítimamente`, `respetusamente`, `unicamente`).

Exporta: `WORK`, `LOCALE`, `TAG`, `extraerListas`, `extraerLicencias`, `corregirDic` y `corregirLista`.

### addmorph.test.js

Cuatro pruebas, todas con zips creados en memoria o en carpetas temporales:

- `extraerLicencias` conserva la subcarpeta de las licencias y falla si falta una.
- `corregirLista` corrige sin tocar la cabecera ni las líneas en blanco.
- `corregirDic` sustituye o borra las faltas y recalcula el total.
- `extraerListas` separa los grupos y deja las listas generales aparte de las de `es_ES`. Ignora las de otros locales, como `es_AR`.

### descargar.js

Es una función `descargar(uri, fichero)`. Usa `fetch`, rechaza las respuestas que no son 2xx con un error que incluye el código y la URL, y escribe el fichero solo cuando la descarga está completa. `arrayBuffer()` rechaza si la conexión se corta, así que no queda un fichero a medias.

### descargar.test.js

Una prueba. Levanta un servidor HTTP local en `127.0.0.1` con un puerto libre y comprueba tres casos: una descarga correcta, un 404 y una descarga cortada, que no debe dejar un fichero válido. Por eso no necesita internet.

### empaquetar.js

Es el segundo paso del build (`node tools/empaquetar.js`). Lee `tools/work` y escribe en `dist/` dos paquetes, `es_ES-morfologico-<versión>.zip` y `.oxt`, con la versión de `package.json`. Sus partes son:

- **`CATEGORIAS`**: asigna a cada lista de rla-es una categoría de Universal Dependencies (`NOUN`, `PROPN`, `ADJ`, `ADV`, `VERB`, `DET`, `PRON`, `ADP`, `CONJ` e `INTJ`). Expresiones, Frases, Locuciones, NombresCompuestos y AumentativosDiminutivos no reciben ninguna. `COORDINANTES` separa `CCONJ` de `SCONJ` dentro de las conjunciones.
- **`marcarAff(aff)`**: modifica el `.aff`.
  - Añade género, número y participio a las reglas `G` (femeninos), `D` (participios) y `S` (plurales), con `is:Gender`, `is:Number` y `is:VerbForm`.
  - Añade persona, número, tiempo y modo a los verbos regulares de las banderas `R` y `E`, según la tabla `VERBALES`. Las formas que comparten sufijo entre personas no se etiquetan a propósito.
  - Declara `NEEDAFFIX ‡` y añade las banderas nuevas: copias de plurales con género (`①`, `②`) y bases con sufijo vacío (`③` a `⑦`).
  - `claseDe` obtiene la clase del infinitivo (`ar`, `er`, `ir`, `ae` o `aei`) para buscar en `VERBALES`.
- **`etiquetar(dic, listas)`**: añade `po:` a cada entrada del `.dic`, según las listas en las que aparece. Si una entrada está en varias listas con categorías distintas, recibe varias `po:`. En las nominales llama a `flexionar`, que añade la bandera de género y número. Si las listas discrepan en género, la entrada queda sin género, salvo que esté en `CORRECCIONES` (`mano`, `mapa`, `miércoles`…). Ese es un `shortcut` conocido: un homónimo con géneros distintos no se separa en dos entradas.
- **`LEEME`**, **`description.xml`**, **`dictionaries.xcu`** y **`META-INF/manifest.xml`**: textos del paquete. El `.oxt` usa el identificador `io.github.imigueldiaz.dicts.es_ES.morfologico`.
- **`empaquetar(work, destino)`**: el `.zip` contiene `es_ES.aff`, `es_ES.dic`, `README_es_ES.txt` y las licencias. El `.oxt` contiene lo mismo más los ficheros de extensión.

Hay una consecuencia importante: **las etiquetas solo existen dentro del `.zip` y del `.oxt`**. El `.aff` y el `.dic` de `tools/work` siguen sin etiquetar. Para comprobar una etiqueta hay que mirar el paquete, no `work/`.

Exporta: `etiquetar`, `marcarAff` y `empaquetar`.

### empaquetar.test.js

Cinco pruebas:

- `etiquetar` pone una `po:` por categoría, línea a línea, y ninguna si la lista no la dice.
- `etiquetar` pone género y número según la lista, la bandera `G` y la tabla de correcciones.
- `marcarAff` pone rasgos en `G`, `D` y `S`, y crea los plurales con género y los sufijos vacíos.
- `marcarAff` pone persona, número, tiempo y modo solo en los verbos regulares, y deja sin etiqueta las formas ambiguas.
- `empaquetar` genera el `.zip` y el `.oxt` con sus listas de ficheros, y comprueba el contenido del `.dic` en el paquete.

Usan un directorio temporal, así que no dependen de `tools/work`.

### pruebas_hunspell.py

Comprobación de extremo a extremo con la biblioteca real, por `ctypes`. Se ejecuta así: `python3 -I tools/pruebas_hunspell.py tools/work <paquete.zip>`. Hace lo siguiente:

1. Extrae el `.zip` en un directorio temporal y crea un objeto Hunspell con el `.aff` y el `.dic`.
2. Comprueba que se acepten todos los lemas del `.dic`, todas las palabras de las listas de `tools/work/palabras` (leídas con `utf-8-sig`), las formas de `BIEN` y que se rechacen las de `MAL`.
3. Para cada palabra de `ANALISIS`, comprueba que el análisis contenga el texto indicado. La comparación es por subcadena contigua, así que el valor debe ser un tramo seguido de la salida de Hunspell.
4. Imprime una línea con el resumen (`entradas`, `con po:`, `lemas`, `palabras de listas` y `fallos`) y hasta 30 fallos. Sale con código 1 si hay fallos o si no hay lemas ni palabras de listas.

Las tres listas (`BIEN`, `MAL` y `ANALISIS`) son las que hay que ampliar cuando se añade una etiqueta nueva.

## Flujo completo

### 1. Preparar el entorno (una vez)

PowerShell 7, en la raíz del repositorio:

```powershell
yarn install
```

### 2. Construir el diccionario

PowerShell 7, en la raíz del repositorio:

```powershell
yarn build
```

Equivale a `node tools/addmorph.js && node tools/empaquetar.js`. Primero descarga y extrae las fuentes en `tools/work`, que borra antes. Después genera `dist/es_ES-morfologico-0.1.0.zip` y `dist/es_ES-morfologico-0.1.0.oxt`. Necesita internet en el primer paso.

Para repetir solo el empaquetado sin volver a descargar, basta con ejecutar `node tools/empaquetar.js` (PowerShell 7). Necesita que `tools/work` exista.

### 3. Pruebas unitarias

PowerShell 7:

```powershell
yarn test
```

Equivale a `node --test`, que busca los `*.test.js` del proyecto. Son diez pruebas (cuatro en `addmorph.test.js`, una en `descargar.test.js` y cinco en `empaquetar.test.js`). No necesitan internet.

### 4. Comprobación con libhunspell

WSL Debian, en la raíz del repositorio (`cd /mnt/c/Users/imigu/OneDrive/Documentos/Proyectos/dictionary-es-morphology`):

```bash
python3 -I tools/pruebas_hunspell.py tools/work dist/es_ES-morfologico-0.1.0.zip
```

Requiere `libhunspell-1.7-0` instalado. Un resultado correcto termina con `fallos: 0`.

### 5. Publicación

La CI (`.github/workflows/release.yml`) se dispara al subir una etiqueta `v*`. Comprueba que la etiqueta coincide con la versión de `package.json` y hace lo mismo que los pasos anteriores: `yarn install --frozen-lockfile`, instala `libhunspell-1.7-0`, `yarn test`, `yarn build` y `pruebas_hunspell.py`. Por último crea la release con `gh release create` y adjunta el zip y el oxt.

## Actualizar rla-es

Cambiar `TAG` en `addmorph.js` cambia la versión de las fuentes. Hay que revisar, como mínimo:

- La carpeta raíz del zip (`SRCROOT`) y la ruta de las licencias.
- La expresión regular de `extraerListas`, por si cambia la estructura de `palabras/`.
- La tabla `CORRECCIONES` de `addmorph.js`: las faltas que corrige pueden estar ya corregidas en la nueva versión.
- `VERBALES` y `CATEGORIAS` de `empaquetar.js`, si cambian los nombres de las listas o de las banderas.

Si una de estas partes cambia, las pruebas de `addmorph.test.js` o `empaquetar.test.js` pueden fallar, o `pruebas_hunspell.py` puede dar fallos.

## Ficheros generados y git

`.gitignore` excluye `tools/work/` y `dist/`. Ninguno de los dos se sube al repositorio. Para repetir un build desde cero basta con borrar `tools/work` y `dist` y ejecutar `yarn build`.
