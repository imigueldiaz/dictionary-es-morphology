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

// Persona, número, tiempo y modo solo en verbos regulares. Clave: bandera, afijo y clase del infinitivo
// (ar, er, ir, o aei para [aei]r). Sin etiqueta: 1.ª y 3.ª del singular de imperfecto, condicional y
// subjuntivo (comparten forma), subjuntivo imperfecto, imperativo y formas con cambio ortográfico.
// shortcut: "canta" es también imperativo 2.ª persona, y "cantamos" (pres. y pret. de -ar) comparte forma: se etiqueta el presente.
const pres = (persona, numero) => ` is:Person=${persona} is:Number=${numero} is:Tense=Pres is:Mood=Ind`;
const pret = (persona, numero) => ` is:Person=${persona} is:Number=${numero} is:Tense=Past is:Mood=Ind`;
const imp = (persona, numero) => ` is:Person=${persona} is:Number=${numero} is:Tense=Past is:Aspect=Imp is:Mood=Ind`;
const fut = (persona, numero) => ` is:Person=${persona} is:Number=${numero} is:Tense=Fut is:Mood=Ind`;
const cnd = (persona, numero) => ` is:Person=${persona} is:Number=${numero} is:Mood=Cnd`;
const sub = (persona, numero) => ` is:Person=${persona} is:Number=${numero} is:Tense=Pres is:Mood=Sub`;
const VERBALES = {
    "R áis ar": pres(2, "Plur"), "E s ae": pres(2, "Sing"), "E 0 ae": pres(3, "Sing"), "E n ae": pres(3, "Plur"),
    "R mos aei": pres(1, "Plur"), "R éis er": pres(2, "Plur"), "R ís ir": pres(2, "Plur"),
    "E o ar": pres(1, "Sing"), "E o er": pres(1, "Sing"), "E zo er": pres(1, "Sing"), "E jo er": pres(1, "Sing"),
    "E o ir": pres(1, "Sing"), "E zo ir": pres(1, "Sing"), "E jo ir": pres(1, "Sing"), "E co ir": pres(1, "Sing"),
    "E es ir": pres(2, "Sing"), "E e ir": pres(3, "Sing"), "E en ir": pres(3, "Plur"),
    "R é ar": pret(1, "Sing"), "R ué ar": pret(1, "Sing"), "R üé ar": pret(1, "Sing"), "R qué ar": pret(1, "Sing"), "R cé ar": pret(1, "Sing"),
    "R ste ar": pret(2, "Sing"), "R ste ir": pret(2, "Sing"), "R ó ar": pret(3, "Sing"), "R ó ir": pret(3, "Sing"), "R yó ir": pret(3, "Sing"),
    "R steis ar": pret(2, "Plur"), "R steis ir": pret(2, "Plur"), "R ron ar": pret(3, "Plur"),
    "R eron ir": pret(3, "Plur"), "R yeron ir": pret(3, "Plur"),
    "R í er": pret(1, "Sing"), "R í ir": pret(1, "Sing"), "R iste er": pret(2, "Sing"), "R íste er": pret(2, "Sing"),
    "R ió er": pret(3, "Sing"), "R yó er": pret(3, "Sing"), "R imos er": pret(1, "Plur"), "R ímos er": pret(1, "Plur"),
    "R isteis er": pret(2, "Plur"), "R ísteis er": pret(2, "Plur"), "R ieron er": pret(3, "Plur"), "R yeron er": pret(3, "Plur"),
    "R bas ar": imp(2, "Sing"), "R ábamos ar": imp(1, "Plur"), "R abais ar": imp(2, "Plur"), "R ban ar": imp(3, "Plur"),
    "R ías er": imp(2, "Sing"), "R íamos er": imp(1, "Plur"), "R íais er": imp(2, "Plur"), "R ían er": imp(3, "Plur"),
    "R ías ir": imp(2, "Sing"), "R íamos ir": imp(1, "Plur"), "R íais ir": imp(2, "Plur"), "R ían ir": imp(3, "Plur"),
    "R é aei": fut(1, "Sing"), "R ás aei": fut(2, "Sing"), "R á aei": fut(3, "Sing"),
    "R emos aei": fut(1, "Plur"), "R éis aei": fut(2, "Plur"), "R án aei": fut(3, "Plur"),
    "R ías aei": cnd(2, "Sing"), "R íamos aei": cnd(1, "Plur"), "R íais aei": cnd(2, "Plur"), "R ían aei": cnd(3, "Plur"),
    "E es ar": sub(2, "Sing"), "E en ar": sub(3, "Plur"), "R emos ar": sub(1, "Plur"), "R éis ar": sub(2, "Plur"),
    "E as er": sub(2, "Sing"), "E amos er": sub(1, "Plur"), "E áis er": sub(2, "Plur"), "E an er": sub(3, "Plur"),
    "E as ir": sub(2, "Sing"), "E amos ir": sub(1, "Plur"), "E áis ir": sub(2, "Plur"), "E an ir": sub(3, "Plur"),
};
const claseDe = (condicion) => ({ "[aei]r": "aei", "[ae]r": "ae" })[condicion] ?? condicion.slice(-2);

// Añade a las reglas G (femeninos), D (participios) y S (plurales) sus rasgos, y las banderas nuevas
const marcarAff = (aff) => {
    comprobarLibres(aff);
    const plurales = [];
    const lineas = aff.split(/\r?\n/).map((linea) => {
        const [tipo, bandera, , anadido, condicion] = linea.split(/\s+/);
        if (tipo !== "SFX" || !condicion) return linea;
        const sufijo = anadido.split("/")[0];
        if (["R", "E"].includes(bandera)) return linea + (VERBALES[`${bandera} ${sufijo} ${claseDe(condicion)}`] ?? "");
        if (!["G", "D", "S"].includes(bandera)) return linea;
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
- Se añaden persona, número, tiempo y modo (is:Person, is:Number, is:Tense, is:Mood) a los
  verbos regulares: presente, pretérito, imperfecto, futuro y condicional de indicativo, y
  presente de subjuntivo. El imperfecto lleva además is:Aspect=Imp. Las formas que comparten
  sufijo entre personas (p. ej. cantaba, cantaría, cante) no se etiquetan.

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
