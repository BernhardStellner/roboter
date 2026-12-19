# Kite & Snowkite

3D-Kitesurf- und Snowkite-Spiel fürs iPad (Three.js, Touch-Steuerung).

- `index.html`, `main.js` – Rendering, Steuerung, HUD
- `physics.js` – Windfenster, Leinenzug, Board, Sprünge, Tricks
- `assets.json` – 3D-Modelle (glTF mit eingebettetem Puffer)
- `blender/build_assets.py` – Blender-Skript, das alle Modelle baut

Modelle neu bauen (Blender 4.x/5.x oder `pip install bpy`):

    python3 blender/build_assets.py .          # schreibt assets.json
    python3 blender/build_assets.py . --render # zusätzlich Vorschau-Render

Statische Seite, kein Build-Schritt nötig.
