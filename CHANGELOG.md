# Cambios

## Sin publicar

- Persona, número, tiempo y modo (`is:Person`, `is:Number`, `is:Tense`, `is:Mood`) en el presente y el pretérito indicativo de verbos regulares.
- Persona, número, tiempo y modo también en el imperfecto, el futuro y el condicional de indicativo, y en el presente de subjuntivo. El imperfecto lleva `is:Aspect=Imp`. Las formas compartidas entre 1.ª y 3.ª del singular no se etiquetan.
- Añade `tools/README.md`, con la descripción de cada fichero de `tools/` y del flujo de build, pruebas y publicación.

## 0.1.0

Primera versión, a partir de rla-es v2.9.

- Categoría gramatical (`po:`) en las entradas de `es_ES.dic` según su lista de origen, con las etiquetas universales (UPOS) de Universal Dependencies.
- Género, número y participio (`is:Gender`, `is:Number`, `is:VerbForm`) en el análisis, con una tabla de correcciones para palabras como `mano`, `foto` o `mapa`.
- Corregidos siete adverbios mal escritos de `noRAE/Adverbios.txt`.
- Paquetes `.zip` (`.aff` y `.dic`) y `.oxt` para LibreOffice, con las licencias de rla-es.
