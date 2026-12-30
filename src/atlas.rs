use crate::geo::{Rotation, V};
pub struct Country {
    pub id: &'static str,
    pub name: &'static str,
    pub iso: &'static str,
    pub area: f64,
    pub anchor: V,
    pub rings: Vec<Vec<V>>,
}

// Header: length-prefixed UTF-8 metadata, followed by label coordinates.
// Rings: count then signed lon/lat pairs in 1e-5 degrees, little-endian.
// A zero count ends a country. Ring winding preserves interior holes.
pub fn load() -> Vec<Country> {
    let mut bytes = &include_bytes!("../assets/borders.bin")[..];
    let areas = include_str!("../assets/areas.tsv");
    fn word(data: &mut &[u8]) -> i32 {
        let (word, rest) = data.split_at(4);
        *data = rest;
        i32::from_le_bytes(word.try_into().unwrap())
    }
    fn point(data: &mut &[u8]) -> V {
        V::degrees(word(data) as f64 / 1e5, word(data) as f64 / 1e5)
    }
    let mut list = Vec::new();
    while !bytes.is_empty() {
        let (header, rest) = bytes[1..].split_at(bytes[0] as usize);
        bytes = rest;
        let mut fields = std::str::from_utf8(header).unwrap().split('|');
        let id = fields.next().unwrap();
        let name = fields.next().unwrap();
        let iso = fields.next().unwrap();
        let anchor = point(&mut bytes);
        let mut rings: Vec<Vec<V>> = vec![];
        loop {
            let count = word(&mut bytes);
            if count == 0 {
                break;
            }
            rings.push((0..count).map(|_| point(&mut bytes)).collect());
        }
        let area = areas
            .lines()
            .filter_map(|s| s.split_once('\t'))
            .find(|(key, _)| *key == id)
            .map(|(_, s)| s.parse().unwrap())
            .unwrap_or_else(|| spherical_area(&rings));
        list.push(Country {
            id,
            name,
            iso,
            area,
            anchor,
            rings,
        });
    }
    list.sort_by_key(|c| c.name);
    list
}

pub fn spherical_area(rings: &[Vec<V>]) -> f64 {
    let mut sum = 0.;
    for ring in rings {
        let a = ring[0];
        for pair in ring[1..].windows(2) {
            let (b, c) = (pair[0], pair[1]);
            sum += 2. * a.dot(b.cross(c)).atan2(1. + a.dot(b) + b.dot(c) + c.dot(a));
        }
    }
    sum.abs() * 6371.0088f64.powi(2)
}

pub struct Layer {
    pub index: usize,
    pub color: String,
    pub pose: Rotation,
    pub angle: f64,
}
impl Layer {
    pub fn at(index: usize, color: &str, source: V, target: V) -> Self {
        Self {
            index,
            color: color.into(),
            pose: Rotation::place(source, target, 0.),
            angle: 0.,
        }
    }
    pub fn turn(&mut self, anchor: V, degrees: f64) {
        let axis = self.pose.apply(anchor);
        self.pose = self
            .pose
            .then(Rotation::spin(axis, (self.angle - degrees).to_radians()));
        self.angle = degrees;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn atlas_decodes() {
        let db = load();
        assert_eq!(db.len(), 242);
        for c in &db {
            assert!(
                c.area > 0. && !c.rings.is_empty() && !c.iso.is_empty(),
                "{}",
                c.name
            );
        }
        let india = db.iter().position(|c| c.id == "IND").unwrap();
        let a = db[india].anchor;
        let mut l = Layer::at(india, "orange", a, a);
        l.turn(a, 90.);
        assert_eq!(l.index, india);
        assert_eq!(l.color, "orange");
        assert!((l.pose.apply(a).dot(a) - 1.).abs() < 1e-12);
    }
    #[test]
    fn area_is_preserved_when_crossing_poles_and_date_line() {
        let db = load();
        let c = db.iter().find(|c| c.id == "CAN").unwrap();
        let area = spherical_area(&c.rings);
        let mut r = Rotation::ID;
        let mut p = c.anchor;
        for (lon, lat) in [(0., -90.), (179., 60.), (-179., 60.), (0., 90.)] {
            let q = V::degrees(lon, lat);
            r = r.then(Rotation::between(p, q)).then(Rotation::spin(q, 1.2));
            let moved: Vec<Vec<_>> = c
                .rings
                .iter()
                .map(|ring| ring.iter().map(|&v| r.apply(v)).collect())
                .collect();
            assert!((spherical_area(&moved) / area - 1.).abs() < 1e-10);
            p = q;
        }
    }
}
