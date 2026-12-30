use std::f64::consts::{FRAC_PI_2, PI, TAU};
use std::ops::{Add, Mul};

#[derive(Clone, Copy, Debug)]
pub struct V(pub f64, pub f64, pub f64);
impl Add for V {
    type Output = Self;
    fn add(self, b: Self) -> Self {
        V(self.0 + b.0, self.1 + b.1, self.2 + b.2)
    }
}
impl Mul<f64> for V {
    type Output = Self;
    fn mul(self, k: f64) -> Self {
        V(self.0 * k, self.1 * k, self.2 * k)
    }
}
impl V {
    pub fn degrees(lon: f64, lat: f64) -> Self {
        Self::at(lon.to_radians(), lat.to_radians())
    }
    pub fn at(lon: f64, lat: f64) -> Self {
        let (s, c) = lon.sin_cos();
        let (a, b) = lat.sin_cos();
        V(b * c, b * s, a)
    }
    pub fn lon(self) -> f64 {
        self.1.atan2(self.0)
    }
    pub fn lat(self) -> f64 {
        self.2.clamp(-1., 1.).asin()
    }
    pub fn dot(self, b: Self) -> f64 {
        self.0 * b.0 + self.1 * b.1 + self.2 * b.2
    }
    pub fn cross(self, b: Self) -> Self {
        V(
            self.1 * b.2 - self.2 * b.1,
            self.2 * b.0 - self.0 * b.2,
            self.0 * b.1 - self.1 * b.0,
        )
    }
    pub fn unit(self) -> Self {
        self * (1. / self.dot(self).sqrt())
    }
}

