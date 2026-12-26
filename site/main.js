import { mostrarActividad } from "./actividad.js";
import { crearBrote } from "./brote.js";

const enlaces = new Map(
  [...document.querySelectorAll(".barra a")].map((enlace) => [enlace.hash.slice(1), enlace]),
);
const secciones = [...enlaces.keys()].map((id) => document.getElementById(id));
const perchaDe = (seccion) => seccion.querySelector("[data-percha]");

let activa = secciones[0];
let destino = null;

const brote = crearBrote(document.getElementById("brote"), perchaDe(activa));

const marcar = (seccion) => {
  enlaces.get(activa.id).removeAttribute("aria-current");
  enlaces.get(seccion.id).setAttribute("aria-current", "true");
  activa = seccion;
};

const activar = (seccion, desplazamientoFinal) => {
  if (seccion === activa) return;
  marcar(seccion);
  brote.irA(perchaDe(seccion), desplazamientoFinal);
};

const seccionEnPantalla = () => {
  const linea = innerHeight * 0.45;
  return secciones.findLast((seccion) => seccion.getBoundingClientRect().top <= linea) ?? secciones[0];
};

const observador = new IntersectionObserver(
  () => {
    const actual = seccionEnPantalla();
    if (destino && destino !== actual) return;
    destino = null;
    activar(actual);
  },
  { rootMargin: "-45% 0px -55%" },
);

for (const [id, enlace] of enlaces) {
  enlace.addEventListener("click", (evento) => {
    if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    const seccion = document.getElementById(id);
    const maximo = document.documentElement.scrollHeight - innerHeight;
    destino = seccion === seccionEnPantalla() ? null : seccion;
    activar(seccion, Math.min(seccion.getBoundingClientRect().top + scrollY, maximo));
  });
}

const soltarDestino = () => {
  destino = null;
  activar(seccionEnPantalla());
};
for (const evento of ["wheel", "touchmove", "keydown"]) {
  addEventListener(evento, () => {
    brote.soltar();
    soltarDestino();
  }, { passive: true });
}
addEventListener("scrollend", soltarDestino);

marcar(activa);
for (const seccion of secciones) observador.observe(seccion);
document.getElementById("anio").textContent = new Date().getFullYear();
mostrarActividad(
  document.getElementById("actividad"),
  document.getElementById("fruto"),
  document.getElementById("actividad-aviso"),
);
