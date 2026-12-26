import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const AIRE_SOBRE_MAYUSCULA = 0.26;
const SECCIONES = ["sobre-mi", "habilidades", "proyectos", "enlaces"];

const hace = (horas) => new Date(Date.now() - horas * 3_600_000).toISOString();

const REPOSITORIOS = [
  { name: "copia", fork: true, pushed_at: hace(1) },
  { name: "antiguo", language: "Go", pushed_at: hace(2), mensajes: [[50, "fix(ci): arreglar algo (#7)"]] },
  { name: "reciente", language: "C#", pushed_at: hace(3), mensajes: [[2, "Merge branch 'main'"], [3, "Merge pull request #1 from a/b\r\n\r\n<img src=x onerror=alert(1)>"]] },
  { name: "vacio", language: null, description: "Sin commits", pushed_at: hace(400), mensajes: [] },
  { name: "de-bots", language: "Go", pushed_at: hace(1), mensajes: [[900, "no se ve"]] },
  { name: "raro", language: "Go", pushed_at: hace(500), mensajes: [[1, ""], [450, "no se ve"]] },
];

const cors = { "access-control-allow-origin": "*" };

test.beforeEach(({ context }) =>
  context.route("https://api.github.com/**", (ruta) => {
    const partes = new URL(ruta.request().url()).pathname.split("/");
    if (partes[1] === "users") {
      const json = REPOSITORIOS.map((repo) => ({ ...repo, full_name: `daniel-saezv/${repo.name}` }));
      return ruta.fulfill({ json, headers: cors });
    }
    const { mensajes } = REPOSITORIOS.find(({ name }) => name === partes[3]);
    if (!mensajes.length) return ruta.fulfill({ status: 409, json: {}, headers: cors });
    const json = mensajes.map(([horas, message]) => ({ commit: { message, author: { date: hace(horas) } } }));
    return ruta.fulfill({ json, headers: cors });
  }),
);

const enlaceDe = (page, id) => page.locator(`.barra a[href="#${id}"]`);

const distanciaALaPercha = (page, id) =>
  page.evaluate(([seccion, aire]) => {
    const brote = document.getElementById("brote").getBoundingClientRect();
    const titulo = document.querySelector(`#${seccion} [data-percha]`);
    const { left, top } = titulo.getBoundingClientRect();
    const letra = top + parseFloat(getComputedStyle(titulo).fontSize) * aire;
    return Math.hypot(brote.left - left, brote.bottom - letra);
  }, [id, AIRE_SOBRE_MAYUSCULA]);

async function esperarPosado(page, id) {
  await expect(enlaceDe(page, id)).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".barra [aria-current]")).toHaveCount(1);
  await expect(page.locator("#brote")).not.toHaveClass(/brote--salto/);
  await expect.poll(() => distanciaALaPercha(page, id)).toBeLessThan(12);
}

test("carga sin errores, sin más terceros que la API de GitHub y con poco peso", async ({ page, baseURL }) => {
  const errores = [];
  const externas = [];
  let bytes = 0;
  page.on("console", (mensaje) => mensaje.type() === "error" && errores.push(mensaje.text()));
  page.on("pageerror", (error) => errores.push(error.message));
  page.on("request", (peticion) => peticion.url().startsWith(baseURL) || externas.push(peticion.url()));
  page.on("response", async (respuesta) => {
    bytes += (await respuesta.body()).length;
  });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(errores).toEqual([]);
  expect(externas.filter((url) => !url.startsWith("https://api.github.com/"))).toEqual([]);
  expect(bytes).toBeLessThan(150_000);
});

test("la política de seguridad bloquea scripts y estilos en línea", async ({ page }) => {
  await page.goto("/");
  const ejecutado = await page.evaluate(() => {
    const script = document.createElement("script");
    try {
      script.textContent = "window.inyectado = true";
    } catch {
      return false;
    }
    document.body.append(script);
    return window.inyectado === true;
  });
  expect(ejecutado).toBe(false);
});

