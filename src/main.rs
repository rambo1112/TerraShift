//! Build and serve the WebAssembly app on loopback, with a fixed file allowlist.
use std::{
    fs,
    io::{self, BufRead, BufReader, Write},
    net::{TcpListener, TcpStream},
    process::Command,
};
fn run(tool: &str, args: &[&str]) {
    let status = Command::new(tool)
        .args(args)
        .status()
        .unwrap_or_else(|e| panic!("Cannot launch {tool} ({e}). See README.md for setup."));
    if !status.success() {
        std::process::exit(1);
    }
}
fn build() {
    run(
        "cargo",
        &[
            "build",
            "--locked",
            "--release",
            "--lib",
            "--target",
            "wasm32-unknown-unknown",
        ],
    );
    run(
        "wasm-bindgen",
        &[
            "--target",
            "web",
            "--no-typescript",
            "--out-dir",
            "pkg",
            "target/wasm32-unknown-unknown/release/terrashift.wasm",
        ],
    );
}
fn serve(mut stream: TcpStream) -> io::Result<()> {
    stream.set_read_timeout(Some(std::time::Duration::from_secs(5)))?;
    let mut first = String::new();
    let mut reader = BufReader::new(&stream);
    reader.read_line(&mut first)?;
    let mut fields = first.split_whitespace();
    let method = fields.next().unwrap_or("");
    let path = fields.next().unwrap_or("").split('?').next().unwrap_or("");
    let name = match path {
        "/" | "/index.html" => Some("index.html"),
        "/style.css"
        | "/app.js"
        | "/language.js"
        | "/assets/regions.json.gz"
        | "/assets/history.json.gz"
        | "/assets/history-LICENSE.txt"
        | "/pkg/terrashift.js"
        | "/pkg/terrashift_bg.wasm"
        | "/assets/orbit.svg"
        | "/assets/earth.jpg"
        | "/assets/clouds.jpg"
        | "/assets/manrope.ttf"
        | "/assets/OFL.txt"
        | "/assets/areas.tsv" => Some(&path[1..]),
        _ => None,
    };
    let Some(file) = name.filter(|_| matches!(method, "GET" | "HEAD")) else {
        return stream.write_all(
            b"HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n",
        );
    };
    let kind = match file.rsplit('.').next().unwrap() {
        "html" => "text/html; charset=utf-8",
        "css" => "text/css",
        "gz" => "application/gzip",
        "js" => "text/javascript",
        "wasm" => "application/wasm",
        "jpg" => "image/jpeg",
        "svg" => "image/svg+xml",
        "ttf" => "font/ttf",
        _ => "text/plain",
    };
    let data = fs::read(file)?;
    write!(stream,"HTTP/1.1 200 OK\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-cache\r\n\r\n",data.len())?;
    if method == "GET" {
        stream.write_all(&data)?;
    }
    Ok(())
}
fn main() -> io::Result<()> {
    std::env::set_current_dir(env!("CARGO_MANIFEST_DIR"))?;
    let action = std::env::args().nth(1);
    if action.as_deref() != Some("serve") {
        build();
    }
    if action.as_deref() == Some("build") {
        return Ok(());
    }
    let listener = TcpListener::bind("127.0.0.1:8080")?;
    println!("TerraShift  http://127.0.0.1:8080");
    for stream in listener.incoming().flatten() {
        std::thread::spawn(|| {
            let _ = serve(stream);
        });
    }
    Ok(())
}
