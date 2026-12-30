//! Browser-facing globe engine. All screen coordinates are CSS pixels.
use crate::{atlas::*, geo::*, paths::*, render::*};
use std::fmt::Write;
use wasm_bindgen::{prelude::*, JsCast};
use web_sys::{CanvasRenderingContext2d as Ctx, HtmlCanvasElement, HtmlImageElement};

fn canvas(id: &str) -> HtmlCanvasElement {
    web_sys::window()
        .unwrap()
        .document()
        .unwrap()
        .get_element_by_id(id)
        .unwrap()
        .unchecked_into()
}
#[wasm_bindgen]
pub struct Globe {
    places: Vec<Country>,
    countries: usize,
    layers: Vec<Layer>,
    hits: Vec<Vec<Path>>,
    view: View,
    surface: Surface,
    dpr: f64,
    overlay: Ctx,
}
#[wasm_bindgen]
impl Globe {
    #[wasm_bindgen(constructor)]
    pub fn new(earth: HtmlImageElement, clouds: HtmlImageElement) -> Self {
        let places = load();
        Self {
            countries: places.len(),
            places,
            layers: vec![],
            hits: vec![],
            view: View::new(1., 1.),
            surface: Surface::new(earth, clouds),
            dpr: 1.,
            overlay: context(&canvas("map")),
        }
    }
    pub fn catalog(&self) -> String {
        let mut out = String::new();
        for c in &self.places[..self.countries] {
            writeln!(out, "{}\t{}\t{}\t{}", c.id, c.name, c.iso, c.area).unwrap();
        }
        out
    }
    // Regional and historical geometry is converted to unit vectors on first selection.
    pub fn register(&mut self, lon: f64, lat: f64, points: &[i32]) -> Result<usize, JsError> {
        let mut data = points;
        let mut rings = vec![];
        while let Some((&n, tail)) = data.split_first() {
            if n < 3 || n as usize * 2 > tail.len() {
                return Err(JsError::new("Invalid ring"));
            }
            let (ring, rest) = tail.split_at(n as usize * 2);
            rings.push(
                ring.as_chunks::<2>()
                    .0
                    .iter()
                    .map(|p| V::degrees(p[0] as f64 / 1e5, p[1] as f64 / 1e5))
                    .collect(),
            );
            data = rest;
        }
        let area = spherical_area(&rings);
        if !area.is_finite() || area <= 0. {
            return Err(JsError::new("Invalid area"));
        }
        self.places.push(Country {
            id: "",
            name: "",
            iso: "",
            anchor: V::degrees(lon, lat),
            area,
            rings,
        });
        Ok(self.places.len() - 1)
    }
    pub fn area(&self, index: usize) -> f64 {
        self.places[index].area
    }
    pub fn origin(&self, index: usize) -> Vec<f64> {
        coordinates(self.places[index].anchor)
    }
    pub fn thumbnail(&self, index: usize) -> String {
        thumbnail(&self.places[index])
    }
    pub fn resize(&mut self, w: f64, h: f64, dpr: f64) {
        self.view.w = w;
        self.view.h = h;
        self.view.update();
        self.dpr = dpr.clamp(1., 2.);
        for id in ["stars", "earth", "map"] {
            let c = canvas(id);
            c.set_width((w * self.dpr) as u32);
            c.set_height((h * self.dpr) as u32);
            context(&c).scale(self.dpr, self.dpr).unwrap();
        }
        self.overlay = context(&canvas("map"));
        stars(&context(&canvas("stars")), self.view);
    }
    pub fn draw(&self, moving: bool, borders: bool, grid: bool, clouds: bool) {
        self.surface.draw(
            &context(&canvas("earth")),
            self.view,
            self.dpr,
            Options {
                moving,
                borders,
                grid,
                clouds,
            },
            &self.places[..self.countries],
        );
    }
    pub fn camera(&self) -> Vec<f64> {
        let v = self.view;
        vec![
            v.lon.to_degrees(),
            v.lat.to_degrees(),
            v.zoom,
            v.x,
            v.y,
            v.r,
        ]
    }
    pub fn look(&mut self, lon: f64, lat: f64, zoom: f64) {
        self.view.zoom = zoom.clamp(0.55, 240.);
        self.view.focus(V::degrees(lon, lat));
    }
    pub fn home(&mut self) {
        self.view.home();
    }
    pub fn pan(&mut self, dx: f64, dy: f64) {
        self.view.pan(dx, dy);
    }
    pub fn zoom(&mut self, k: f64, x: f64, y: f64) {
        self.view.zoom_at(k, x, y);
    }
    pub fn point(&self, x: f64, y: f64) -> Vec<f64> {
        self.view.pick(x, y).map(coordinates).unwrap_or_default()
    }
    pub fn country_at(&self, x: f64, y: f64) -> i32 {
        if self.view.pick(x, y).is_none() {
            return -1;
        }
        self.places[..self.countries]
            .iter()
            .position(|c| inside(&project(self.view, c, Rotation::ID), (x, y)))
            .map_or(-1, |i| i as i32)
    }
    pub fn add(&mut self, index: usize, color: &str, lon: f64, lat: f64, angle: f64) {
        let anchor = self.places[index].anchor;
        let mut layer = Layer::at(index, color, anchor, V::degrees(lon, lat));
        layer.turn(anchor, angle);
        self.layers.push(layer);
        self.hits.push(vec![]);
    }
    pub fn remove(&mut self, i: usize) {
        self.layers.remove(i);
        self.hits.remove(i);
    }
    pub fn recolor(&mut self, i: usize, color: &str) {
        self.layers[i].color = color.into();
    }
    pub fn pose(&self, i: usize) -> Vec<f64> {
        let l = &self.layers[i];
        let mut a = coordinates(l.pose.apply(self.places[l.index].anchor));
        a.push(l.angle);
        a
    }
    pub fn turn(&mut self, i: usize, angle: f64) {
        let l = &mut self.layers[i];
        l.turn(self.places[l.index].anchor, angle);
    }
    pub fn drag(&mut self, i: usize, x: f64, y: f64, u: f64, v: f64) {
        let view = self.view;
        let rot = Rotation::between(view.drag_point(x, y), view.drag_point(u, v));
        let l = &mut self.layers[i];
        l.pose = l.pose.then(rot);
        l.angle = l.pose.bearing(self.places[l.index].anchor);
    }
    pub fn orbit_with_layer(&mut self, i: usize, x: f64, y: f64, dx: f64, dy: f64) {
        let start = self.view.drag_point(x, y);
        self.view.pan(dx, dy);
        let end = self.view.drag_point(x, y);
        let l = &mut self.layers[i];
        l.pose = l.pose.then(Rotation::between(start, end));
        l.angle = l.pose.bearing(self.places[l.index].anchor);
    }
    pub fn overlays(&mut self, selected: usize) -> Vec<f64> {
        let v = self.view;
        let ctx = &self.overlay;
        ctx.clear_rect(0., 0., v.w, v.h);
        let mut points = vec![f64::NAN; self.layers.len() * 2];
        for i in (0..self.layers.len())
            .filter(|&i| i != selected)
            .chain((selected < self.layers.len()).then_some(selected))
        {
            let l = &self.layers[i];
            let c = &self.places[l.index];
            self.hits[i] = outline(ctx, v, c, l, i == selected);
            if let Some((x, y)) = v.screen(l.pose.apply(c.anchor)) {
                points[2 * i] = x;
                points[2 * i + 1] = y;
            }
        }
        points
    }
    pub fn hit(&self, x: f64, y: f64, selected: usize) -> i32 {
        if self.view.pick(x, y).is_none() {
            return -1;
        }
        let order = (selected < self.layers.len())
            .then_some(selected)
            .into_iter()
            .chain((0..self.layers.len()).rev().filter(|&i| i != selected));
        for i in order {
            let l = &self.layers[i];
            if self
                .view
                .screen(l.pose.apply(self.places[l.index].anchor))
                .is_some_and(|(a, b)| (x - a).hypot(y - b) < 9.)
                || inside(&self.hits[i], (x, y))
            {
                return i as i32;
            }
        }
        -1
    }
}
fn coordinates(p: V) -> Vec<f64> {
    vec![p.lon().to_degrees(), p.lat().to_degrees()]
}
