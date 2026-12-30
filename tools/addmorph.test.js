const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const Zip = require("adm-zip");
const { extraerListas, corregirDic, corregirLista } = require("./addmorph");

test("corregirLista: corrige sin tocar cabecera ni líneas en blanco", () => {
    assert.equal(
        corregirLista("# Lista\n\nfutilmente\nunicamente\nabajo\n"),
        "# Lista\n\nfútilmente\nabajo\n"
    );
});

test("corregirDic: sustituye o borra las faltas y recalcula el total", () => {
    assert.equal(
        corregirDic("4\nfutilmente\nunicamente\núnicamente\nconstructor\n"),
        "3\nfútilmente\núnicamente\nconstructor\n"
    );
});

test("extraerListas: separa por grupo, y las generales de las de es_ES", async (t) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "listas-"));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));

    const listas = [
        "RAE/Nombres.txt",
        "RAE/l10n/es_ES/Nombres.txt",
        "noRAE/Nombres.txt",
        "noRAE/l10n/es_ES/Nombres.txt",
        "toponimos/toponimos-mundo.txt",
        "toponimos/l10n/es_ES/toponimos-ccaa.txt",
    ];
    const zip = new Zip();
    for (const nombre of [...listas, "RAE/Nombres.old", "RAE/l10n/es_AR/Otros.txt"]) {
        zip.addFile(`rla-es-2.9/ortografia/palabras/${nombre}`, Buffer.from(nombre));
    }
    extraerListas(new Zip(zip.toBuffer()), dir);

    const extraidos = await fs.readdir(dir, { recursive: true, withFileTypes: true });
    const ficheros = extraidos.filter((e) => e.isFile()).map((e) =>
        path.relative(dir, path.join(e.parentPath, e.name)).replaceAll("\\", "/"));
    const esperados = listas.map((l) => l.replace("l10n/", ""));
    assert.deepEqual(ficheros.sort(), esperados.sort());
    assert.equal(
        await fs.readFile(path.join(dir, "noRAE", "Nombres.txt"), "utf8"),
        "noRAE/Nombres.txt"
    );
    assert.throws(() => extraerListas(new Zip(), dir), /Faltan listas/);
});
