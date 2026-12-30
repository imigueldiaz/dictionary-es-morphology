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

// Las generales van a `destino` y las de LOCALE a `destino/LOCALE`: comparten nombres
const extraerListas = (zip, destino) => {
    const lista = new RegExp(`^${SRCROOT}/palabras/RAE/(l10n/${LOCALE}/)?[^/]+\\.txt$`);
    const carpetas = new Set();
    for (const entrada of zip.getEntries()) {
        const encaja = entrada.entryName.match(lista);
        if (!encaja) continue;
        const carpeta = encaja[1] ? path.join(destino, LOCALE) : destino;
        zip.extractEntryTo(entrada, carpeta, false, true);
        carpetas.add(carpeta);
    }
    if (carpetas.size < 2) throw new Error(`Faltan listas de palabras en ${TAG}.zip`);
};

const descargarFuentes = async() => {
    await fs.rm(WORK, { recursive: true, force: true });
    await fs.mkdir(WORK, { recursive: true });

    await descargar(URLOXT, path.join(WORK, `${LOCALE}.oxt`));
    await descargar(URLSRC, path.join(WORK, `${TAG}.zip`));

    let zip = new Zip(path.join(WORK, `${LOCALE}.oxt`));
    zip.extractEntryTo(`${LOCALE}.aff`, WORK, true, true);
    zip.extractEntryTo(`${LOCALE}.dic`, WORK, true, true);

    zip = new Zip(path.join(WORK, `${TAG}.zip`));
    extraerListas(zip, path.join(WORK, "palabras"));

    zip.extractEntryTo(
        `${SRCROOT}/afijos/l10n/${LOCALE}/afijos.txt`,
        WORK,
        false,
        true,
        false, // keepOriginalPermission
        `afijos-${LOCALE}.txt`
    );

    await fs.unlink(path.join(WORK, `${LOCALE}.oxt`));
    await fs.unlink(path.join(WORK, `${TAG}.zip`));
};

if (require.main === module) {
    console.log("Descargando las fuentes y descomprimiendo ficheros necesarios...");
    descargarFuentes();
}

module.exports = { extraerListas };