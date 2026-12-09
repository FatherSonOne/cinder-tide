# Cinder Tide

A static Quantum Ecosystems study. The Mooring scroll journey opens at `/`, and the Tide Archive is at `/archive.html`. Both pages use local fonts and media. The site has no build step. The [Cinder Tide Brand Atlas](atlas/cinder-tide-brand-atlas.pdf) is a two-sided US Letter palette guide. Print duplex with long-edge binding.

`motion/` is a HyperFrames project for the 14-second traverse. Its camera plate is built by `build_traverse.py` from the original QNTM-Tide threshold and canyon images. To rebuild it, install Pillow, NumPy, and FFmpeg, then run `python build_traverse.py <QNTM-Tide-folder>` from the repository and copy the resulting `traverse.mp4` and `traverse.webp` from `media/` to `motion/media/`.
