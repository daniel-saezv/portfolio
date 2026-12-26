import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const raiz = join(import.meta.dirname, "..", "site");
const puerto = Number(process.env.PORT ?? 8080);
const tipos = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

createServer(async (peticion, respuesta) => {
  try {
    const ruta = normalize(decodeURIComponent(new URL(peticion.url, "http://local").pathname));
    const archivo = join(raiz, ruta.endsWith("/") || ruta.endsWith("\\") ? `${ruta}index.html` : ruta);
    const contenido = await readFile(archivo);
    respuesta.writeHead(200, { "content-type": tipos[extname(archivo)] ?? "application/octet-stream" });
    respuesta.end(contenido);
  } catch {
    respuesta.writeHead(404).end();
  }
}).listen(puerto, "127.0.0.1", () => console.log(`http://localhost:${puerto}`));
