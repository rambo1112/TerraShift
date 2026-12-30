"""Regenerate optional atlas layers. Run from the project root with Python 3.11+."""
from collections import defaultdict
import gzip
import json
from pathlib import Path
from urllib.request import urlretrieve

import shapefile
from shapely import make_valid, union_all
from shapely.geometry import shape
from shapely.geometry.polygon import orient

CACHE = Path("target")
CACHE.mkdir(exist_ok=True)
REV = "2bc211ee968eef5706857a171e68c199ae47c80f"
LANGS = "es pt fr de it nl pl ru tr hi vi ja ko zh".split()


def fetch(file, url):
    path = CACHE / file
    if not path.exists():
        urlretrieve(url, path)
    return str(path)


def save(name, data):
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    Path("assets", name + ".json.gz").write_bytes(gzip.compress(raw, mtime=0))
    print(name, len(data))


def parts(g):
    if g.is_empty:
        return
    if g.geom_type == "Polygon":
        yield g
    elif hasattr(g, "geoms"):
        for p in g.geoms:
            yield from parts(p)


def encode(g, tolerance):
    # A list of rings in hundred-thousandths of a degree, outer winding clockwise.
    polys = sorted(parts(g), key=lambda p: -p.area)
    if not polys:
        return {}
    anchor = polys[0].representative_point()
    rings = []
    for poly in polys:
        if poly != polys[0] and poly.area < min(0.001, polys[0].area * 0.0001):
            continue
        poly = orient(poly.simplify(tolerance), sign=-1)
        for ring in [poly.exterior, *poly.interiors]:
            points = [(round(x * 1e5), round(y * 1e5)) for x, y, *_ in ring.coords[:-1]]
            if len(set(points)) >= 3:
                rings.append([n for point in points for n in point])
    if not rings:
        return {}
    return dict(anchor=[round(anchor.x, 5), round(anchor.y, 5)], rings=rings)


def names(row):
    return [row.get("name_" + lang, "") or "" for lang in LANGS]


def natural_earth():
    base = "https://naturalearth.s3.amazonaws.com/"
    countries = shapefile.Reader(fetch("countries.zip", base + "50m_cultural/ne_50m_admin_0_countries.zip"))
    admin = shapefile.Reader(fetch("admin.zip", base + "10m_cultural/ne_10m_admin_1_states_provinces.zip"))
    continents, uk = defaultdict(list), defaultdict(list)
    places = {}
    for item in countries.iterShapeRecords():
        r = item.record
        places[r.ADM0_A3] = dict(pop=round(r.POP_EST), year=r.POP_YEAR, region=r.CONTINENT,
                                 names=names({k.lower(): v for k, v in r.as_dict().items()}))
        if r.CONTINENT not in ("Seven seas (open ocean)", "Antarctica"):
            continents[r.CONTINENT].append(make_valid(shape(item.shape)))
    for item in admin.iterShapeRecords():
        r = item.record
        name = r.name_en or r.name
        if not name:
            continue
        geom = make_valid(shape(item.shape))
        if r.adm0_a3 == "GBR":
            uk[r.geonunit].append(geom)
        geom_data = encode(geom, 0.025)
        if geom_data:
            places[r.adm1_code] = dict(name=name, iso=r.iso_3166_2, parent=r.adm0_a3,
                                       alias=r.name + " " + r.name_alt, names=names(r.as_dict()), **geom_data)
    for name, shapes in {**continents, **uk}.items():
        key = name.replace(" ", "_")
        places[key] = dict(name=name, parent="GBR" if name in uk else "",
                           **encode(make_valid(union_all(shapes)), 0.05))
    save("regions", places)


def history():
    # Keep this editable data separate from Natural Earth. Historical Basemaps, GPL-3.0.
    data = {}
    for year in (1800, 1900, 1914, 1938, 1960, 1994):
        file = f"world_{year}.geojson"
        path = fetch(file, f"https://raw.githubusercontent.com/aourednik/historical-basemaps/{REV}/geojson/{file}")
        groups = defaultdict(list)
        for f in json.loads(Path(path).read_text(encoding="utf8"))["features"]:
            name = (f["properties"].get("NAME") or "").strip()
            if name and name.lower() not in ("unknown", "unclaimed", "uninhabited") and f["geometry"]:
                groups[name].append(make_valid(shape(f["geometry"])))
        for i, (name, geoms) in enumerate(sorted(groups.items())):
            geo = encode(make_valid(union_all(geoms)), 0.08)
            if geo:
                data[f"H{year}-{i}"] = dict(name=name, date=year, **geo)
    save("history", data)


if __name__ == "__main__":
    natural_earth()
    history()
