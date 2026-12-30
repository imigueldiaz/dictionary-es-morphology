const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const Zip = require("adm-zip");
const { etiquetar, empaquetar } = require("./empaquetar");
const { version } = require("../package.json");

test("etiquetar: una po: por categoría, línea a línea, y sin etiqueta si la lista no la dice", () => {
    const listas = [
        ["NombresComunes", "# Lista: Nombres\r\n\r\nalto/S\r\nvino/S  # la bebida\r\n"],
        ["Adjetivos", "alto/S\n"],
        ["VerbosIrregulares", "vino\n"],
        ["toponimos-provincias", "Araba \n"],
        ["Locuciones", "juntillas # en la loc. adv.\n"],
        ["Conjunciones", "pero\nporque\n"],
    ];
    assert.equal(
        etiquetar("7\nalto/S\nvino/S\nvino\nAraba \njuntillas\npero\nporque\n", listas),
        "7\nalto/S\tpo:ADJ po:NOUN\nvino/S\tpo:NOUN\nvino\tpo:VERB\nAraba\tpo:PROPN\njuntillas\n" +
            "pero\tpo:CCONJ\nporque\tpo:SCONJ\n"
    );
});

test("empaquetar: el zip lleva el diccionario y el oxt además la extensión", async (t) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "paquete-"));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    const ficheros = {
        "es_ES.aff": "SET UTF-8\n",
        "es_ES.dic": "1\ncasa/S\n",
        "palabras/noRAE/es_ES/NombresFemeninos.txt": "casa/S\n",
        "licencias/LICENSE.md": "licencias",
        "licencias/LICENSE/GPLv3.txt": "GPL",
    };
    for (const [nombre, texto] of Object.entries(ficheros)) {
        await fs.mkdir(path.dirname(path.join(dir, nombre)), { recursive: true });
        await fs.writeFile(path.join(dir, nombre), texto);
    }

    await empaquetar(dir, path.join(dir, "dist"));

    const abrir = (sufijo) => new Zip(path.join(dir, "dist", `es_ES-morfologico-${version}.${sufijo}`));
    const nombres = (zip) => zip.getEntries().map((e) => e.entryName).sort();
    const comunes = ["LICENSE.md", "LICENSE/GPLv3.txt", "README_es_ES.txt", "es_ES.aff", "es_ES.dic"];
    assert.deepEqual(nombres(abrir("zip")), [...comunes].sort());
    assert.deepEqual(
        nombres(abrir("oxt")),
        [...comunes, "META-INF/manifest.xml", "description.xml", "dictionaries.xcu"].sort()
    );
    assert.equal(abrir("oxt").readAsText("es_ES.dic"), "1\ncasa/S\tpo:NOUN\n");
});
