# MX BALL

**A rolling 26-key spherical mechanical keyboard and interactive 3D web playground.**

![MX BALL 3D Sphere & Active Keys Demo](assets/mxball-demo.gif)

MX BALL is a custom physical input device built from two 3D-printed hemispheres housing **26 radial Cherry MX switches** (`13` per hemisphere, mapped `A–Z`). Rolling the ball across a desk presses switches against the surface—translating real-world rolling motion and orientation into 2D drawings, multidimensional music, 3D games, and collaborative stories.

---

## Physical Layout (26 Switches)

Each hemisphere contains **13 MX switches**:
- **1** Pole button (center top)
- **4** Inner Cross buttons (N, E, S, W)
- **4** Outer Cross buttons near the equatorial seam (N, E, S, W)
- **4** Diagonal buttons nestled between the cross arms (NE, SE, SW, NW)

Because the switches protrude radially like knobby motocross treads, resting or rolling the sphere presses 1–3 neighboring keys simultaneously, allowing smooth 3D quaternion rolling kinematics directly from standard Bluetooth HID (`A–Z`) keyboard input.

---

## Web Playground (100% Offline / ESP32-Ready)

Built with **Three.js**, **Web Audio API**, and a **Microsoft Fluent 2** interface (Dark & Light Mica/Acrylic themes). All dependencies—including Three.js (`vendor/three.module.min.js`)—are bundled locally with **zero external CDN requests** (~237 KB gzipped total, ready to host directly from an ESP32 LittleFS partition).

### Apps & Tools
- **Paint:** Windows 11 Fluent MS Paint artboard with Pencil, speed-sensitive Spray Paint, 45° Calligraphy nib, Glow, Rainbow, Eraser, classic swatches, and PNG export.
- **Sound:** Top-down multidimensional Klavier & multi-instrument synth (8 Web Audio instruments: *Grand Klavier*, *Rhodes EP*, *Crystal Celesta*, *Analog Synth*, *Warm Marimba*, *Space Organ*, *Plucked Guitar*, *Brass Trumpet*) over an interactive **GLSL water shader** whose wave physics and pitch/height colors react to every note, plus random Instrument & Tonart powerups.
- **Maze:** Top-down Egyptian sandstone labyrinth with flickering 3D wall torches—collect every relic to unlock the exit portal.
- **Snake:** Sunny green-grass 3D arena with red apples and a matching hot-pink MX tail that grows +1 per apple and moves 1:1 with your rolling.
- **Asteroids:** Deep-space 3D asteroid dodger with drifting Shield Cores and directional Plasma Blaster powerups.
- **Story:** Roll-to-write autocomplete storyteller with grammar-aware English (*MX Adventure*) and German (*Chaos-Story*) packs.
- **Hardware:** Windows 11-style calibration screen showing both hemispheres side-by-side with a live rotating **3D Target View**, click-to-remap, Guided Calibration (`1 → 26`), and JSON import/export.
- **Global Floating Windows:** Draggable, freely resizable **3D Sphere** (with mouse-wheel zoom, Full Screen, and global Auto-Roll) and **Active Keys** telemetry windows toggleable from the top bar.

---

## Running Locally

```bash
python3 -m http.server 8765 --directory sphere_roller_app
```

Open **http://localhost:8765** in your browser.
- **Without the hardware:** Use **Arrow keys**, **drag on the canvas / 3D Sphere preview**, or press **`A–Z`** on a regular keyboard to simulate rolling.
- **With the hardware:** Pair MX BALL via Bluetooth HID (`A–Z`) and run **Hardware → Guided Calibration (1→26)** to map your physical switch matrix.

---

## Coming Soon

This project is actively expanding to include the complete open-hardware build alongside the web playground:

- **Arduino / ESP32 Firmware (`firmware/` — coming soon):** Sketch for the 26-key switch matrix over Bluetooth HID (BLE keyboard) and optional onboard LittleFS web hosting.
- **3D Print Files (`print_files/` — coming soon):** Printable STL/3MF files for both 13-switch hemispheres, internal electronics mount, and the abstract concentric-ring MX keycaps.
