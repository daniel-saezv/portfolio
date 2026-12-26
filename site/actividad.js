const USUARIO = "daniel-saezv";
const API = "https://api.github.com";
const REPOSITORIOS = 3;
const CANDIDATOS = 6;
const TIPO_DE_COMMIT = /^(build|chore|ci|docs|feat|fix|perf|refactor|style|test)(\([^)]*\))?!?:\s*/i;
const UNIDADES = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

const relativo = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

const haceCuanto = (fecha) => {
  const segundos = (new Date(fecha) - Date.now()) / 1000;
  const [unidad, tamano] = UNIDADES.find(([, tamano]) => Math.abs(segundos) >= tamano) ?? UNIDADES.at(-1);
  return relativo.format(Math.trunc(segundos / tamano), unidad);
};

const pedir = async (ruta) => {
  const respuesta = await fetch(API + ruta, { signal: AbortSignal.timeout(8000) });
  if (!respuesta.ok) throw new Error(`GitHub respondió ${respuesta.status}`);
  return respuesta.json();
};

const titular = (mensaje) => {
  const lineas = mensaje.split(/\r?\n/).filter(Boolean);
  const titulo = lineas[0]?.startsWith("Merge pull request") ? lineas[1] : lineas[0];
  if (!titulo || titulo.startsWith("Merge ")) return null;
  const limpio = titulo.replace(TIPO_DE_COMMIT, "").replace(/\s*\(#\d+\)$/, "");
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
};

const ultimoTrabajo = async ({ full_name, name, language, description, pushed_at }) => {
  const commits = await pedir(`/repos/${full_name}/commits?author=${USUARIO}&per_page=5`).catch(() => []);
  const ultimo = commits.find(({ commit }) => titular(commit.message));
  return {
    url: `https://github.com/${full_name}`,
    nombre: name,
    lenguaje: language,
    resumen: ultimo ? titular(ultimo.commit.message) : description,
    fecha: ultimo?.commit.author.date ?? pushed_at,
  };
};

const cargar = async () => {
  const repositorios = await pedir(`/users/${USUARIO}/repos?sort=pushed&per_page=100`);
  const propios = repositorios.filter(({ fork }) => !fork).slice(0, CANDIDATOS);
  const trabajos = await Promise.all(propios.map(ultimoTrabajo));
  return trabajos.sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, REPOSITORIOS);
};

export function mostrarActividad(lista, plantilla, aviso) {
  const crearFruto = ({ url, nombre, lenguaje, resumen, fecha }) => {
    const fruto = plantilla.content.cloneNode(true);
    const hora = fruto.querySelector("time");
    fruto.querySelector("a").href = url;
    fruto.querySelector("h3").textContent = nombre;
    fruto.querySelector(".fruto__resumen").textContent = resumen;
    fruto.querySelector(".fruto__lenguaje").textContent = lenguaje;
    hora.dateTime = fecha;
    hora.textContent = haceCuanto(fecha);
    return fruto;
  };

  const rellenar = async () => {
    try {
      const trabajos = await cargar();
      if (!trabajos.length) throw new Error("Sin repositorios públicos");
      lista.replaceChildren(...trabajos.map(crearFruto));
    } catch {
      lista.ariaHidden = "true";
      aviso.hidden = false;
    }
    lista.removeAttribute("aria-busy");
  };

  const vigia = new IntersectionObserver(
    ([entrada]) => {
      if (!entrada.isIntersecting) return;
      vigia.disconnect();
      rellenar();
    },
    { rootMargin: "100%" },
  );
  vigia.observe(lista);
}
