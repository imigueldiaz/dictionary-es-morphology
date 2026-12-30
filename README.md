# dictionary-es-morphology

Diccionario Hunspell de español de España (`es_ES`) con información para el análisis morfológico.

Parte de [rla-es](https://github.com/sbosio/rla-es) v2.9, corrige siete adverbios mal escritos y añade la categoría gramatical (`po:`) a cada entrada según la lista de palabras de la que sale, el género y el número a nombres y adjetivos, y la persona, el número, el tiempo y el modo a los verbos regulares (indicativo presente, pretérito, imperfecto, futuro y condicional, y subjuntivo presente).

```text
casas        st:casa po:NOUN is:Gender=Fem is:Number=Plur    st:casar po:VERB
cantadas     st:cantar po:VERB is:VerbForm=Part is:Gender=Fem is:Number=Plur    st:cantada po:NOUN is:Gender=Fem is:Number=Plur
rápidamente  st:rápidamente po:ADV
tuvo         st:tener po:VERB
```

## Paquetes

| Fichero | Para qué |
| --- | --- |
| `es_ES-morfologico-<versión>.zip` | `es_ES.aff` y `es_ES.dic`, para cualquier programa que use Hunspell |
| `es_ES-morfologico-<versión>.oxt` | Extensión para LibreOffice (Herramientas > Extensiones > Añadir) |

LibreOffice no muestra el análisis: la categoría, el género y el número los aprovechan los programas que llaman a Hunspell (`analyze`, `stem`). Si además tienes activo el diccionario `es_ES` de rla-es, LibreOffice puede consultar los dos y seguir aceptando las faltas corregidas aquí.

## Categorías

Son las etiquetas universales ([UPOS](https://universaldependencies.org/u/pos/)) de Universal Dependencies:

| `po:` | Listas de rla-es |
| --- | --- |
| `NOUN` | nombres comunes, ambiguos, masculinos y femeninos |
| `PROPN` | nombres propios y siglas, topónimos |
| `ADJ` | adjetivos |
| `ADV` | adverbios |
| `VERB` | verbos, conjugaciones y participios irregulares |
| `DET` | artículos |
| `PRON` | pronombres |
| `ADP` | preposiciones |
| `CCONJ` | conjunciones coordinantes (`y`, `o`, `ni`, `pero`…) |
| `SCONJ` | las demás conjunciones de la lista |
| `INTJ` | interjecciones y onomatopeyas |

Una entrada que está en varias listas lleva varias categorías.

## Género y número

Son rasgos de Universal Dependencies, en campos `is:`:

| Campo | Cuándo |
| --- | --- |
| `is:Gender=Masc`, `is:Gender=Fem` | nombres, adjetivos y participios cuyo género se deduce |
| `is:Number=Sing`, `is:Number=Plur` | entradas que admiten femenino o plural, y sus formas derivadas |
| `is:VerbForm=Part` | participios regulares, analizados desde el verbo |

El género sale de las listas de femeninos y masculinos y de las reglas de femenino de rla-es. La tabla `CORRECCIONES` de [tools/empaquetar.js](tools/empaquetar.js) fija el de palabras como `mano`, `foto` o `mapa`, que las listas no permiten deducir.

Los rasgos van en las reglas del `.aff`, así que el paquete cambia las banderas de esas entradas: usa siempre `es_ES.aff` y `es_ES.dic` juntos. Las palabras que se aceptan son las mismas.

## Persona, tiempo y modo

Solo en verbos regulares. Van en las reglas de conjugación del `.aff`, como el género:

| Campos | Ejemplo |
| --- | --- |
| `is:Person=1`, `2`, `3` y `is:Number=Sing`, `Plur` | `cantas`: `is:Person=2 is:Number=Sing` |
| `is:Tense=Pres`, `is:Tense=Past`, `is:Tense=Fut` | `cantamos` (presente), `cantó` (pretérito), `cantaré` (futuro) |
| `is:Aspect=Imp` (solo imperfecto) | `cantábamos` |
| `is:Mood=Ind`, `is:Mood=Sub`, `is:Mood=Cnd` | `cantamos` (indicativo), `cantemos` (subjuntivo), `cantaríamos` (condicional, sin `is:Tense`) |

Se etiquetan el presente, el pretérito, el imperfecto, el futuro y el condicional de indicativo, y el presente de subjuntivo. Las formas que comparten sufijo entre personas no llevan estos campos: `cantaba`, `cantaría` y `cante` (1.ª y 3.ª del singular); el imperfecto de subjuntivo (`cantara`, `cantase`) y el imperativo tampoco.

## Límites

- Persona, tiempo y modo solo en verbos regulares. Sin verbos irregulares, imperfecto de subjuntivo, imperativo, ni formas con cambio ortográfico (`busqué`, `busque`, `venza`).
- Las formas que coinciden con otra persona o modo, como `canta` (imperativo), siguen el presente.
- Las formas de 1.ª y 3.ª del singular del imperfecto, el condicional y el subjuntivo no se etiquetan, porque la misma forma sirve para ambas.
- El imperfecto lleva `is:Aspect=Imp`, pero el pretérito no lleva `is:Aspect=Perf`.
- No todos los nombres y adjetivos tienen género: queda vacío si vale para los dos (`artista`), si las listas se contradicen o si no lo dicen. `CORRECCIONES` solo cubre las palabras revisadas.
- Las formas irregulares que figuran como entrada suelta no devuelven el infinitivo (`fuimos` da `st:fuimos`).
- Se quedan sin etiqueta las listas que mezclan categorías: expresiones, frases, locuciones, nombres compuestos y aumentativos y diminutivos.
- Tampoco la llevan las contracciones (`al`, `del`), que en Universal Dependencies son dos palabras, ni las abreviaturas, que toman la categoría de la palabra entera.
- `PROPN` solo cubre los topónimos y las siglas y nombres propios de su lista; otros nombres propios pueden quedar sin etiqueta.

## Generar

Hace falta Node 22 y conexión a internet: descarga las fuentes de rla-es en `tools/work` y deja los paquetes en `dist`.

```sh
yarn install
yarn build
yarn test
```

Las pruebas del paquete generado necesitan Python 3 y `libhunspell-1.7` (Linux o WSL):

```sh
python3 -I tools/pruebas_hunspell.py tools/work dist/es_ES-morfologico-0.2.0.zip
```

Para publicar una versión: pon el número en `package.json`, anótala en `CHANGELOG.md` y sube la etiqueta `v<versión>`. GitHub Actions genera los paquetes, los prueba y crea la release.

## Licencia

El código de este repositorio es [GPL 3 o posterior](LICENSE). El diccionario generado se distribuye como rla-es (obra de Santiago Bosio y colaboradores): GPL 3 o posterior, LGPL 3 o posterior o MPL 1.1 o posterior, a tu elección; los paquetes incluyen los textos.
