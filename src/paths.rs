use crate::atlas::Country;
use crate::geo::{Rotation, View, V};

pub type Pt = (f64, f64);
pub type Path = Vec<Pt>;

pub fn project(v: View, c: &Country, rot: Rotation) -> Vec<Path> {
    let mut paths = Vec::new();
    for ring in &c.rings {
        let mut path = Vec::with_capacity(ring.len() + 4);
        let mut visible = false;
        for &q in ring {
            let V(x, y, z) = v.camera(rot.apply(q));
            visible |= z >= 0.;
            // Continue behind-horizon segments along the limb rather than
            // connecting the two intersections by a chord across the globe.
            let r = if z >= 0. {
                v.r
            } else {
                v.r / (x * x + y * y).sqrt().max(1e-12)
            };
            path.push((v.x + x * r, v.y - y * r));
        }
        if visible {
            paths.push(path);
        }
    }
    paths
}
pub fn inside(paths: &[Path], (x, y): Pt) -> bool {
    let mut hit = false;
    for path in paths {
        let mut a = *path.last().unwrap();
        for &b in path {
            if (a.1 > y) != (b.1 > y) && x < (b.0 - a.0) * (y - a.1) / (b.1 - a.1) + a.0 {
                hit = !hit;
            }
            a = b;
        }
    }
    hit
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn polar_cap_fills_toward_the_pole() {
        let db = crate::atlas::load();
        let c = db.iter().find(|c| c.id == "BRA").unwrap();
        let mut v = View::new(1400., 800.);
        v.focus(V::degrees(0., 80.));
        let paths = project(v, c, Rotation::between(c.anchor, V::degrees(0., 90.)));
        for lon in [-150., -50., 30., 120.] {
            let p = v.screen(V::degrees(lon, 85.)).unwrap();
            assert!(inside(&paths, p));
        }
        assert!(!inside(&paths, v.screen(V::degrees(0., 30.)).unwrap()));
    }
    #[test]
    fn far_side_is_hidden() {
        let db = crate::atlas::load();
        let c = db.iter().find(|c| c.id == "IND").unwrap();
        let v = View::new(1200., 800.);
        assert!(project(v, c, Rotation::between(c.anchor, v.front * (-1.))).is_empty());
    }
    #[test]
    fn crossing_dateline() {
        let db = crate::atlas::load();
        let c = db.iter().find(|c| c.id == "BRA").unwrap();
        let mut v = View::new(1200., 800.);
        v.focus(V::degrees(180., 0.));
        let paths = project(v, c, Rotation::place(c.anchor, v.front, 0.));
        for lon in [179., -179.] {
            assert!(inside(&paths, v.screen(V::degrees(lon, 0.)).unwrap()));
        }
    }
}
