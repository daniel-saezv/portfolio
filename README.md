# Portfolio

Sitio personal de **Daniel Saez** con las secciones **Sobre mí**, **Habilidades**, **Proyectos** y **Enlaces**: [daniel-saezv.github.io/portfolio](https://daniel-saezv.github.io/portfolio/).

HTML, CSS y JavaScript nativos, sin build, sin dependencias en runtime y sin peticiones a terceros.

## Desarrollo

```bash
bash scripts/setup
npm start
npm test
```

`npm start` sirve el sitio en [localhost:8080](http://localhost:8080). `npm test` ejecuta Playwright y axe en escritorio y móvil.

## Estructura

| Ruta | Uso |
| --- | --- |
| `site/` | Sitio publicado |
| `site/brote.js` | Mascota: saltos entre títulos |
| `site/arte/` | Ilustraciones SVG |
| `site/fuentes/` | Fraunces y Nunito recortadas, con su licencia OFL |
| `tests/` | Pruebas de comportamiento y servidor local |
| `design/` | Especificación y capturas de la versión 1 |

## Despliegue

Cada push a `main` publica `site/` con [`deploy.yml`](.github/workflows/deploy.yml).
