const fs = require("fs").promises;
const path = require("path");
const Zip = require("adm-zip");
const { WORK, LOCALE, TAG } = require("./addmorph");
const { version, author, homepage } = require("../package.json");

const DIST = path.join(__dirname, "..", "dist");
const NOMBRE = `${LOCALE}-morfologico-${version}`;

// Lista de rla-es -> categoría universal (UPOS de Universal Dependencies). Sin etiqueta antes que mal
// etiquetadas: Expresiones, Frases, Locuciones, NombresCompuestos y AumentativosDiminutivos mezclan
// categorías, y para UD las Contracciones son dos palabras y las Abreviaturas toman la de la palabra entera
const CATEGORIAS = [
    [/^Nombres(Comunes|Ambiguos|Femeninos|Masculinos|MasculinosFemeninos)$/, "NOUN"],
    [/^(NombresPropiosSiglas$|toponimos-)/, "PROPN"],
    [/^Adjetivos$/, "ADJ"],
    [/^Adverbios$/, "ADV"],
    [/^(Verbos|ConjugacionesIrregulares$|ParticipiosIrregulares$)/, "VERB"],
    [/^Articulos$/, "DET"],
    [/^Pronombres$/, "PRON"],
    [/^Preposiciones$/, "ADP"],
    [/^Conjunciones$/, "CONJ"],
    [/^(Interjecciones|Onomatopeyas)$/, "INTJ"],
];

// UD separa las conjunciones en CCONJ (estas) y SCONJ (el resto de la lista)
const COORDINANTES = new Set("y e et ni nin ne nen o ó u pero empero mas sino".split(" "));

