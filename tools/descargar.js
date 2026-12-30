const fs = require("fs").promises;

const descargar = async (uri, fichero) => {
    const res = await fetch(uri);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${uri}`);
    // arrayBuffer() rechaza si la descarga se corta: no queda un fichero a medias
    await fs.writeFile(fichero, Buffer.from(await res.arrayBuffer()));
};

module.exports = descargar;
