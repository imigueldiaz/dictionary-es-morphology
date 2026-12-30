const descargar = require("./descargar");
const fs = require("fs").promises;
const path = require("path");
const Zip = require("adm-zip");
const REPOSITORY = "https://github.com/sbosio/rla-es";
const TAG = "v2.6";
const LOCALE = "es_ES";
// Junto al script, no en la carpeta desde la que se lanza: se borra al empezar
const WORK = path.join(__dirname, "work");
// Carpeta raíz dentro del zip de fuentes: rla-es-<versión sin la "v">
const SRCROOT = `rla-es-${TAG.slice(1)}/ortografia`;

const URLOXT = `${REPOSITORY}/releases/download/${TAG}/${LOCALE}.oxt`;
const URLSRC = `${REPOSITORY}/archive/refs/tags/${TAG}.zip`;

const descargarFuentes = async() => {
    await fs.rm(WORK, { recursive: true, force: true });
    await fs.mkdir(WORK, { recursive: true });

    await descargar(URLOXT, path.join(WORK, `${LOCALE}.oxt`));
    await descargar(URLSRC, path.join(WORK, `${TAG}.zip`));

    let zip = new Zip(path.join(WORK, `${LOCALE}.oxt`));
    zip.extractEntryTo(`${LOCALE}.aff`, WORK, true, true);
    zip.extractEntryTo(`${LOCALE}.dic`, WORK, true, true);

    zip = new Zip(path.join(WORK, `${TAG}.zip`));
    zip.extractEntryTo(
        `${SRCROOT}/palabras/RAE/l10n/${LOCALE}/`,
        path.join(WORK, "palabras"),
        false,
        true
    );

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
console.log("Descargando las fuentes y descomprimiendo ficheros necesarios...");

descargarFuentes();