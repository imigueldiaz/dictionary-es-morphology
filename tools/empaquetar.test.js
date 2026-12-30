const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const Zip = require("adm-zip");
const { etiquetar, marcarAff, empaquetar } = require("./empaquetar");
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
        "7\nalto/S③‡\tpo:ADJ po:NOUN\nvino/S③‡\tpo:NOUN\nvino\tpo:VERB\nAraba\tpo:PROPN\njuntillas\n" +
            "pero\tpo:CCONJ\nporque\tpo:SCONJ\n"
    );
});

test("etiquetar: género y número según la lista, la G y la tabla de correcciones", () => {
    const listas = [
        ["NombresFemeninos", "casa/S\nfoto/S\n"],
        ["NombresMasculinos", "foto/S\nrey/GS\n"],
        ["NombresComunes", "mano/S\nartista/S\nmiércoles\nnadie\n"],
        ["Adjetivos", "niño/GS\n"],
    ];
    const [, ...entradas] = etiquetar(
        "8\ncasa/S\nfoto/S\nrey/GS\nmano/S\nartista/S\nmiércoles\nnadie\nniño/GS\n",
        listas
    ).trim().split("\n");
    assert.deepEqual(entradas.map((e) => e.split("\t")[0]), [
        "casa/②⑤‡", // femenino: el plural pasa a la copia de S con género
        "foto/②⑤‡", // las listas discrepan y decide la tabla
        "rey/G①④‡",
        "mano/②⑤‡", // nombre común en rla-es, femenino por la tabla
        "artista/S③‡", // género común: solo número
        "miércoles/⑥‡", // sin plural propio: solo género
        "nadie", // ni género ni número: igual que antes
        "niño/G①④‡",
    ]);
});

test("marcarAff: rasgos en G, D y S, plurales con género y sufijos vacíos", () => {
    const aff = "SET UTF-8\nFLAG UTF-8\nSFX S Y 1\nSFX S 0 s [aeo]\nSFX G Y 1\nSFX G o as o\n" +
        "SFX D Y 1\nSFX D ar ada/S ar\n";
    const lineas = marcarAff(aff).split("\n");
    for (const esperada of [
        "NEEDAFFIX ‡",
        "SFX S 0 s [aeo] is:Number=Plur",
        "SFX G o as o is:Gender=Fem is:Number=Plur",
        "SFX D ar ada/S ar is:VerbForm=Part is:Gender=Fem is:Number=Sing",
        "SFX ① 0 s [aeo] is:Gender=Masc is:Number=Plur",
        "SFX ② 0 s [aeo] is:Gender=Fem is:Number=Plur",
        "SFX ③ 0 0 . is:Number=Sing",
        "SFX ⑥ 0 0 . is:Gender=Masc",
    ]) {
        assert.ok(lineas.includes(esperada), esperada);
    }
    assert.throws(() => marcarAff("SET UTF-8\n"), /FLAG UTF-8/);
    assert.throws(() => marcarAff(`${aff}SFX ③ Y 0\n`), /bandera/);
});

test("marcarAff: persona, número, tiempo y modo solo en verbos regulares, con formas ambiguas sin etiqueta", () => {
    const aff = "SET UTF-8\nFLAG UTF-8\nSFX R Y 3\nSFX R ar áis ar\nSFX R ar é [^cguz]ar\nSFX R ar ó ar\n" +
        "SFX E Y 5\nSFX E ar o ar\nSFX E ar e ar\nSFX E r s [ae]r\nSFX E r 0 [ae]r\nSFX R 0 as ar\n" +
        "SFX R r ba ar\nSFX R r bas ar\nSFX R er ías er\nSFX R er ía er\nSFX R 0 é [aei]r\nSFX R 0 ía [aei]r\n" +
        "SFX R 0 ías [aei]r\nSFX E ar en [^cguz]ar\nSFX E er amos [^cg]er\nSFX E er a [^cg]er\nSFX R ar emos [^cguz]ar\n";
    const lineas = marcarAff(aff).split("\n");
    for (const esperada of [
        "SFX R ar áis ar is:Person=2 is:Number=Plur is:Tense=Pres is:Mood=Ind",
        "SFX R ar é [^cguz]ar is:Person=1 is:Number=Sing is:Tense=Past is:Mood=Ind",
        "SFX R ar ó ar is:Person=3 is:Number=Sing is:Tense=Past is:Mood=Ind",
        "SFX E ar o ar is:Person=1 is:Number=Sing is:Tense=Pres is:Mood=Ind",
        "SFX E r s [ae]r is:Person=2 is:Number=Sing is:Tense=Pres is:Mood=Ind",
        "SFX E r 0 [ae]r is:Person=3 is:Number=Sing is:Tense=Pres is:Mood=Ind",
        "SFX R r bas ar is:Person=2 is:Number=Sing is:Tense=Past is:Aspect=Imp is:Mood=Ind",
        "SFX R er ías er is:Person=2 is:Number=Sing is:Tense=Past is:Aspect=Imp is:Mood=Ind",
        "SFX R 0 é [aei]r is:Person=1 is:Number=Sing is:Tense=Fut is:Mood=Ind",
        "SFX R 0 ías [aei]r is:Person=2 is:Number=Sing is:Mood=Cnd",
        "SFX E ar en [^cguz]ar is:Person=3 is:Number=Plur is:Tense=Pres is:Mood=Sub",
        "SFX E er amos [^cg]er is:Person=1 is:Number=Plur is:Tense=Pres is:Mood=Sub",
        "SFX R ar emos [^cguz]ar is:Person=1 is:Number=Plur is:Tense=Pres is:Mood=Sub",
        "SFX E ar e ar",
        "SFX R 0 as ar",
        "SFX R r ba ar",
        "SFX R er ía er",
        "SFX R 0 ía [aei]r",
        "SFX E er a [^cg]er",
    ]) {
        assert.ok(lineas.includes(esperada), esperada);
    }
});

test("empaquetar: el zip lleva el diccionario y el oxt además la extensión", async (t) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "paquete-"));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    const ficheros = {
        "es_ES.aff": "SET UTF-8\nFLAG UTF-8\n",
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
    assert.equal(abrir("oxt").readAsText("es_ES.dic"), "1\ncasa/②⑤‡\tpo:NOUN\n");
});
