# Recorded evaluation environment

## Runtime and model

- [Unverified] Host: MacBook Air, macOS 15.3.1, arm64.
- [Unverified] Ollama: 0.40.22 installed with Homebrew; one server at `127.0.0.1:11434`.
- [Unverified] Model: `qwen3-vl:2b`, 2.1B parameters, Q4_K_M.
- [Unverified] Model digest: `0635d9d857d497aeadba3d7d27485746c50554446f9f6ec01ef39788221adbe8`.
- [Unverified] Earlier benchmark Ollama version and model digest: unknown.

## Input PDF SHA-256

Measured with `LC_ALL=C shasum -a 256`:

| File | SHA-256 |
|---|---|
| `samples/02_tile-catalogue_grid.pdf` | `fd1a08554b7ef9516f95a34190bf379154dc2eb099c5a15efc5caa2865188716` |
| `samples/05_decor-swatch-sheet.pdf` | `6ea55667752c1154b8eeaa89290a73f94f30934fa7bd8c589ec4280c85928192` |
| `tmp/pdfs/vizora-catalog-sample.pdf` | `0cfed8cb138b97d8feb13e9090a179dbea0c25cc723b8d488297b70bc7d8c13b` |
| `samples/kitchenbook-2.pdf` | `f16bcceed0492e353021fea01170bdbf2dc437a80bad207f0a9cfd4342d964e0` |
