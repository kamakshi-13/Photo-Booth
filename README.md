# Photobooth

A webcam photobooth that runs entirely in the browser. Pick a live filter, hit the button, and get a four-shot photo strip you can download as a PNG.

Built with plain **JavaScript**, the **Canvas API** and **WebRTC**. No frameworks, no build step, no dependencies.

<img width="899" height="413" alt="image" src="https://github.com/user-attachments/assets/b8859a88-6834-4e73-9ae4-eaa3cba07b62" />


## Features

- Live camera preview through WebRTC (`getUserMedia`)
- Eight real-time filters: Normal, Mono, Sepia, Invert, Pop, Poster, Thermal, Pixel
- 3-second countdown with a flash effect for each of four shots
- Photo strip collage with four frame colours, drawn on a canvas
- One-click PNG download
- Mirror toggle, keyboard focus styles and reduced-motion support
- Private by design: photos never leave your device

## Run it

The camera API needs a secure context, so open the app from `localhost` or HTTPS (opening `index.html` straight from the file system may be blocked).

```bash
git clone https://github.com/<your-username>/photobooth.git
cd photobooth

# any static server works
python3 -m http.server 8000
# then open http://localhost:8000
```

## How it works

1. `getUserMedia` streams the webcam into a hidden `<video>` element.
2. A `requestAnimationFrame` loop draws each frame onto a 640x480 canvas, cropped to cover and optionally mirrored.
3. Filters edit the canvas pixel data (`getImageData` / `putImageData`) each frame. Pixel works by drawing to a tiny canvas and scaling it up without smoothing.
4. Each shot is a copy of the filtered canvas. After four shots, a second canvas lays them out as a strip with a footer and date.
5. `canvas.toBlob` produces the PNG for download.

## Project structure

```
photobooth/
├── index.html   # layout and markup
├── style.css    # styles
├── script.js    # camera, filters, capture, strip
├── README.md
├── LICENSE
└── .gitignore
```

## Ideas for later

- Custom shot count and strip layouts (grid, polaroid)
- Stickers and text overlays
- Edge-detect and glitch filters using WebGL
- Installable PWA with offline support

## License

MIT
