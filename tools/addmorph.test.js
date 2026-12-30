const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const Zip = require("adm-zip");
const { extraerListas } = require("./addmorph");

test("extraerListas: separa las generales de las de es_ES", async (t) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "listas-"));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));

    const zip = new Zip();
    for (const nombre of [
        "RAE/Nombres.txt",
        "RAE/Nombres.old",
        "RAE/l10n/es_ES/Nombres.txt",
        "RAE/l10n/es_AR/Otros.txt",
        "noRAE/Nombres.txt",
    ]) {
        zip.addFile(`rla-es-2.9/ortografia/palabras/${nombre}`, Buffer.from(nombre));
    }
    extraerListas(new Zip(zip.toBuffer()), dir);

    const extraidos = await fs.readdir(dir, { recursive: true });
    assert.deepEqual(
        extraidos.map((f) => f.replaceAll("\\", "/")).sort(),
        ["Nombres.txt", "es_ES", "es_ES/Nombres.txt"]
    );
    assert.equal(await fs.readFile(path.join(dir, "Nombres.txt"), "utf8"), "RAE/Nombres.txt");
    assert.throws(() => extraerListas(new Zip(), dir), /Faltan listas/);
});