// Compose rigid rotations in world coordinates, never in screen space.
#[derive(Clone, Copy, Debug)]
pub struct Rotation(f64, V);
impl Rotation {
    pub const ID: Self = Self(1., V(0., 0., 0.));
    pub fn spin(axis: V, angle: f64) -> Self {
        let (s, c) = (angle * 0.5).sin_cos();
        Self(c, axis * s)
    }
    pub fn between(a: V, b: V) -> Self {
        let axis = a.cross(b);
        if axis.dot(axis) < 1e-22 {
            if a.dot(b) > 0. {
                return Self::ID;
            }
            let helper = if a.2.abs() < 0.9 {
                V(0., 0., 1.)
            } else {
                V(1., 0., 0.)
            };
            return Self::spin(a.cross(helper).unit(), PI);
        }
        Self::spin(axis.unit(), axis.dot(axis).sqrt().atan2(a.dot(b)))
    }
    // Match the local east and north axes at the two anchors.
    pub fn place(from: V, to: V, degrees: f64) -> Self {
        Self::spin(V(0., 0., 1.), to.lon() - from.lon())
            .then(Self::spin(
                V::at(to.lon() + FRAC_PI_2, 0.),
                from.lat() - to.lat(),
            ))
            .then(Self::spin(to, -degrees.to_radians()))
    }
    pub fn bearing(self, anchor: V) -> f64 {
        let p = self.apply(anchor);
        let east = V::at(p.lon() + FRAC_PI_2, 0.);
        let forward = self.apply(anchor.cross(V::at(anchor.lon() + FRAC_PI_2, 0.)));
        forward
            .dot(east)
            .atan2(forward.dot(p.cross(east)))
            .to_degrees()
    }
    pub fn apply(self, p: V) -> V {
        let v = self.1.cross(p) * 2.;
        p + v * self.0 + self.1.cross(v)
    }
    pub fn then(self, next: Self) -> Self {
        let w = self.0 * next.0 - self.1.dot(next.1);
        let v = self.1 * next.0 + next.1 * self.0 + next.1.cross(self.1);
        let k = 1. / (v.dot(v) + w * w).sqrt();
        Self(w * k, v * k)
    }
}
pub fn wrap(t: f64) -> f64 {
    (t + PI).rem_euclid(TAU) - PI
}
#[derive(Clone, Copy)]
pub struct View {
    pub lon: f64,
    pub lat: f64,
    pub zoom: f64,
    pub w: f64,
    pub h: f64,
    pub x: f64,
    pub y: f64,
    pub r: f64,
    pub east: V,
    pub north: V,
    pub front: V,
}
impl View {
    pub fn new(w: f64, h: f64) -> Self {
        let z = V(0., 0., 0.);
        let mut v = Self {
            lon: 0.,
            lat: 0.,
            zoom: 1.,
            w,
            h,
            x: 0.,
            y: 0.,
            r: 0.,
            east: z,
            north: z,
            front: z,
        };
        v.home();
        v
    }
    pub fn home(&mut self) {
        self.lon = 13f64.to_radians();
        self.lat = 12f64.to_radians();
        self.zoom = 1.;
        self.update();
    }
    pub fn update(&mut self) {
        self.lon = wrap(self.lon);
        self.lat = self.lat.clamp(-FRAC_PI_2, FRAC_PI_2);
        self.front = V::at(self.lon, self.lat);
        self.east = V::at(self.lon + FRAC_PI_2, 0.);
        self.north = self.front.cross(self.east);
        let phone = self.w <= 760. && (self.h > 610. || self.w < 520.);
        let left = if phone {
            0.
        } else if self.w <= 760. {
            245.
        } else if self.w <= 1030. {
            308.
        } else {
            365.
        };
        let right = if phone { 0. } else { 80. };
        let height = if phone {
            (self.h - 358.).max(120.)
        } else {
            (self.h - 108.).max(120.)
        };
        self.x = (self.w + left - right) / 2.;
        self.y = if phone {
            60. + height / 2.
        } else {
            self.h / 2. + 8.
        };
        self.r = self.zoom * (0.47 * height.min(self.w - left - right)).max(65.);
    }
    pub fn camera(self, p: V) -> V {
        V(self.east.dot(p), self.north.dot(p), self.front.dot(p))
    }
    pub fn screen(self, p: V) -> Option<(f64, f64)> {
        let V(x, y, z) = self.camera(p);
        (z >= 0.).then_some((self.x + x * self.r, self.y - y * self.r))
    }
    pub fn pick(self, x: f64, y: f64) -> Option<V> {
        let (u, v) = ((x - self.x) / self.r, (self.y - y) / self.r);
        let d = 1. - u * u - v * v;
        (d >= 0.).then(|| self.east * u + self.north * v + self.front * d.sqrt())
    }
    pub fn drag_point(self, x: f64, y: f64) -> V {
        self.pick(x, y)
            .unwrap_or_else(|| (self.east * (x - self.x) + self.north * (self.y - y)).unit())
    }
    pub fn zoom_at(&mut self, k: f64, x: f64, y: f64) {
        let anchor = self.pick(x, y);
        self.zoom = (self.zoom * k).clamp(0.55, 240.);
        self.update();
        // Iteratively align the point under the cursor, including near the limb.
        if let Some(p) = anchor {
            for _ in 0..5 {
                let Some(q) = self.pick(x, y) else { break };
                self.lon += wrap(p.lon() - q.lon());
                self.lat += p.lat() - q.lat();
                self.update();
            }
        }
    }
    pub fn pan(&mut self, dx: f64, dy: f64) {
        self.lon -= dx / self.r / self.lat.cos().max(0.3);
        self.lat += dy / self.r;
        self.update();
    }
    pub fn focus(&mut self, p: V) {
        self.lon = p.lon();
        self.lat = p.lat();
        self.update();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rigid_drag_and_twist() {
        let a = V::degrees(-55., -13.);
        let b = V::degrees(179., 76.);
        let p = V::degrees(-39., -23.);
        let q = V::degrees(-60., 3.);
        let rot = Rotation::between(a, b).then(Rotation::spin(b, 2.7));
        assert!((rot.apply(a).dot(b) - 1.).abs() < 1e-12);
        assert!((p.dot(q) - rot.apply(p).dot(rot.apply(q))).abs() < 1e-12);
        assert!((Rotation::between(a, a * (-1.)).apply(a).dot(a) + 1.).abs() < 1e-12);
    }
    #[test]
    fn screen_round_trip() {
        let mut v = View::new(1440., 900.);
        v.focus(V::degrees(-179., 20.));
        let p = V::degrees(176., 45.);
        let (x, y) = v.screen(p).unwrap();
        assert!((v.pick(x, y).unwrap().dot(p) - 1.).abs() < 1e-12);
        v.pan(10., 2.);
        assert!(v.screen(v.front * (-1.)).is_none());
    }
    #[test]
    fn orientation_round_trip() {
        let start = V::degrees(-57., -21.);
        for (lon, lat) in [(177., -83.), (-178., 85.), (78., 45.)] {
            let p = V::degrees(lon, lat);
            let r = Rotation::place(start, p, 42.);
            assert!((r.apply(start).dot(p) - 1.).abs() < 1e-12);
            assert!((r.bearing(start) - 42.).abs() < 1e-9);
        }
    }
    #[test]
    fn pointer_zoom() {
        let mut v = View::new(1280., 800.);
        let p = V::degrees(28., 23.);
        let (x, y) = v.screen(p).unwrap();
        v.zoom_at(1.5, x, y);
        assert!((v.pick(x, y).unwrap().dot(p) - 1.).abs() < 1e-9);
    }
    #[test]
    fn points_beyond_horizon_stay_on_the_sphere() {
        let v = View::new(1300., 820.);
        for p in [
            v.drag_point(v.x + 2. * v.r, v.y),
            v.drag_point(v.x, v.y - v.r * 2.),
        ] {
            assert!((p.dot(p) - 1.).abs() < 1e-12);
            assert!(p.dot(v.front).abs() < 1e-12);
        }
    }
}
