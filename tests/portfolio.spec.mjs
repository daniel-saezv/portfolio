import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const SECCIONES = ["sobre-mi", "habilidades", "proyectos", "enlaces"];

const enlaceDe = (page, id) => page.locator(`.barra a[href="#${id}"]`);

const distanciaALaPercha = (page, id) =>
  page.evaluate((seccion) => {
    const brote = document.getElementById("brote").getBoundingClientRect();
    const titulo = document.querySelector(`#${seccion} [data-percha]`).getBoundingClientRect();
    return Math.hypot(brote.left - titulo.left, brote.bottom - titulo.top);
  }, id);

async function esperarPosado(page, id) {
  await expect(enlaceDe(page, id)).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".barra [aria-current]")).toHaveCount(1);
  await expect(page.locator("#brote")).not.toHaveClass(/brote--salto/);
  await expect.poll(() => distanciaALaPercha(page, id)).toBeLessThan(35);
}

test("carga sin errores, sin peticiones a terceros y con poco peso", async ({ page, baseURL }) => {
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
  expect(externas).toEqual([]);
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
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test("el contenido cabe a cualquier ancho", async ({ page }) => {
  await page.goto("/");
  for (const width of [320, 390, 640, 768, 1024, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const desbordados = await page.evaluate(() =>
      [...document.querySelectorAll("h1, h2, h3, h4, h5, p, .barra a, .hoja, .piedra > span")]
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

test("el foco siempre queda a la vista en ventanas bajas", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1024, height: 360 });
  await page.goto("/");
  await enlaceDe(page, "proyectos").press("Enter");
  await expect(page).toHaveURL(/#proyectos$/);
  await page.keyboard.press("Tab");
  await expect(page.locator(".proyecto .hoja")).toBeFocused();
  await expect(page.locator(".proyecto .hoja")).toBeInViewport({ ratio: 1 });
});

test("la página cabe con el tamaño de letra ampliado", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "24px";
  });
  for (const id of SECCIONES) await expect(enlaceDe(page, id)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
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
  await expect.poll(() => distanciaALaPercha(page, "proyectos")).toBeLessThan(35);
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
  const externos = page.locator('a[href^="https://"]');
  await expect(externos).toHaveCount(3);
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
  });
});
