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

// Género y número (rasgos UD) van en las reglas y no en la entrada, porque las formas derivadas heredan
// los campos de la entrada. Banderas nuevas: copias con género del plural S, sufijos vacíos que dan el
// análisis de la forma base y NEEDAFFIX para que la base solo se analice a través de ellos
const PLURAL = { Masc: "①", Fem: "②" };
const BASE = [["", "Sing", "③"], ["Masc", "Sing", "④"], ["Fem", "Sing", "⑤"], ["Masc", "", "⑥"], ["Fem", "", "⑦"]];
const NECESITA_AFIJO = "‡";
const NUEVAS = [...Object.values(PLURAL), ...BASE.map(([, , bandera]) => bandera), NECESITA_AFIJO];

const rasgos = (genero, numero) => (genero ? ` is:Gender=${genero}` : "") + (numero ? ` is:Number=${numero}` : "");

const comprobarLibres = (texto) => {
    const usada = NUEVAS.find((bandera) => texto.includes(bandera));
    if (usada) throw new Error(`rla-es ya usa la bandera ${usada}`);
};

// Listas que dicen algo del género de sus entradas
const NOMINALES = /^(Nombres(Comunes|Ambiguos|Femeninos|Masculinos|MasculinosFemeninos)|Adjetivos|ParticipiosIrregulares)$/;

// Género de la forma base según una lista. Con G, la entrada es el masculino de un par
const generoSegun = (lista, conG) => {
    if (lista === "NombresFemeninos") return "Fem";
    if (lista === "NombresMasculinos") return "Masc";
    return conG && /^(NombresMasculinosFemeninos|Adjetivos|ParticipiosIrregulares)$/.test(lista) ? "Masc" : "";
};

// Tabla de correcciones: sustantivos de un solo género en España que las listas no permiten deducir
const CORRECCIONES = new Map([
    ...["mano", "foto", "moto", "excusa", "fecha", "funda", "gira", "comba", "jácara", "zona", "ronda", "nación",
        "polio"].map((palabra) => [palabra, "Fem"]),
    ...["mapa", "planeta", "tema", "aroma", "almíbar", "emblema", "epigrama", "cisma", "pijama", "honor", "color",
        "calor", "terciopelo", "yunque", "bote", "glande", "cutis", "clímax", "fénix", "acné", "maná",
        "miércoles"].map((palabra) => [palabra, "Masc"]),
]);

// Cambia las banderas de una entrada nominal para que sus formas lleven género y número
// shortcut: un homónimo con listas que discrepan queda sin género; separarlo pide duplicar la entrada
const flexionar = (entrada, listas) => {
    const [palabra, banderas = ""] = entrada.split("/");
    const conG = banderas.includes("G");
    const generos = new Set(listas.filter((l) => NOMINALES.test(l)).map((l) => generoSegun(l, conG)));
    if (!generos.size) return entrada;
    const unico = generos.size === 1 ? [...generos][0] : "";
    const genero = (!conG && CORRECCIONES.get(palabra)) || unico;
    const numero = /[GS]/.test(banderas) ? "Sing" : "";
    const base = BASE.find(([g, n]) => g === genero && n === numero)?.[2];
    if (!base) return entrada;
    const propias = genero ? banderas.replace("S", PLURAL[genero]) : banderas;
    return `${palabra}/${propias}${base}${NECESITA_AFIJO}`;
};

// Añade a las reglas G (femeninos), D (participios) y S (plurales) sus rasgos, y las banderas nuevas
const marcarAff = (aff) => {
    comprobarLibres(aff);
    const plurales = [];
    const lineas = aff.split(/\r?\n/).map((linea) => {
        const [tipo, bandera, , anadido, condicion] = linea.split(/\s+/);
        if (tipo !== "SFX" || !["G", "D", "S"].includes(bandera) || !condicion) return linea;
        const sufijo = anadido.split("/")[0];
        const numero = sufijo.endsWith("s") ? "Plur" : "Sing";
        if (bandera === "G") return linea + rasgos("Fem", numero);
        if (bandera === "D") return `${linea} is:VerbForm=Part${rasgos(/as?$/.test(sufijo) ? "Fem" : "Masc", numero)}`;
        plurales.push(linea.split(/\s+/).slice(2, 5).join(" "));
        return linea + rasgos("", "Plur");
    });
    const flag = lineas.findIndex((linea) => linea.trim() === "FLAG UTF-8");
    if (flag < 0) throw new Error("El .aff no declara FLAG UTF-8");
    lineas.splice(flag + 1, 0, `NEEDAFFIX ${NECESITA_AFIJO}`);
    for (const [genero, bandera] of Object.entries(PLURAL)) {
        lineas.push(`SFX ${bandera} Y ${plurales.length}`);
        for (const regla of plurales) lineas.push(`SFX ${bandera} ${regla}${rasgos(genero, "Plur")}`);
    }
    for (const [genero, numero, bandera] of BASE) {
        lineas.push(`SFX ${bandera} Y 1`, `SFX ${bandera} 0 0 .${rasgos(genero, numero)}`);
    }
    return lineas.join("\n") + "\n";
};

// Cada entrada del .dic recibe un po: por cada categoría de las listas que tienen esa misma línea,
// y las nominales, las banderas de género y número
const etiquetar = (dic, listas) => {
    comprobarLibres(dic);
    const origen = new Map();
    for (const [nombre, texto] of listas) {
        for (const entrada of texto.split("\n").map(limpiar).filter(Boolean)) {
            origen.set(entrada, [...(origen.get(entrada) ?? []), nombre]);
        }
    }
    const [total, ...entradas] = dic.split("\n").map((linea) => linea.trim()).filter(Boolean);
    const marcadas = entradas.map((entrada) => {
        const nombres = origen.get(entrada) ?? [];
        const upos = new Set();
        for (const nombre of nombres) {
            const categoria = CATEGORIAS.find(([patron]) => patron.test(nombre))?.[1];
            if (categoria === "CONJ") upos.add(COORDINANTES.has(entrada) ? "CCONJ" : "SCONJ");
            else if (categoria) upos.add(categoria);
        }
        if (!upos.size) return entrada;
        return `${flexionar(entrada, nombres)}\t${[...upos].sort().map((c) => `po:${c}`).join(" ")}`;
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
- Se añaden género, número y participio (is:Gender, is:Number, is:VerbForm) donde las listas
  lo permiten, con una tabla de correcciones. Para ello cambian reglas y banderas del .aff.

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
        [`${LOCALE}.aff`]: marcarAff(await fs.readFile(path.join(work, `${LOCALE}.aff`), "utf8")),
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

module.exports = { etiquetar, marcarAff, empaquetar };
