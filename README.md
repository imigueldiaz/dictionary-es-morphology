# dictionary-es-morphology

Diccionario Hunspell de español de España (`es_ES`) con información para el análisis morfológico.

Parte de [rla-es](https://github.com/sbosio/rla-es) v2.9, corrige siete adverbios mal escritos y añade la categoría gramatical (`po:`) a cada entrada según la lista de palabras de la que sale.

```text
casas        st:casa po:sustantivo    st:casar po:verbo
rápidamente  st:rápidamente po:adverbio
tuvo         st:tener po:verbo
```

## Paquetes

| Fichero | Para qué |
| --- | --- |
| `es_ES-morfologico-<versión>.zip` | `es_ES.aff` y `es_ES.dic`, para cualquier programa que use Hunspell |
| `es_ES-morfologico-<versión>.oxt` | Extensión para LibreOffice (Herramientas > Extensiones > Añadir) |

LibreOffice no muestra el análisis: la categoría la aprovechan los programas que llaman a Hunspell (`analyze`, `stem`). Si además tienes activo el diccionario `es_ES` de rla-es, LibreOffice puede consultar los dos y seguir aceptando las faltas corregidas aquí.

## Categorías

`sustantivo`, `adjetivo`, `verbo`, `adverbio`, `toponimo`, `nombre_propio`, `abreviatura`, `participio`, `interjeccion`, `conjuncion`, `preposicion`, `pronombre`, `onomatopeya`, `articulo`, `contraccion`.

Una entrada que está en varias listas lleva varias categorías.

## Límites

- No hay género, número, persona ni tiempo.
- Las formas irregulares que figuran como entrada suelta no devuelven el infinitivo (`fuimos` da `st:fuimos`).
- Se quedan sin etiqueta las listas que mezclan categorías: expresiones, frases, locuciones, nombres compuestos y aumentativos y diminutivos.
- `nombre_propio` solo cubre las siglas y nombres propios de su lista; otros pueden salir como `toponimo` o sin etiqueta.

## Generar

Hace falta Node 22 y conexión a internet: descarga las fuentes de rla-es en `tools/work` y deja los paquetes en `dist`.

```sh
yarn install
yarn build
yarn test
```

Las pruebas del paquete generado necesitan Python 3 y `libhunspell-1.7` (Linux o WSL):

```sh
python3 -I tools/pruebas_hunspell.py tools/work dist/es_ES-morfologico-0.1.0.zip
```

Para publicar una versión: pon el número en `package.json`, anótala en `CHANGELOG.md` y sube la etiqueta `v<versión>`. GitHub Actions genera los paquetes, los prueba y crea la release.

## Licencia

El código de este repositorio es [GPL 3 o posterior](LICENSE). El diccionario generado se distribuye como rla-es (obra de Santiago Bosio y colaboradores): GPL 3 o posterior, LGPL 3 o posterior o MPL 1.1 o posterior, a tu elección; los paquetes incluyen los textos.
