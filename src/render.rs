use crate::{atlas::*, geo::*, paths::*};
use std::{
    f64::consts::{PI, TAU},
    fmt::Write,
};
use wasm_bindgen::{Clamped, JsCast};
use web_sys::{
    CanvasRenderingContext2d as Ctx, HtmlCanvasElement as Canvas, HtmlImageElement, ImageData,
};

pub fn context(c: &Canvas) -> Ctx {
    c.get_context("2d").unwrap().unwrap().unchecked_into()
}
fn canvas() -> Canvas {
    web_sys::window()
        .unwrap()
        .document()
        .unwrap()
        .create_element("canvas")
        .unwrap()
        .unchecked_into()
}
fn pixels(img: &HtmlImageElement) -> Vec<u8> {
    let c = canvas();
    c.set_width(img.natural_width());
    c.set_height(img.natural_height());
    let ctx = context(&c);
    ctx.draw_image_with_html_image_element(img, 0., 0.).unwrap();
    ctx.get_image_data(0., 0., c.width() as f64, c.height() as f64)
        .unwrap()
        .data()
        .0
}
pub struct Options {
    pub moving: bool,
    pub borders: bool,
    pub grid: bool,
    pub clouds: bool,
}
pub struct Surface {
    land: Vec<u8>,
    cloud: Vec<u8>,
    w: usize,
    h: usize,
    cw: usize,
    ch: usize,
    buffer: Canvas,
}
impl Surface {
    pub fn new(earth: HtmlImageElement, clouds: HtmlImageElement) -> Self {
        let mut land = pixels(&earth);
        for rgb in land.as_chunks_mut::<4>().0 {
            let (r, g, b) = (rgb[0] as f32, rgb[1] as f32, rgb[2] as f32);
            let ocean = ((b - r - 6.) / 18.).clamp(0., 1.);
            rgb[0] = (r * (0.90 - 0.32 * ocean) + 2.) as u8;
            rgb[1] = (g * 0.97 + 7. + ocean * 19.) as u8;
            rgb[2] = (b * 1.05 + 11. + ocean * 20.) as u8;
        }
        let cloud = pixels(&clouds)
            .as_chunks::<4>()
            .0
            .iter()
            .map(|p| p[0])
            .collect();
        Self {
            land,
            cloud,
            w: earth.natural_width() as usize,
            h: earth.natural_height() as usize,
            cw: clouds.natural_width() as usize,
            ch: clouds.natural_height() as usize,
            buffer: canvas(),
        }
    }
    // Inverse projection samples the same equirectangular texture on the sphere.
    // While the camera moves only the base layer runs at reduced resolution.
    pub fn draw(
        &self,
        ctx: &Ctx,
        v: View,
        dpr: f64,
        Options {
            moving,
            borders,
            grid,
            clouds,
        }: Options,
        db: &[Country],
    ) {
        ctx.clear_rect(0., 0., v.w, v.h);
        let s = if moving { 0.62 } else { dpr };
        let (left, top, right, bottom) = {
            let g = ctx
                .create_radial_gradient(v.x, v.y, v.r - 1., v.x, v.y, v.r * 1.30)
                .unwrap();
            for (t, c) in [
                (0., "#69cefff0"),
                (0.035, "#329bff90"),
                (0.14, "#167bf644"),
                (0.43, "#0c5ed31a"),
                (1., "#122a7000"),
            ] {
                g.add_color_stop(t, c).unwrap();
            }
            ctx.set_fill_style_canvas_gradient(&g);
            ctx.fill_rect(0., 0., v.w, v.h);
            (
                (v.x - v.r - 1.).max(0.),
                (v.y - v.r - 1.).max(0.),
                (v.x + v.r + 1.).min(v.w),
                (v.y + v.r + 1.).min(v.h),
            )
        };
        let w = ((right - left) * s).ceil() as usize;
        let h = ((bottom - top) * s).ceil() as usize;
        let mut img = vec![0u8; w * h * 4];
        for j in 0..h {
            let y = (v.y - top - (j as f64 + 0.5) / s) / v.r;

            for i in 0..w {
                let x = (left + (i as f64 + 0.5) / s - v.x) / v.r;
                let (lon, lat, light, haze, alpha) = {
                    let r2 = x * x + y * y;
                    if r2 > 1. {
                        continue;
                    }
                    let z = (1. - r2).sqrt();
                    let p = v.east * x + v.north * y + v.front * z;
                    let sun = (0.75 * z + 0.47 * y - 0.42 * x).max(-0.36);
                    let light = 0.53 + 0.55 * sun;
                    let haze = (1. - z).powi(4) * (0.94 + 0.25 * y - 0.15 * x);
                    (
                        p.lon(),
                        p.lat(),
                        light,
                        haze,
                        (255. * (1. - r2) * v.r * s * 0.5) as u8,
                    )
                };
                let u = (0.5 + lon / TAU).clamp(0., 0.9999999);
                let t = (0.5 - lat / PI).clamp(0., 0.9999999);
                let k = ((t * self.h as f64) as usize * self.w + (u * self.w as f64) as usize) * 4;
                let ci = (t * self.ch as f64) as usize * self.cw + (u * self.cw as f64) as usize;
                let cloud = self.cloud[ci] as f64 * if clouds { 0.00225 } else { 0. };
                let o = (j * w + i) * 4;
                for (n, blue) in [84., 168., 245.].iter().enumerate() {
                    let base = self.land[k + n] as f64;
                    img[o + n] = ((base + (251. - base) * cloud) * light + haze * blue) as u8;
                }
                img[o + 3] = alpha;
            }
        }
        self.buffer.set_width(w as u32);
        self.buffer.set_height(h as u32);
        let data =
            ImageData::new_with_u8_clamped_array_and_sh(Clamped(&img), w as u32, h as u32).unwrap();
        context(&self.buffer).put_image_data(&data, 0., 0.).unwrap();
        ctx.draw_image_with_html_canvas_element_and_dw_and_dh(
            &self.buffer,
            left,
            top,
            w as f64 / s,
            h as f64 / s,
        )
        .unwrap();
        {
            ctx.begin_path();
            ctx.arc(v.x, v.y, v.r, 0., TAU).unwrap();
            ctx.set_stroke_style_str("#9cdeffae");
            ctx.set_line_width(1.1);
            ctx.stroke();
        }
        ctx.save();
        clip_map(ctx, v);
        if grid {
            draw_grid(ctx, v);
        }
        if borders && !moving {
            ctx.set_line_width(0.65);
            ctx.set_stroke_style_str("rgba(216,238,255,.38)");
            ctx.begin_path();
            for c in db {
                for path in project(v, c, Rotation::ID) {
                    for pair in path.windows(2) {
                        let [(x, y), (u, t)] = [pair[0], pair[1]];
                        if (x - v.x).hypot(y - v.y) > v.r - 0.1
                            && (u - v.x).hypot(t - v.y) > v.r - 0.1
                        {
                            continue;
                        }
                        ctx.move_to(x, y);
                        ctx.line_to(u, t);
                    }
                    {
                        let (x, y) = path[0];
                        let (u, t) = *path.last().unwrap();
                        ctx.move_to(x, y);
                        ctx.line_to(u, t);
                    }
                }
            }
            ctx.stroke();
        }
        ctx.restore();
    }
}

