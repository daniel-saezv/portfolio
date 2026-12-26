const ANTICIPACION = 110;
const DURACION_BOTE = 380;
const DISTANCIA_POR_BOTE = 340;
const REPOSO_SCROLL = 100;
const HUECO_SOBRE_LETRA = 0.24;
const PIES = 0.94;

const suavizar = (t) => t * t * (3 - 2 * t);
const limitar = (valor, min, max) => Math.min(max, Math.max(min, valor));

export function crearBrote(elemento, percha) {
  const cuerpo = elemento.querySelector("svg");
  const pupilas = elemento.querySelector(".brote__pupilas");
  const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)");
  let fotograma = 0;
  let posicion = null;
  let previsto;

  const perchaEnPantalla = () => {
    const caja = percha.getBoundingClientRect();
    const letra = parseFloat(getComputedStyle(percha).fontSize);
    return { x: caja.left, y: caja.top + letra * HUECO_SOBRE_LETRA - elemento.offsetWidth * PIES };
  };

  const pintar = ({ x, y }) => {
    elemento.style.transform = `translate(${x}px, ${y}px)`;
  };

  const posar = () => {
    cancelAnimationFrame(fotograma);
    fotograma = 0;
    elemento.classList.remove("brote--salto");
    const { x, y } = perchaEnPantalla();
    pintar({ x: x + scrollX, y: y + scrollY });
  };

  const aplastar = (escalas, duration) =>
    cuerpo.animate({ transform: escalas, easing: "ease-out" }, { duration });

  const saltar = (desplazamientoFinal) => {
    if (sinMovimiento.matches) return posar();

    const alto = elemento.offsetHeight;
    const enBorde = ({ x, y }) => ({ x, y: limitar(y, -alto * 1.6, innerHeight + alto) });
    const enVuelo = fotograma !== 0;
    const { left, top } = elemento.getBoundingClientRect();
    const origen = enBorde(enVuelo ? posicion : { x: left, y: top });

    previsto = desplazamientoFinal;
    const destino = () => {
      const { x, y } = perchaEnPantalla();
      return enBorde({ x, y: previsto === undefined ? y : y + scrollY - previsto });
    };

    const distancia = Math.hypot(destino().x - origen.x, destino().y - origen.y);
    const botes = limitar(Math.ceil(distancia / DISTANCIA_POR_BOTE), 1, 3);
    const duracion = botes * DURACION_BOTE;
    const altura = alto * limitar(0.45 + distancia / botes / 500, 0.5, 1.1);
    const desvio = limitar(Math.min(origen.x, destino().x) - 4, 0, alto * 0.9) * (distancia > alto * 2);

    let inicio = null;
    let ultimoScroll = scrollY;
    let ultimoCambio = -Infinity;
    let aterrizado = false;

    const avanzar = (ahora) => {
      if (sinMovimiento.matches) return posar();
      inicio ??= ahora + (enVuelo ? 0 : ANTICIPACION);
      if (scrollY !== ultimoScroll) {
        ultimoScroll = scrollY;
        ultimoCambio = ahora;
      }
      const progreso = limitar((ahora - inicio) / duracion, 0, 1);
      const avance = suavizar(progreso);
      const fin = destino();
      const bote = Math.abs(Math.sin(progreso * botes * Math.PI));
      posicion = {
        x: origen.x + (fin.x - origen.x) * avance - desvio * Math.sin(progreso * Math.PI),
        y: origen.y + (fin.y - origen.y) * avance - altura * bote,
      };
      pintar(posicion);

      if (progreso === 1 && !aterrizado) {
        aterrizado = true;
        aplastar(["scale(1.2, .78)", "scale(.94, 1.07)", "scale(1)"], 340);
      }
      const scrollQuieto = ahora - ultimoCambio > REPOSO_SCROLL;
      if (aterrizado && (previsto === undefined || scrollQuieto)) return posar();
      fotograma = requestAnimationFrame(avanzar);
    };

    cancelAnimationFrame(fotograma);
    posicion = origen;
    elemento.classList.add("brote--salto");
    pintar(origen);
    if (!enVuelo) aplastar(["scale(1)", "scale(1.14, .84)", "scale(.9, 1.12)", "scale(1)"], ANTICIPACION * 3);
    fotograma = requestAnimationFrame(avanzar);
  };

  const mirar = ({ clientX, clientY }) => {
    if (sinMovimiento.matches) return;
    const caja = elemento.getBoundingClientRect();
    const dx = clientX - caja.left - caja.width / 2;
    const dy = clientY - caja.top - caja.height / 2;
    const lejania = Math.hypot(dx, dy) || 1;
    pupilas.style.transform = `translate(${(dx / lejania) * 1.4}px, ${(dy / lejania) * 1.4}px)`;
  };

  elemento.hidden = false;
  posar();
  elemento.addEventListener("click", () => saltar());
  if (matchMedia("(hover: hover)").matches) {
    addEventListener("pointermove", mirar, { passive: true });
  }
  new ResizeObserver(() => fotograma || posar()).observe(document.body);
  document.fonts.ready.then(() => fotograma || posar());

  return {
    irA(nuevaPercha, desplazamientoFinal) {
      percha = nuevaPercha;
      saltar(desplazamientoFinal);
    },
    soltar() {
      if (fotograma && previsto !== undefined) saltar();
    },
  };
}
