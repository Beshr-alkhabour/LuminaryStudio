# Luminary Studio, Seite „Tageslicht"

Die HTML-Dateien im Wurzelordner und in `/en` sind **erzeugt**. Bitte nur hier in `src/` ändern, dann:

    cd scripts
    npm install      (nur beim ersten Mal)
    npm run generate

- `pages/` Inhalte je Seite, `partials/` Kopf, Fuß, Projekte, Fragen, Formular
- Deutsch steht im Text, Englisch in `data-en` (Attribute: `data-en-alt`, `data-en-placeholder` ...)
- Freie Referenz-Plätze: `pages/index.html`, Suche nach „slots"
- `js/light.js` rechnet mit dem echten Sonnenstand über Wien; Nacht beginnt bei -1 Grad Sonnenhöhe
- Nicht beauftragte Arbeiten immer als Konzept kennzeichnen
