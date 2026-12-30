# TerraShift

Compare countries, states, provinces and historical borders on a textured 3D Earth. Drag India over Brazil, turn Greenland sideways over Africa, or see how Japan fits over the United Kingdom. Every move preserves the outline’s area on the sphere.

<p align="center">
  <img src="preview.jpg" width="520" alt="The globe with Brazil in turquoise and India in orange, positioned over Africa" />
</p>

TerraShift uses a Rust and WebAssembly globe engine with an HTML, CSS and JavaScript interface. The repository includes the compiled app, boundaries, textures and fonts. It runs locally without map services, API keys or an internet connection after download.

## Quick start

Clone the repository and serve it over HTTP. Opening `index.html` directly from disk will prevent module and data loading in most browsers.

```sh
git clone https://github.com/rambo1112/TerraShift.git
cd TerraShift
python -m http.server 8080 --bind 127.0.0.1
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080) in a current browser. Windows users can substitute `py` for `python`. If you have Rust installed, `cargo run --locked -- serve` starts the included server instead. Press Ctrl+C to stop it.

## Exploring the globe

| Action | Control |
| --- | --- |
| Find a place | Press `/`, enter a name or code, then use the arrow keys and Enter. Search accepts aliases, translated names and historical years. |
| Place an outline | Search adds it at the camera center. Double-click a country to add it at its original location. |
| Move or rotate | Drag a filled shape or its label. Hold near the rim to continue around Earth. Use Shift + drag, the compass or the rotation slider to rotate. The reset arrow restores local north. |
| Navigate | Drag empty space, pinch, scroll or use + and −. Select an outline’s row to center it. The target button restores the global view. |
| Compare | Select a second outline in the ratio menu when three or more are present. Switch between km² and mi², sort the list, or customize colors. |
| Inspect | Hover for area and available population estimates. Use the information button to change the year or return an outline to its original location. |
| Remove | Click ×, right-click an outline or press Delete for the selected shape. **Clear all** empties the globe. |
| Customize | Open layers to change borders, clouds, the coordinate grid, labels and language. On phones, swipe the panel heading up or down to expand or collapse it. |
| Try an example | **Popular comparisons** replaces the current selection with a pair. **How to use** can restore the initial Brazil and India example. |
| Share | **Share** copies a link with the camera, outlines, rotations, colors, units and layer settings. A link from localhost works only where the app is served at that address. Use a hosted copy to share with others. |

## Coverage and limitations

- 242 countries and territories, 4,589 named administrative units, four UK constituent countries and six grouped continents. Antarctica is also searchable.
- 1,430 historical outlines across 1800, 1900, 1914, 1938, 1960 and 1994. Search by name and year, such as `USSR 1960`. The year picker links matching names and selected historical names. It does not imply political continuity. Modern borders remain visible underneath unless turned off.
- The main controls support 15 languages. Translated place names depend on the source data. Some guidance, credits, tooltips and historical names remain in English.
- Areas and boundaries are approximate. The map uses a sphere of mean radius 6,371.0088 km. The orthographic view foreshortens shapes near the horizon. For a visual comparison, overlap the shapes near the center. The area ratio is independent of the camera.
- Published country areas may include water or territories outside the visible geometry. Regional and historical areas are calculated from simplified rings. Continents group whole countries by Natural Earth’s classification, including transcontinental countries. Population figures show the source year where available.
- Additional datasets require `DecompressionStream`. If they fail to load, the built-in country atlas still works.

## Build from source

Install stable Rust with [rustup](https://rustup.rs/), then run these commands in the project root.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.105 --locked
cargo run --locked
```

This rebuilds `pkg/` and starts the local server. The CLI version must match `Cargo.lock`. If PowerShell cannot find Cargo, open a new terminal or run `$env:Path = "$HOME\.cargo\bin;$env:Path"` in the current session.

| Command | Purpose |
| --- | --- |
| `cargo run --locked -- build` | Regenerate the JavaScript bindings and optimized WebAssembly binary. Commit both files after engine changes. |
| `cargo run --locked -- serve` | Serve the existing build on loopback. |
| `cargo test --locked` | Test projections, area preservation, rotation, picking, horizon clipping and atlas decoding. |
| `cargo fmt --check` | Check Rust formatting. |
| `cargo clippy --all-targets --locked -- -D warnings` | Check native code and tests. |
| `cargo clippy --lib --target wasm32-unknown-unknown --locked -- -D warnings` | Check the WebAssembly engine. |

### Optional integration tests

With Node.js 22.16 or later, run the following from the repository root. The harness loads the actual WebAssembly module in jsdom with a native canvas implementation. It exercises controls and writes globe renders into `target/`. It does not test browser layout or real touch hardware.

```sh
npm install --prefix scripts --no-save --no-package-lock jsdom@26.1.0 @napi-rs/canvas@1.2.1
node scripts/test.mjs 1280 800
node scripts/test.mjs 390 844
```

### Optional atlas regeneration

The compressed datasets are already included. To refresh them, use Python 3.12 in a virtual environment and run the commands below. The first run downloads source data into `target/`.

```sh
python -m pip install pyshp==3.2.0 shapely==2.2.0
python scripts/atlas.py
```

### Static hosting

Publish `index.html`, `style.css`, `app.js`, `language.js`, `assets/` and `pkg/` together. Set the MIME type for `.wasm` to `application/wasm` and serve `.json.gz` files as gzip archives. Keep relative paths intact. The build works under a repository subpath.

## How it works

- `src/geo.rs` maps a screen point to a unit vector. A quaternion rotates every vertex through the same angle, preserving spherical distances and area. The camera tracks longitude, latitude and zoom.
- `src/atlas.rs` reads the built-in atlas and computes spherical areas. `src/paths.rs` projects rings for drawing and picking, hiding the far side of Earth.
- `src/render.rs` samples the surface and cloud textures, then draws the grid, borders and overlays. Camera motion uses a lower-resolution pass and refines when movement stops.
- `src/app.rs` exposes the globe engine to `app.js`. The interface manages search, gestures, comparisons and URL state. `language.js` supplies translated controls.
- `src/main.rs` builds the browser module and serves the app on loopback.

## Sources and attribution

- Inspired by [The True Size Of](https://thetruesize.com/) and [NASA’s 3D Earth viewer](https://solarsystem.nasa.gov/gltf_embed/2393/).
- [Natural Earth](https://www.naturalearthdata.com/) provides public-domain 1:50m country boundaries, population estimates and names, plus 1:10m administrative subdivisions. The regional dataset includes simplified and merged geometry.
- [mledoze/countries](https://github.com/mledoze/countries) provides country names and area figures. The derived `assets/borders.bin` and `assets/areas.tsv` are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- [Historical Basemaps](https://github.com/aourednik/historical-basemaps/tree/2bc211ee968eef5706857a171e68c199ae47c80f/geojson) by André Ourednik and contributors. [The separate historical dataset](assets/history.json.gz) is distributed under [GPL v3](assets/history-LICENSE.txt). The [conversion script](scripts/atlas.py) groups names, simplifies polygons and encodes editable JSON rings in hundred-thousandths of a degree. Gunzip the file to inspect the data.
- [NASA Blue Marble 2002](https://commons.wikimedia.org/wiki/File:Blue_Marble_2002.png), NASA Goddard Space Flight Center, Reto Stöckli, mosaic by Meow. Downsampled, JPEG encoded and shaded for the globe.
- [Solar System Scope](https://www.solarsystemscope.com/textures/) Earth clouds under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), blended at reduced opacity.
- [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope), [SIL Open Font License](assets/OFL.txt).