test("cumple las reglas de accesibilidad de axe", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await enlaceDe(page, "proyectos").click();
  await expect(page.locator(".fruto a")).toHaveCount(3);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test("el contenido cabe a cualquier ancho", async ({ page }) => {
  await page.goto("/");
  await enlaceDe(page, "proyectos").click();
  await expect(page.locator(".fruto a")).toHaveCount(3);
  for (const width of [320, 390, 640, 768, 1024, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const desbordados = await page.evaluate(() =>
      [...document.querySelectorAll("h1, h2, h3, h4, h5, p, .barra a, .hoja, .fruto a, .loma p, .loma span")]
        .filter((el) => {
          const caja = el.getBoundingClientRect();
          return caja.left < 0 || caja.right > innerWidth || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline";
        })
        .map((el) => el.textContent.trim()),
    );
    expect(desbordados, `a ${width} px`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test("ninguna habilidad queda tapada ni cortada al desplazarse", async ({ page }) => {
  for (const [width, height, letra] of [[320, 640, "100%"], [390, 844, "200%"], [768, 1024, "100%"], [1440, 900, "100%"], [2200, 1200, "100%"]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate((letra) => (document.documentElement.style.fontSize = letra), letra);
    const tapadas = await page.evaluate(async () => {
      const seccion = document.querySelector("#habilidades");
      const barra = document.querySelector(".barra").offsetHeight;
      const encontradas = new Set();
      const inicio = seccion.offsetTop - innerHeight;
      for (let y = inicio; y < seccion.offsetTop + seccion.offsetHeight; y += 60) {
        scrollTo({ top: y, behavior: "instant" });
        await new Promise((listo) => requestAnimationFrame(() => requestAnimationFrame(listo)));
        for (const texto of document.querySelectorAll(".loma p, .loma__etiqueta")) {
          const rango = document.createRange();
          rango.selectNodeContents(texto);
          for (const { left, right, top, bottom } of rango.getClientRects()) {
            for (const px of [left + 2, (left + right) / 2, right - 2]) {
              for (const py of [top + 4, bottom - 4]) {
                if (py < barra || py > innerHeight - 1) continue;
                const visible = document.elementsFromPoint(px, py).find((el) => !el.closest("#brote"))?.closest(".loma");
                if (visible !== texto.closest(".loma")) encontradas.add(texto.textContent);
              }
            }
          }
        }
      }
      return [...encontradas];
    });
    expect(tapadas, `a ${width} px con letra al ${letra}`).toEqual([]);
  }
});

test("el sol nunca queda detrás del texto", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1024, 768], [1200, 700], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const tapados = await page.evaluate(() => {
      const sol = document.querySelector(".sol").getBoundingClientRect();
      return [...document.querySelectorAll(".valle__texto > *")].filter((el) => {
        const texto = el.getBoundingClientRect();
        return texto.right > sol.left && texto.left < sol.right && texto.bottom > sol.top && texto.top < sol.bottom;
      }).length;
    });
    expect(tapados, `a ${width}x${height}`).toBe(0);
  }
});

test("la barra lleva a cada sección y Brote se posa en su título", async ({ page }) => {
  await page.goto("/");
  await esperarPosado(page, "sobre-mi");
  for (const id of [...SECCIONES.slice(1), "habilidades", "sobre-mi"]) {
    await enlaceDe(page, id).click();
    await esperarPosado(page, id);
    await expect(page.locator(`#${id} [data-percha]`)).toBeInViewport({ ratio: 1 });
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
  }
});

test("Brote no desaparece de la pantalla ni da tirones al navegar", async ({ page }) => {
  await page.goto("/");
  await esperarPosado(page, "sobre-mi");
  const recorrido = page.evaluate(
    () =>
      new Promise((resolver) => {
        const brote = document.getElementById("brote");
        const muestras = [];
        const inicio = performance.now();
        const medir = (ahora) => {
          const { left, top, bottom } = brote.getBoundingClientRect();
          muestras.push({ t: ahora, left, top, visible: bottom > 0 && top < innerHeight });
          if (ahora - inicio < 2500) requestAnimationFrame(medir);
          else resolver(muestras);
        };
        requestAnimationFrame(medir);
      }),
  );
  await enlaceDe(page, "enlaces").click();
  const muestras = await recorrido;
  expect(muestras.every((muestra) => muestra.visible)).toBe(true);
  const velocidades = muestras.slice(1).map((muestra, i) => {
    const previa = muestras[i];
    return Math.hypot(muestra.left - previa.left, muestra.top - previa.top) / Math.max(16, muestra.t - previa.t);
  });
  expect(Math.max(...velocidades)).toBeLessThan(4);
  await esperarPosado(page, "enlaces");
});

test("Brote sigue el desplazamiento manual en ambos sentidos", async ({ page }) => {
  await page.goto("/");
  for (const id of ["habilidades", "proyectos", "enlaces", "proyectos", "habilidades"]) {
    await page.locator(`#${id}`).evaluate((seccion) => {
      scrollTo({ top: seccion.getBoundingClientRect().top + scrollY, behavior: "instant" });
    });
    await esperarPosado(page, id);
  }
});

test("interrumpir la navegación deja a Brote en la sección visible", async ({ page, isMobile }) => {
  test.skip(isMobile, "la rueda solo existe en escritorio");
  await page.goto("/");
  await enlaceDe(page, "enlaces").click();
  await page.waitForTimeout(150);
  await page.mouse.move(700, 500);
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, -2000);
      return page.evaluate(() => scrollY);
    })
    .toBe(0);
  await esperarPosado(page, "sobre-mi");
});

test("abrir una sección en otra pestaña no altera la actual", async ({ page, context }) => {
  await page.goto("/");
  const nueva = context.waitForEvent("page");
  await enlaceDe(page, "enlaces").click({ modifiers: ["ControlOrMeta"] });
  await nueva;
  await esperarPosado(page, "sobre-mi");
});

test("Proyectos resume lo último de los repositorios públicos propios", async ({ page }) => {
  await page.goto("/");
  await enlaceDe(page, "proyectos").click();
  const frutos = page.locator(".fruto a");
  await expect(frutos).toHaveCount(3);
  await expect(frutos.locator("h3")).toHaveText(["reciente", "antiguo", "vacio"]);
  await expect(frutos.locator("time")).toHaveText(["hace 3 horas", "anteayer", "hace 2 semanas"]);
  await expect(frutos.locator(".fruto__resumen")).toHaveText([
    "<img src=x onerror=alert(1)>",
    "Arreglar algo",
    "Sin commits",
  ]);
  await expect(frutos.locator(".fruto__lenguaje")).toHaveText(["C#", "Go", ""]);
  await expect(frutos.first()).toHaveAttribute("href", "https://github.com/daniel-saezv/reciente");
});

test("si GitHub falla, Proyectos lo dice y conserva el enlace", async ({ page }) => {
  await page.route("https://api.github.com/**", (ruta) => ruta.fulfill({ status: 403, json: {}, headers: cors }));
  await page.goto("/");
  await enlaceDe(page, "proyectos").click();
  await expect(page.getByText("GitHub no responde ahora mismo.")).toBeVisible();
  await expect(page.locator(".fruto a")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Todos los repositorios" })).toBeVisible();
  await esperarPosado(page, "proyectos");
});

test("el foco siempre queda a la vista en ventanas bajas", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1024, height: 360 });
  await page.goto("/");
  await enlaceDe(page, "proyectos").press("Enter");
  await expect(page.locator(".fruto a")).toHaveCount(3);
  for (const destino of [...(await page.locator(".fruto a").all()), page.locator(".proyectos .hoja")]) {
    await page.keyboard.press("Tab");
    await expect(destino).toBeFocused();
    await expect(destino).toBeInViewport({ ratio: 0.9 });
  }
});

