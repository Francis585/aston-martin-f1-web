/* =========================================================
   /api/f1?p=<ruta>[&limit=&offset=] — puente hacia la API de F1
   La web llama a su propio dominio y Vercel hace la petición a
   jolpica: así no depende de que el visitante pueda llegar a esa
   IP (algunas redes españolas la tienen bloqueada) y la respuesta
   se cachea en el borde para todos.

   Uso:  /api/f1?p=2026.json
         /api/f1?p=2026/constructorstandings.json&limit=20
   ========================================================= */

const BASE = "https://api.jolpi.ca/ergast/f1/";

/* solo rutas de datos: año o "current", segmentos normales y .json */
const VALIDA = /^(current|\d{4})(\/[a-z0-9_]+)*\.json$/;

module.exports = async function handler(req, res) {
  const p = String(req.query.p || "").replace(/^\/+|\/+$/g, "");

  if (!VALIDA.test(p)) {
    res.status(400).json({ error: "ruta no válida", p });
    return;
  }

  /* limit y offset se reenvían tal cual */
  const qs = new URLSearchParams();
  ["limit", "offset"].forEach((k) => {
    const v = req.query[k];
    if (v != null && String(v).trim() !== "") qs.set(k, String(v));
  });
  const consulta = qs.toString();

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);

  try {
    const r = await fetch(BASE + p + (consulta ? "?" + consulta : ""), {
      signal: ctrl.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "AstonMartinF1Academic/1.0 (+https://astonmartin-f1-team.vercel.app)",
      },
    });

    const texto = await r.text();

    if (!r.ok) {
      res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
      res.status(r.status).send(texto || JSON.stringify({ error: "la API de F1 respondió " + r.status }));
      return;
    }

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    /* 6 h en el borde; sigue sirviendo lo viejo mientras refresca */
    res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=86400");
    res.status(200).send(texto);
  } catch (e) {
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
    res.status(503).json({ error: "no se pudo contactar con la API de F1" });
  } finally {
    clearTimeout(timer);
  }
};