// Lo mismo que hace rla-es al juntar las listas: fuera comentarios y espacios sobrantes
const limpiar = (linea) => linea.replace(/^#.*|[ \t]+#.*/, "").replace(/ {2,}/g, " ").trim();

// Cada entrada del .dic recibe un po: por cada categoría de las listas que tienen esa misma línea
const etiquetar = (dic, listas) => {
    const etiquetas = new Map();
    for (const [nombre, texto] of listas) {
        const categoria = CATEGORIAS.find(([patron]) => patron.test(nombre))?.[1];
        if (!categoria) continue;
        for (const entrada of texto.split("\n").map(limpiar).filter(Boolean)) {
            const upos = categoria !== "CONJ" ? categoria : COORDINANTES.has(entrada) ? "CCONJ" : "SCONJ";
            etiquetas.set(entrada, (etiquetas.get(entrada) ?? new Set()).add(upos));
        }
    }
    const [total, ...entradas] = dic.split("\n").map((linea) => linea.trim()).filter(Boolean);
    const marcadas = entradas.map((entrada) => {
        if (!etiquetas.has(entrada)) return entrada;
        return `${entrada}\t${[...etiquetas.get(entrada)].sort().map((c) => `po:${c}`).join(" ")}`;
    });
    return [total, ...marcadas].join("\n") + "\n";
};

const LEEME = `Diccionario ${LOCALE} para Hunspell con análisis morfológico, versión ${version}
${homepage}

Obra derivada de rla-es ${TAG} (https://github.com/sbosio/rla-es), iniciado por Santiago
Bosio y mantenido por sus colaboradores. Cambios sobre el original:

- Se corrigen siete adverbios mal escritos.
- Se añade la categoría gramatical (po:) a las entradas según su lista de origen, con las
  etiquetas universales (UPOS) de Universal Dependencies.

Se distribuye, como el original, bajo GPL 3 o posterior, LGPL 3 o posterior o
MPL 1.1 o posterior, a su elección. Ver LICENSE.md y la carpeta LICENSE.
`;

const XML = `<?xml version="1.0" encoding="UTF-8"?>\n`;

// Identificador y nodo propios para no pisar la extensión de rla-es
const DESCRIPTION = `${XML}<description xmlns="http://openoffice.org/extensions/description/2006" xmlns:d="http://openoffice.org/extensions/description/2006" xmlns:xlink="http://www.w3.org/1999/xlink">
    <version value="${version}"/>
    <identifier value="io.github.imigueldiaz.dicts.${LOCALE}.morfologico"/>
    <display-name>
        <name lang="es">Español (España) con análisis morfológico</name>
        <name lang="en">Spanish (Spain) spelling with morphology</name>
    </display-name>
    <platform value="all"/>
    <dependencies>
        <OpenOffice.org-minimal-version value="3.0" d:name="OpenOffice.org 3.0"/>
    </dependencies>
    <publisher>
        <name xlink:href="${homepage}" lang="es">${author}</name>
    </publisher>
</description>
`;

const DICTIONARIES = `${XML}<oor:component-data xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" oor:name="Linguistic" oor:package="org.openoffice.Office">
    <node oor:name="ServiceManager">
        <node oor:name="Dictionaries">
            <node oor:name="HunSpellDic_${LOCALE}_morfologico" oor:op="fuse">
                <prop oor:name="Locations" oor:type="oor:string-list">
                    <value>%origin%/${LOCALE}.aff %origin%/${LOCALE}.dic</value>
                </prop>
                <prop oor:name="Format" oor:type="xs:string">
                    <value>DICT_SPELL</value>
                </prop>
                <prop oor:name="Locales" oor:type="oor:string-list">
                    <value>${LOCALE.replace("_", "-")}</value>
                </prop>
            </node>
        </node>
    </node>
</oor:component-data>
`;

const MANIFEST = `${XML}<!DOCTYPE manifest:manifest PUBLIC "-//OpenOffice.org//DTD Manifest 1.0//EN" "Manifest.dtd">
<manifest:manifest xmlns:manifest="http://openoffice.org/2001/manifest">
    <manifest:file-entry manifest:media-type="application/vnd.sun.star.configuration-data" manifest:full-path="dictionaries.xcu"/>
</manifest:manifest>
`;

// Deja en `destino` el .zip (.aff y .dic) y el .oxt para LibreOffice, ambos con sus licencias
const empaquetar = async(work, destino) => {
    const palabras = path.join(work, "palabras");
    const listas = [];
    for (const fichero of await fs.readdir(palabras, { recursive: true })) {
        if (!fichero.endsWith(".txt")) continue;
        listas.push([path.basename(fichero, ".txt"), await fs.readFile(path.join(palabras, fichero), "utf8")]);
    }

    const comunes = {
        [`${LOCALE}.aff`]: await fs.readFile(path.join(work, `${LOCALE}.aff`)),
        [`${LOCALE}.dic`]: etiquetar(await fs.readFile(path.join(work, `${LOCALE}.dic`), "utf8"), listas),
        [`README_${LOCALE}.txt`]: LEEME,
    };
    const licencias = path.join(work, "licencias");
    for (const fichero of await fs.readdir(licencias, { recursive: true, withFileTypes: true })) {
        if (!fichero.isFile()) continue;
        const ruta = path.join(fichero.parentPath, fichero.name);
        comunes[path.relative(licencias, ruta).replaceAll("\\", "/")] = await fs.readFile(ruta);
    }

    const extension = {
        ...comunes,
        "description.xml": DESCRIPTION,
        "dictionaries.xcu": DICTIONARIES,
        "META-INF/manifest.xml": MANIFEST,
    };
    await fs.mkdir(destino, { recursive: true });
    for (const [sufijo, contenido] of [["zip", comunes], ["oxt", extension]]) {
        const zip = new Zip();
        for (const [nombre, datos] of Object.entries(contenido)) zip.addFile(nombre, Buffer.from(datos));
        zip.writeZip(path.join(destino, `${NOMBRE}.${sufijo}`));
    }
};

if (require.main === module) {
    empaquetar(WORK, DIST).then(() => console.log(`Paquetes ${NOMBRE} en ${DIST}`));
}

module.exports = { etiquetar, empaquetar };