test("la página cabe con el tamaño de letra ampliado", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "24px";
  });
  for (const id of SECCIONES) await expect(enlaceDe(page, id)).toBeInViewport({ ratio: 1 });
  await enlaceDe(page, "proyectos").click();
  await expect(page.locator(".fruto a")).toHaveCount(3);
  for (const [width, letra] of [[360, 24], [768, 24], [320, 32], [768, 32], [1024, 32]]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate((tamano) => {
      document.documentElement.style.fontSize = `${tamano}px`;
    }, letra);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const cortados = await page.evaluate(() =>
      [...document.querySelectorAll("#habilidades p")]
        .filter((el) => el.scrollWidth > el.clientWidth)
        .map((el) => el.textContent.trim()),
    );
    expect(cortados, `a ${width} px`).toEqual([]);
  }
});

test("en pantallas altas la última sección también se activa", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1366 });
  await page.goto("/#enlaces");
  await esperarPosado(page, "enlaces");
  await page.keyboard.press("Shift");
  await esperarPosado(page, "enlaces");
});

test("volver atrás a mitad de la navegación marca la sección visible", async ({ page }) => {
  await page.goto("/");
  await enlaceDe(page, "enlaces").click();
  await page.waitForTimeout(150);
  await page.evaluate(() => history.back());
  let anterior;
  await expect
    .poll(async () => {
      const previo = anterior;
      anterior = await page.evaluate(() => scrollY);
      return anterior === previo;
    }, { intervals: [300] })
    .toBe(true);
  const visible = await page.evaluate(
    () => document.elementFromPoint(innerWidth / 2, innerHeight * 0.45).closest("section").id,
  );
  await esperarPosado(page, visible);
});

test("Brote se recoloca al cambiar el tamaño de la ventana", async ({ page }) => {
  await page.goto("/");
  await enlaceDe(page, "proyectos").click();
  await esperarPosado(page, "proyectos");
  await page.setViewportSize({ width: 600, height: 700 });
  await expect.poll(() => distanciaALaPercha(page, "proyectos")).toBeLessThan(12);
});

test("con movimiento reducido nada se anima y la navegación funciona", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await enlaceDe(page, "proyectos").click();
  await esperarPosado(page, "proyectos");
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("activar el movimiento reducido detiene un salto en curso", async ({ page }) => {
  await page.goto("/");
  await enlaceDe(page, "enlaces").click();
  await expect(page.locator("#brote")).toHaveClass(/brote--salto/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("#brote")).not.toHaveClass(/brote--salto/, { timeout: 200 });
});

test("los enlaces externos abren en otra pestaña, avisan y no filtran la ventana", async ({ page }) => {
  await page.goto("/");
  await enlaceDe(page, "proyectos").click();
  const externos = page.locator('a[href^="https://"]');
  await expect(externos).toHaveCount(6);
  for (const enlace of await externos.all()) {
    await expect(enlace).toHaveAttribute("target", "_blank");
    await expect(enlace).toHaveAttribute("rel", "noopener noreferrer");
    await expect(enlace).toHaveAccessibleName(/se abre en una pestaña nueva/);
  }
});

test.describe("sin JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("todo el contenido se lee", async ({ page }) => {
    await page.goto("/");
    for (const nombre of ["Daniel Saez", "Habilidades", "Proyectos", "Enlaces"]) {
      await expect(page.getByRole("heading", { name: nombre, exact: true })).toBeVisible();
    }
    await expect(page.locator("#brote")).toBeHidden();
    await expect(page.locator(".rama")).toBeHidden();
  });
});
