#[cfg(target_arch = "wasm32")]
mod app;
#[cfg(any(target_arch = "wasm32", test))]
mod atlas;
#[cfg(any(target_arch = "wasm32", test))]
mod geo;
#[cfg(target_arch = "wasm32")]
mod render;

#[cfg(any(target_arch = "wasm32", test))]
mod paths;
