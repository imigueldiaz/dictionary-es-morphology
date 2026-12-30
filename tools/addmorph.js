const descargar = require("./descargar");
const fs = require("fs").promises;
const path = require("path");
const Zip = require("adm-zip");
const REPOSITORY = "https://github.com/sbosio/rla-es";
const TAG = "v2.9";
const LOCALE = "es_ES";
// Junto al script, no en la carpeta desde la que se lanza: se borra al empezar
const WORK = path.join(__dirname, "work");
// Carpeta raíz dentro del zip de fuentes: rla-es-<versión sin la "v">
const SRCROOT = `rla-es-${TAG.slice(1)}/ortografia`;

const URLOXT = `${REPOSITORY}/releases/download/${TAG}/${LOCALE}.oxt`;
const URLSRC = `${REPOSITORY}/archive/refs/tags/${TAG}.zip`;

// Cada grupo va a `destino/<grupo>` y sus listas de LOCALE a `destino/<grupo>/LOCALE`: comparten nombres
const extraerListas = (zip, destino) => {
    const lista = new RegExp(`^${SRCROOT}/palabras/(RAE|noRAE|toponimos)/(l10n/${LOCALE}/)?[^/]+\\.txt$`);
    const carpetas = new Set();
    for (const entrada of zip.getEntries()) {
        const encaja = entrada.entryName.match(lista);
        if (!encaja) continue;
        const carpeta = path.join(destino, encaja[1], encaja[2] ? LOCALE : "");
        zip.extractEntryTo(entrada, carpeta, false, true);
        carpetas.add(carpeta);
    }
    // Tres grupos, cada uno con listas generales y de LOCALE
    if (carpetas.size < 6) throw new Error(`Faltan listas de palabras en ${TAG}.zip`);
};

// La triple licencia del diccionario; la LGPL 2.1 es del tesauro, que no se distribuye
const extraerLicencias = (zip, destino) => {
    for (const nombre of ["LICENSE.md", "LICENSE/GPLv3.txt", "LICENSE/LGPLv3.txt", "LICENSE/MPL-1.1.txt"]) {
        const entrada = zip.getEntry(`rla-es-${TAG.slice(1)}/${nombre}`);
        if (!entrada) throw new Error(`Falta ${nombre} en ${TAG}.zip`);
        zip.extractEntryTo(entrada, path.join(destino, path.dirname(nombre)), false, true);
    }
};

// Faltas que rla-es v2.9 trae en noRAE/Adverbios.txt. "" = la forma correcta ya está, se borra
const CORRECCIONES = new Map([
    ["caústicamente", "cáusticamente"],
    ["enrredosamente", "enredosamente"],
    ["exhuberantemente", "exuberantemente"],
    ["futilmente", "fútilmente"],
    ["ligítimamente", ""],
    ["respetusamente", ""],
    ["unicamente", ""],
]);

const corregir = (lineas) => lineas
    .filter((linea) => CORRECCIONES.get(linea) !== "")
    .map((linea) => CORRECCIONES.get(linea) ?? linea);

// La primera línea de un .dic es el número de entradas: se recalcula
const corregirDic = (texto) => {
    const entradas = corregir(texto.split("\n").slice(1)).filter(Boolean);
    return [entradas.length, ...entradas].join("\n") + "\n";
};

// Las listas de palabras conservan la cabecera y las líneas en blanco
const corregirLista = (texto) => corregir(texto.split("\n")).join("\n");

const corregirFichero = async(fichero, correccion) =>
    fs.writeFile(fichero, correccion(await fs.readFile(fichero, "utf8")));

const descargarFuentes = async() => {
    await fs.rm(WORK, { recursive: true, force: true });
    await fs.mkdir(WORK, { recursive: true });

    await descargar(URLOXT, path.join(WORK, `${LOCALE}.oxt`));
    await descargar(URLSRC, path.join(WORK, `${TAG}.zip`));

    let zip = new Zip(path.join(WORK, `${LOCALE}.oxt`));
    zip.extractEntryTo(`${LOCALE}.aff`, WORK, true, true);
    zip.extractEntryTo(`${LOCALE}.dic`, WORK, true, true);
    await corregirFichero(path.join(WORK, `${LOCALE}.dic`), corregirDic);

    zip = new Zip(path.join(WORK, `${TAG}.zip`));
    extraerListas(zip, path.join(WORK, "palabras"));
    await corregirFichero(path.join(WORK, "palabras", "noRAE", "Adverbios.txt"), corregirLista);

    zip.extractEntryTo(
        `${SRCROOT}/afijos/l10n/${LOCALE}/afijos.txt`,
        WORK,
        false,
        true,
        false, // keepOriginalPermission
        `afijos-${LOCALE}.txt`
    );

    extraerLicencias(zip, path.join(WORK, "licencias"));

    await fs.unlink(path.join(WORK, `${LOCALE}.oxt`));
    await fs.unlink(path.join(WORK, `${TAG}.zip`));
};

if (require.main === module) {
    console.log("Descargando las fuentes y descomprimiendo ficheros necesarios...");
    descargarFuentes();
}

module.exports = { WORK, LOCALE, TAG, extraerListas, extraerLicencias, corregirDic, corregirLista };