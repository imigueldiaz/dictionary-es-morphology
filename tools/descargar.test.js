const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const descargar = require("./descargar");

test("descargar: guarda lo completo y rechaza los fallos", async (t) => {
    const server = http.createServer((req, res) => {
        if (req.url === "/ok") return res.end("ok");
        if (req.url === "/cortada") {
            res.writeHead(200, { "Content-Length": 1000 });
            return res.write("medio", () => res.destroy());
        }
        res.writeHead(404).end();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "descargar-"));
    const fichero = path.join(dir, "salida");
    t.after(async () => {
        server.close();
        await fs.rm(dir, { recursive: true, force: true });
    });

    await descargar(`${base}/ok`, fichero);
    assert.equal(await fs.readFile(fichero, "utf8"), "ok");
    await assert.rejects(descargar(`${base}/no-existe`, fichero), /404/);
    await assert.rejects(descargar(`${base}/cortada`, fichero));

    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await assert.rejects(descargar(`${base}/ok`, fichero));
});