fn clip_map(ctx: &Ctx, v: View) {
    ctx.begin_path();
    ctx.arc(v.x, v.y, v.r, 0., TAU).unwrap();
    ctx.clip();
}

fn draw_grid(ctx: &Ctx, v: View) {
    ctx.set_line_width(0.65);
    ctx.set_stroke_style_str("rgba(196,226,255,.24)");
    ctx.begin_path();
    for constant_lon in [false, true] {
        let bound = if constant_lon { 180 } else { 90 };
        for n in (-bound..bound).step_by(15) {
            let mut start = true;
            for k in -(270 - bound)..=(270 - bound) {
                let p = if constant_lon {
                    V::degrees(n as f64, k as f64)
                } else {
                    V::degrees(k as f64, n as f64)
                };
                if let Some((x, y)) = v.screen(p) {
                    if start {
                        ctx.move_to(x, y);
                    } else {
                        ctx.line_to(x, y);
                    }
                    start = false;
                } else {
                    start = true;
                }
            }
        }
    }
    ctx.stroke();
}

pub fn stars(ctx: &Ctx, v: View) {
    let mut seed = 4321u32;
    let mut rand = || {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        seed as f64 / u32::MAX as f64
    };
    for _ in 0..(v.w * v.h / 500.) as usize {
        let (x, y) = (rand() * v.w, rand() * v.h);
        let r = 0.27 + rand().powi(6) * 0.86;
        ctx.set_global_alpha(0.15 + rand() * 0.62);
        ctx.set_fill_style_str(if rand() < 0.4 { "#9fc7ff" } else { "#f9faff" });
        if r > 1. {
            ctx.set_shadow_color("#77baff");
            ctx.set_shadow_blur(5.);
        }
        ctx.begin_path();
        ctx.arc(x, y, r, 0., TAU).unwrap();
        ctx.fill();
        ctx.set_shadow_blur(0.);
    }
    ctx.set_global_alpha(1.);
}

pub fn outline(ctx: &Ctx, v: View, c: &Country, l: &Layer, active: bool) -> Vec<Path> {
    let paths = project(v, c, l.pose);
    ctx.save();
    clip_map(ctx, v);
    ctx.begin_path();
    for path in &paths {
        ctx.move_to(path[0].0, path[0].1);
        for &(x, y) in &path[1..] {
            ctx.line_to(x, y);
        }
        ctx.close_path();
    }
    ctx.set_fill_style_str(&format!("{}68", l.color));
    ctx.fill();
    ctx.set_line_width(if active { 2.4 } else { 2.1 });
    ctx.set_stroke_style_str(&l.color);
    ctx.set_line_join("round");
    ctx.set_shadow_color(&l.color);
    ctx.set_shadow_blur(if active { 8. } else { 4. });
    ctx.stroke();
    ctx.restore();
    paths
}

pub fn thumbnail(c: &Country) -> String {
    let mut v = View::new(800., 700.);
    v.focus(c.anchor);
    v.r = 100.;
    v.x = 0.;
    v.y = 0.;
    let paths = project(v, c, Rotation::ID);
    let mut d = String::new();
    let mut bounds = [f64::INFINITY; 4];
    for path in paths {
        let mut last = (f64::INFINITY, 0.);
        let path_size = path.len();
        for (i, (x, y)) in path.into_iter().enumerate() {
            if path_size > 48 && (x - last.0).hypot(y - last.1) < 0.25 {
                continue;
            }
            for (b, z) in bounds.iter_mut().zip([x, y, -x, -y]) {
                *b = b.min(z);
            }
            write!(d, "{}{x:.3} {y:.3}", if i == 0 { 'M' } else { 'L' }).unwrap();
            last = (x, y);
        }
        d.push('Z');
    }
    let [x, y, a, b] = bounds;
    format!(
        r#"<svg class="shape" viewBox="{x} {y} {} {}"><path fill="currentColor" d="{d}"/></svg>"#,
        (-a - x).max(0.01),
        (-b - y).max(0.01)
    )
}
