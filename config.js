export const CONFIG = {
  site: { public: true, name: "Sam Morrison", role: "Game Designer", drive: "C:\\SAM", fonts: ["400 40px Michroma", "600 20px \"Barlow Condensed\"", "700 30px \"Barlow Condensed\"", "12px \"Share Tech Mono\"", "9px Silkscreen"] },

  palettes: {
    mono: { field: "#000000", paper: "#FFFFFF", accent_1: "#FFFFFF", accent_2: "#CCCCCC", accent_3: "#999999", accent_4: "#666666", dark: "#333333", pale: "#FFFFFF", ink: "#000000", glow: "#FFFFFF", text: "#000000" },
    home: { field: "#3D7BEF", paper: "#F3F5F9", accent_1: "#1960F8", accent_2: "#AACDFF", accent_3: "#CAB1FF", accent_4: "#91FFE5", dark: "#1A4165", pale: "#FBFDFF", ink: "#28358F", glow: "#3D7BEF", text: "#1A4BC4" },
    about: { field: "#CC0000", paper: "#FFFFFF", accent_1: "#FF3333", accent_2: "#FFCCCC", accent_3: "#FFFFFF", accent_4: "#990000", dark: "#330000", pale: "#FFFFFF", ink: "#330000", glow: "#FF0000", text: "#CC0000" },
    work: { field: "#0033CC", paper: "#FFFFFF", accent_1: "#3399FF", accent_2: "#99CCFF", accent_3: "#FFFFFF", accent_4: "#0066FF", dark: "#000033", pale: "#FFFFFF", ink: "#000033", glow: "#0066FF", text: "#0033CC" },
    blog: { field: "#FFCC00", paper: "#FFFFFF", accent_1: "#FFFF33", accent_2: "#FF9900", accent_3: "#FFFFFF", accent_4: "#CC9900", dark: "#333300", pale: "#FFFFFF", ink: "#333300", glow: "#FFCC00", text: "#996600" },
    redDeep: { field: "#660000", paper: "#FFFFFF", accent_1: "#FF0000", accent_2: "#FF9999", accent_3: "#FFFFFF", accent_4: "#CC3333", dark: "#330000", pale: "#FFFFFF", ink: "#000000", glow: "#FF3333", text: "#CC0000" },
    earth: { field: "#330000", paper: "#FFFFFF", accent_1: "#FF3333", accent_2: "#CC0000", accent_3: "#660000", accent_4: "#990000", dark: "#000000", pale: "#FFFFFF", ink: "#FF3333", glow: "#FF0000", text: "#CC0000" },
    blueNight: { field: "#000066", paper: "#FFFFFF", accent_1: "#3366FF", accent_2: "#66CCFF", accent_3: "#FFFFFF", accent_4: "#0000CC", dark: "#000033", pale: "#FFFFFF", ink: "#000000", glow: "#3366FF", text: "#0033CC" },
    blueSky: { field: "#3399FF", paper: "#FFFFFF", accent_1: "#003399", accent_2: "#FFFFFF", accent_3: "#99CCFF", accent_4: "#0066CC", dark: "#000033", pale: "#FFFFFF", ink: "#000033", glow: "#0066FF", text: "#0033CC" },
    blueIce: { field: "#99CCFF", paper: "#FFFFFF", accent_1: "#0033CC", accent_2: "#3399FF", accent_3: "#FFFFFF", accent_4: "#000099", dark: "#000033", pale: "#FFFFFF", ink: "#000033", glow: "#0066FF", text: "#0033CC" },
  },

  tone: {
    home: { light_azimuth: 141.4, light_elevation: 68.7, band_lit: 0.25, band_shadow: 0.04, shadow_value: 0.39, solid_lift: 1.0 },
    default: { light_azimuth: 135, light_elevation: 55, band_lit: 0.55, band_shadow: 0.1, shadow_value: 0.6, solid_lift: 0.15 },
    earth: { light_azimuth: 120, light_elevation: 50, band_lit: 0.5, band_shadow: 0.05, shadow_value: 0.55, solid_lift: 0.2 },
  },

  outline: { widthPx: 1.1 },

  home: {
    graphic: {
      seed: 915823, res_x: 1980, res_y: 1300, focal_length: 6.27, focus_x: 0.9, focus_y: 0.43, focus_z: -6.03,
      burst_angle: -175.62, burst_spread: 164.46, burst_length: 19.65, falloff: 5.0,
      pale_ratio: 0.0, dark_ratio: 0.12, solid_ratio: 0.0, ghost_ratio: 0.0, ghost_alpha: 0.35,
      line_count: 75, line_length: 12.0, line_curl: 5.15, line_width: 0.486, line_alpha: 1.0,
      streak_count: 28, streak_x: 0.63, streak_band: 2.52, streak_height: 30.0, streak_width: 0.01, streak_alpha: 1.0,
      spike_count: 200, spike_length: 6.74, spike_len_var: 0.64, spike_width: 0.2, spike_thick: 0.08, spike_taper: 1.0,
      spike_elev: 89.19, spike_offset: 1.74, depth_bias: 0.79,
      block_count: 34, block_size: 0.7, block_dist: 1.58,
      band_count: 28, band_width: 1.0, band_length: 19.1, band_curl: 2.09, band_depth: 1.77, extrude_angle: -55.62,
      arrow_count: 10, arrow_size: 1.1, arrow_dist: 0.35, arrow_depth: 0.22, arrow_tilt: 0.5, arrow_lift: 2.0,
      arrow_chevron_ratio: 0.35, arrow_curve_ratio: 0.3, arrow_inward: false,
    },
    frame: { cx: 0.6, cy: 0.5, h: 1.0 },
    frameMobile: { cx: 0.5, cy: 0.3, h: 0.6 },
    tone: "home",
    states: {
      idle: { palette: "mono", rot: [0, 0, 0], drift: { amp: [2.5, 3.5, 1.2], speed: [0.11, 0.07, 0.05] } },
      about: { palette: "about", rot: [-16, 9, 4], drift: { amp: [3, 4, 1.5], speed: [0.09, 0.12, 0.06] } },
      work: { palette: "work", rot: [4, -18, -6], drift: { amp: [2, 5, 2], speed: [0.13, 0.08, 0.05] } },
      blog: { palette: "blog", rot: [17, 6, -3], drift: { amp: [4, 3, 1], speed: [0.07, 0.1, 0.08] } },
    },
    returnToIdleMs: 700,
    switchMs: 140,
    tintField: true,
  },

  archetypes: {
    radial: { focal_length: 14, focus_x: 0, focus_y: 0, focus_z: -5, burst_angle: 0, burst_spread: 360, burst_length: 7, spike_count: 230, spike_width: 0.45, spike_elev: 85, depth_bias: 0.72, spike_offset: 0.8, band_count: 6, band_curl: 0.6, block_count: 14, block_dist: 1.0, arrow_count: 12, arrow_dist: 0.5, line_count: 90, line_curl: 0.05, line_length: 16, line_width: 0.006 },
    burst: { focal_length: 18, focus_x: -0.45, focus_y: 0.3, focus_z: -4, burst_angle: -20, burst_spread: 330, burst_length: 7, spike_count: 170, spike_width: 0.55, depth_bias: 0.6, band_count: 5, block_count: 8, arrow_count: 6, line_count: 60, line_curl: 0.05, line_length: 14, line_width: 0.006 },
    sweep: { focal_length: 28, focus_x: -0.8, focus_y: -0.2, focus_z: -2, burst_angle: 10, burst_spread: 70, burst_length: 9, spike_count: 70, band_count: 12, band_length: 16, band_curl: 0.8, band_depth: 0.5, block_count: 6, arrow_count: 8, line_count: 40, line_curl: 0.2 },
    tunnel: { focal_length: 12, focus_x: 0, focus_y: 0, focus_z: -9, burst_angle: 0, burst_spread: 360, burst_length: 6, spike_count: 220, spike_elev: 88, depth_bias: 0.92, spike_width: 0.4, spike_offset: 1.2, band_count: 0, block_count: 20, block_dist: 1.2, arrow_count: 10, arrow_lift: 4, line_count: 80, line_length: 16, line_curl: 0.05 },
    shatter: { focal_length: 22, focus_x: 0.4, focus_y: 0.1, focus_z: -3, burst_angle: 160, burst_spread: 200, burst_length: 6, spike_count: 60, block_count: 70, block_size: 0.9, block_dist: 0.7, band_count: 3, arrow_count: 12, arrow_chevron_ratio: 0.5, line_count: 50 },
  },

  projectVariants: {
    column: { frame: { cx: 0.72, cy: 0.45, h: 1.05 }, split: 0.48 },
    band: { frame: { cx: 0.42, cy: 0.32, h: 0.8 }, split: 0 },
    card: { frame: { cx: 0.36, cy: 0.5, h: 1.1 }, split: 0 },
    showcase: { frame: { cx: 0.33, cy: 0.3, h: 0.75 }, split: 0 },
    gallery: { frame: { cx: 0.36, cy: 0.58, h: 1.05 }, split: 0 },
  },

  tree: [
    { id: "about", label: "About", icon: "about", theme: "about", space: { center: [-170, 0, 30], heading: 90, ring: 85, spread: 50, jitter: { radius: 0.18, height: 18, angle: 6, face: 8 } }, children: ["contact", "location", "resume"] },
    { id: "work", label: "Work", icon: "work", theme: "work", space: { center: [170, 0, 30], heading: -90, ring: 95, spread: 31, jitter: { radius: 0.3, height: 30, angle: 7, face: 12 } }, children: ["desktop-driller", "rgb-zombie", "occulon", "gauntlet", "super-random", "satisfaction"] },
    { id: "blog", label: "Blog", icon: "blog", theme: "blog", space: { center: [0, 170, 30], heading: 0, tilt: 90, ring: 85, spread: 40, jitter: { radius: 0.15, height: 12, angle: 0, face: 6 } }, children: ["debuglog"] },
  ],

  fileTypes: {
    info: { icon: "i-info", label: "Info" },
    base: { icon: "i-base", label: "Base" },
    obj: { icon: "i-obj", label: "Object" },
    proj: { icon: "i-proj", label: "Project" },
    mod: { icon: "i-mod", label: "Mod" },
    exe: { icon: "i-exe", label: "App" },
  },

  stations: {
    "contact": {
      file: "Contact.info", type: "info", layout: "contact", palette: "about", archetype: "radial", seed: 311,
      frame: { cx: 0.5, cy: 0.4, h: 1.1 }, split: 0,
      title: "Contact", kicker: "Open channel",
      rows: [
        ["Email", "sammorrison533@gmail.com", ""],
        ["Based in", "New York, NY", ""],
        ["itch.io", "yourname.itch.io", "EDIT"],
        ["GitHub", "github.com/yourname", "EDIT"],
      ],
    },
    "location": {
      file: "Location.base", type: "base", layout: "location", palette: "earth", scene: "earth", view: "location",
      split: 0,
      title: "New York, NY", kicker: "Base of operations",
      lat: 40.7128, lon: -74.006, timeZone: "America/New_York",
      lines: ["NYU Tisch School of the Arts", "BFA Game Design, expected May 2028"],
    },
    "resume": {
      file: "Resume.obj", type: "obj", layout: "resume", palette: "earth", scene: "earth", view: "resume",
      split: 0,
      title: "Resume", kicker: "Printing",
    },
    "desktop-driller": {
      file: "Desktop_Driller.proj", type: "proj", layout: "project", variant: "showcase", palette: "work", archetype: "shatter", seed: 1201,
     
      title: "Desktop Driller", kicker: "WIP indie feature title", tags: ["Godot 4", "C#", "Pixel art", "Multi-window"],
      summary: "A pixel-art drilling simulation that blends corner-desktop idle, auto-battler, incremental and roguelike design.",
      points: ["A multi-window game you can fold away on your desktop and keep playing alongside other apps, with pin-to-top layering support."],
      icon: "media/desktop-driller/icon.png",
      mediaLayout: { pattern: "2,1", maxh: 300 },
      media: [
        { src: "media/desktop-driller/01.png", alt: "Main play view: the drill tower over a pixel-art desert, with the first depth layer, Top Soil, below.", w: 638, h: 416, pixel: true },
        { src: "media/desktop-driller/03.png", alt: "Full window: drill tower, energy bar, upgrade stats and the drill shaft view side by side.", w: 632, h: 867, pixel: true },
        { src: "media/desktop-driller/04.png", alt: "3D model of the drill tower headframe, chute and drill built in Blender.", w: 760, h: 892 },
        { type: "video", src: "media/desktop-driller/02.mp4", poster: "media/desktop-driller/02-poster.jpg", alt: "Gameplay video: the game running as a widget in the corner of a desktop while the drill descends.", w: 1920, h: 1080, duration: 61 },
      ],
    },
    "gauntlet": {
      file: "Gauntlet.proj", type: "proj", layout: "project", variant: "column", palette: "blueNight", archetype: "burst", seed: 1202,
     
      title: "Gauntlet", kicker: "Hand-tracked rhythm spellcaster", tags: ["Godot 4", "C#", "MediaPipe", "Prototype"],
      summary: "A first-person spellcaster controlled by webcam hand tracking. MediaPipe runs in-engine, and spells are cast by tracing per-element glyph shapes across a 3×3 grid, on the beat.",
      points: [
        "Four-element combat system: projectiles colliding with elemental walls transform on the exact impact frame into combo effects like firenado, blizzard and sandstorm.",
        "Data-driven content pipeline, so designers add new spells, animations and VFX in the editor with no code changes.",
      ],
      icon: "media/gauntlet/icon.png",
      mediaLayout: { pattern: "1,2", maxh: 250 },
      media: [
        { type: "video", src: "media/gauntlet/01.mp4", poster: "media/gauntlet/01-poster.jpg", alt: "Gameplay video: webcam calibration, then casting elemental spells by tracing glyphs.", w: 1920, h: 1080, duration: 32 },
        { src: "media/gauntlet/03.png", alt: "Pixel-art hand sprite charging a fire spell.", w: 128, h: 128 },
        { src: "media/gauntlet/04.png", alt: "Pixel-art hand sprite charging a water spell.", w: 128, h: 128 },
        { src: "media/gauntlet/05.png", alt: "Pixel-art hand sprite charging an air spell.", w: 128, h: 128 },
        { src: "media/gauntlet/06.png", alt: "Pixel-art hand sprite charging a rock spell.", w: 128, h: 128 },
      ],
    },
    "occulon": {
      file: "Occulon.proj", type: "proj", layout: "project", variant: "card", palette: "blueIce", archetype: "tunnel", seed: 1203,
     
      title: "Occulon", kicker: "Narrative puzzle prototype", tags: ["Frutiger Aero", "Horror", "Ciphers"],
      summary: "A Frutiger Aero horror game about a company that makes its employees search through online user behavior and unravel users' secrets.",
      points: ["Four short narrative stories, each hiding secrets behind anagram, Atbash, Caesar, Morse code and spectrogram ciphers."],
      mediaLayout: { pattern: "1,2", maxh: 230 },
      media: [
        { src: "media/occulon/01.png", alt: "Occulon logo: a glossy eye icon above the title.", w: 746, h: 637 },
        { type: "video", src: "media/occulon/02.mp4", poster: "media/occulon/02-poster.jpg", alt: "Onboarding video: the Occulon welcome, role assignment and task briefing screens.", w: 852, h: 480, duration: 126 },
        { src: "media/occulon/03.jpg", alt: "A glowing all-in-one computer on a desk in a dark room.", w: 1920, h: 1186 },
        { src: "media/occulon/04.jpg", alt: "Frutiger Aero desktop with system diagnostics, a sound player and the Occulon app open.", w: 1920, h: 1200 },
        { src: "media/occulon/05.jpg", alt: "In-game web browser showing a mini games site.", w: 1920, h: 1200 },
      ],
    },
    "satisfaction": {
      file: "Satisfaction.proj", type: "proj", layout: "project", variant: "gallery", palette: "blueSky", archetype: "sweep", seed: 1205,
     
      title: "Satisfaction", kicker: "Prototype", tags: ["Godot 4", "C#", "Isometric", "Automation"],
      summary: "A stylized isometric factory automation game.",
      points: [
        "Each mover and machine embodies a different principle of animation that directly affects gameplay.",
        "Custom Build and Play modes for designing and running solutions to automation puzzles.",
      ],
      mediaLayout: { pattern: "2", maxh: 240 },
      media: [
        { src: "media/satisfaction/01.png", alt: "Cover image: a translucent blue isometric machine.", w: 450, h: 440 },
        { type: "video", src: "media/satisfaction/02.mp4", poster: "media/satisfaction/02-poster.jpg", alt: "Gameplay video: building and running an automation line in the isometric room.", w: 1920, h: 1080, duration: 64 },
        { src: "media/satisfaction/03.jpg", alt: "Isometric factory room with machines on the blue floor.", w: 1920, h: 1200 },
        { src: "media/satisfaction/04.png", alt: "In-game poster: how long each paint color takes to fade.", w: 256, h: 400 },
        { src: "media/satisfaction/05.png", alt: "In-game poster: timing for large, medium and small pieces.", w: 256, h: 400 },
        { src: "media/satisfaction/06.png", alt: "Paint roller icon from the color tab.", w: 100, h: 100 },
      ],
    },
    "super-random": {
      file: "Super_Random.mod", type: "mod", layout: "project", variant: "band", palette: "work", archetype: "burst", seed: 1206,
     
      title: "Super Random", kicker: "Lethal League Blaze mod", tags: ["Modding", "Online multiplayer"],
      summary: "An online-multiplayer-compatible mod that respawns each player as a different character on every stock.",
      points: [
        "Players build custom character pools and give each entry weighted odds to shape their respawn rotation.",
        "Bonus Training Room feature for hot-swapping characters on the fly.",
      ],
      mediaLayout: { pattern: "1", maxh: 230 },
      media: [
        { src: "media/super-random/01.png", alt: "Super Random logo: a glowing yellow lightning-bolt mark.", w: 256, h: 256 },
        { type: "video", src: "media/super-random/02.mp4", poster: "media/super-random/02-poster.jpg", alt: "Full mod video: the character pool, stock rotation and online matches.", w: 1920, h: 1080, duration: 326 },
        { src: "media/super-random/03.jpg", alt: "Lobby screen with the Super Random mode and its character pool.", w: 1920, h: 587 },
        { src: "media/super-random/04.jpg", alt: "Character Selected screen mapping each stock to a different character.", w: 1920, h: 1200 },
      ],
    },
    "rgb-zombie": {
      file: "RGB_Zombie.proj", type: "proj", layout: "project", variant: "column", palette: "blueSky", archetype: "shatter", seed: 1204,
     
      title: "RGB Zombie", kicker: "Project", tags: ["Godot", "Low poly", "Dismemberment"],
      summary: "Low-poly zombie action inspired by Left 4 Dead 2, built around a dismemberment system.",
      points: [],
      mediaLayout: { pattern: "2", maxh: 260 },
      media: [
        { src: "media/rgb-zombie/01.jpg", alt: "Editor view of the city level: a construction site among low-poly skyscrapers.", w: 1453, h: 890 },
        { type: "video", src: "media/rgb-zombie/02.mp4", poster: "media/rgb-zombie/02-poster.jpg", alt: "Gameplay video: first-person movement and shooting through the city.", w: 1920, h: 1080, duration: 78 },
        { type: "video", src: "media/rgb-zombie/06.mp4", poster: "media/rgb-zombie/06-poster.jpg", alt: "Synesthetic, Bullet by Bullet: a blue wireframe sequence with the Ocular Sensors HUD.", w: 1920, h: 1080, duration: 24 },
        { src: "media/rgb-zombie/03.jpg", alt: "Debug view of enemies and their hit directions, drawn as arrows.", w: 1920, h: 1049 },
        { src: "media/rgb-zombie/04.png", alt: "Color-coded test arena with RGB lighting and a crate.", w: 1794, h: 997 },
        { src: "media/rgb-zombie/05.png", alt: "Close-up debug view of a dismemberment hit.", w: 851, h: 803 },
      ],
    },
    "debuglog": {
      file: "DebugLog.exe", type: "exe", layout: "devlog", palette: "blog", archetype: "tunnel", seed: 2101,
      frame: { cx: 0.88, cy: 0.5, h: 1.1 }, split: 0,
      title: "DebugLog", kicker: "Dev logs",
    },
  },

  blog: {
    panels: { title: { bg: "#003366", fg: "#FFFFFF" }, stats: { bg: "#CCCCCC", fg: "#0C1222" } },
    labels: { date: "Date:", time: "Time:", subject: "Subject:" },
    empty: { id: "empty", title: "No entries yet", date: "", time: "", subject: "Coming soon", body: ["The first log is on its way. Check back soon."] },
    posts: [
      {
        id: "template", template: true, title: "Your next post", date: "YYYY-MM-DD", time: "HH:MM", subject: "Template",
        body: [
          "Add a post to CONFIG.blog.posts in config.js, newest first. The list and reader update automatically.",
          "Each post takes a title, date, time, subject and a body made of paragraphs.",
        ],
      },
    ],
  },

  resume: {
    frame: {
      target: [0, -0.0065, 0.0145],
      desktop: { dist: 0.051, elev: 12, azim: 3, fov: 40, cx: 0.65, cy: 0.52 },
      mobile: { dist: 0.06, elev: 14, azim: 0, fov: 48, cx: 0.5, cy: 0.42 },
    },
    image: "resume.jpg",
    name: "Sam Morrison",
    roles: ["Game Designer", "Programmer", "Technical Artist", "Solo Developer"],
    location: "New York, NY",
    email: "sammorrison533@gmail.com",
    summary: "Solo developer who builds games end to end: gameplay code, custom rendering pipelines, editor tooling, and 3D/2D art. Works at the engine level, writing shaders, compositor effects, and custom tooling in place of off-the-shelf addons.",
    projects: [
      { title: "Lethal League Blaze Mod, “Super Random”", meta: "Modding", station: "super-random" },
      { title: "Desktop Driller, WIP Indie Feature Title", meta: "Godot 4, C#", station: "desktop-driller" },
      { title: "Satisfaction, Prototype", meta: "Godot 4, C#", station: "satisfaction" },
      { title: "Gauntlet, Hand-Tracked Rhythm Spellcaster", meta: "Godot 4, C#", station: "gauntlet" },
      { title: "Occulon, Prototype", meta: "Narrative Puzzle", station: "occulon" },
    ],
    skills: [
      ["Engines & Languages", "Godot, Unity, C#, C++, Python, HTML, GLSL, shader programming"],
      ["Graphics & Rendering", "Cel / toon shading, compute shaders, CompositorEffect & RenderingDevice API, screen-space post-processing, MultiMesh chunked LOD"],
      ["Art & Content", "Blender (modeling, shading, add-on development, Python scripting), Substance Designer, pixel art, Grease Pencil line art, Blender-to-game-ready asset pipelines"],
      ["Systems & Tools", "Custom editor plugins for designers, level editors, data-driven resource pipelines, GPU SPH fluid simulation (compute shaders, bilateral blur, Beer–Lambert transparency), state machines, procedural animation, game modding"],
    ],
    education: { school: "New York University, Tisch School of the Arts", place: "New York, NY", degree: "BFA, Game Design, GPA 4.0", date: "Expected May 2028" },
  },

  motion: {
    ramp: 0.36,
    moveWeight: 0.5,
    knotPower: 0.75,
    monoTurns: false,
    paceBlur: 0.1,
    rotateEase: 2.6,
    paletteEase: 3.2,
    hubMs: 2500,
    enterMs: 1000,
    fileMs: 1000,
    crossMs: 3000,
    diveInMs: 6500,
    homeBack: 16, homeBackFov: 62,
    pivotDepth: 0.55,
    globeSpinMs: 4200,
    printMs: 3600,
    paperStiffness: 0.006,
  },

  audio: {
    master: 0.7, ambient: 0, ui: 0.6, arp: 0,
    root: 50, voices: 5, morphSec: 2.4, chordGlide: 1.6, reverbSec: 3.2, delaySec: 0.375, hoverGapMs: 45,
    sfx: { hover: 0.12, click: 0.16, blink: 0.12, tick: 0.06, scan: 0.03 },
    whoosh: { level: 0.08, low: 140, high: 700, tone: 900, pan: 0.45, smooth: 0.22 },
    printer: { line: 0.32, pitch: 140, rate: 38, level: 0.07 },
    scenes: {
      base: {
        level: 1, cutoff: 900, q: 1.5, lfoRate: 0.05, lfoDepth: 200, tremRate: 4, tremDepth: 0, reverb: 0.55, sub: 0.5, hiss: 0, hissFreq: 2000,
        saw: 0.3, detune: 7, octave: 0, chordSec: 9, chords: [[0, 7, 12, 15, 19]],
        arp: { density: 0, bpm: 96, div: 2, octave: 2, wave: "triangle", decay: 0.5, bright: 2600, level: 0.12, pattern: "up" },
      },
      idle: {
        level: 0.9, cutoff: 520, saw: 0.1, sub: 0.6, reverb: 0.7, chordSec: 12, chords: [[0, 7, 12, 15, 19], [-2, 5, 10, 14, 17]],
        arp: { density: 0.12, bpm: 60, div: 1, octave: 3, wave: "sine", decay: 1.6, bright: 1800, level: 0.07, pattern: "random" },
      },
      about: {
        cutoff: 1100, saw: 0.55, q: 3, lfoRate: 0.08, lfoDepth: 350, detune: 10, chordSec: 8, chords: [[0, 3, 7, 10, 14], [-4, 3, 8, 12, 15], [-5, 2, 7, 10, 14]],
        arp: { density: 0.55, bpm: 84, div: 2, octave: 1, wave: "sawtooth", decay: 0.35, bright: 1600, level: 0.09, pattern: "up" },
      },
      work: {
        cutoff: 2200, saw: 0.45, q: 2, lfoRate: 0.12, lfoDepth: 600, detune: 6, chordSec: 7, chords: [[0, 7, 11, 14, 18], [5, 9, 12, 16, 19], [2, 9, 14, 18, 21]],
        arp: { density: 0.75, bpm: 112, div: 4, octave: 2, wave: "square", decay: 0.22, bright: 3400, level: 0.06, pattern: "up" },
      },
      blog: {
        cutoff: 1600, saw: 0.2, tremRate: 5.5, tremDepth: 0.22, chordSec: 6, chords: [[0, 5, 7, 12, 14], [-2, 5, 9, 12, 17], [-5, 2, 7, 9, 14]],
        arp: { density: 0.45, bpm: 100, div: 2, octave: 2, wave: "triangle", decay: 0.4, bright: 3000, level: 0.1, pattern: "random" },
      },
      earth: {
        level: 0.6, cutoff: 420, sub: 1, saw: 0.15, reverb: 0.85, lfoRate: 0.03, lfoDepth: 150, hiss: 0.02, hissFreq: 500, chordSec: 14, chords: [[0, 7, 12, 14, 19], [-5, 2, 7, 12, 14]],
        arp: { density: 0.18, bpm: 40, div: 1, octave: 3, wave: "sine", decay: 2.4, bright: 1200, level: 0.08, pattern: "down" },
      },
      office: {
        level: 0.8, cutoff: 700, saw: 0.25, q: 1, reverb: 0.3, hiss: 0.035, hissFreq: 3200, sub: 0.4, chordSec: 10, chords: [[0, 4, 7, 11, 14], [-3, 4, 9, 12, 16]],
        arp: { density: 0 },
      },
    },
  },

  ui: { refW: 1600, refH: 900, min: 0.4, max: 3 },

  rules: {
    home: { v: ["3.6%", "60.7%", "96.8%"], h: ["23vh"], reg: true },
    station: { v: ["3.6%", "96.8%"], h: ["calc(64px * var(--s))"], reg: true },
    contact: { v: ["3.6%", "50%", "96.8%"], h: ["calc(64px * var(--s))", "calc(100% - 4vh)"], reg: true },
    location: { v: ["3.6%", "calc(96.8% - 1.5% - min(480px * var(--s), 34vw))", "96.8%"], h: ["calc(64px * var(--s))"], reg: true },
    resume: { v: [], h: [] },
    devlog: { v: ["3.6%", "78%", "96.8%"], h: ["calc(64px * var(--s))"], reg: true },
    column: { v: ["3.6%", "48%", "96.8%"], h: ["calc(64px * var(--s))"], reg: true },
    band: { v: ["3.6%", "96.8%"], h: ["calc(64px * var(--s))", "calc(100% - 3vh)"], reg: true },
    card: { v: ["3.6%", "calc(96.8% - 1.2% - min(440px * var(--s), 31vw))", "96.8%"], h: ["calc(64px * var(--s))"], reg: true },
    showcase: { v: ["3.6%", "calc(96.8% - 1.2% - min(440px * var(--s), 32vw) - 9px * var(--s))", "96.8%"], h: ["calc(64px * var(--s))"], reg: true },
    gallery: { v: ["3.6%", "96.8%"], h: ["calc(64px * var(--s))", "calc(174px * var(--s))"], reg: true },
    mobileHome: { v: ["calc(16px * var(--s))", "calc(100% - 16px * var(--s))"], h: ["calc(150px * var(--s))"], reg: false },
    mobileStation: { v: ["calc(16px * var(--s))", "calc(100% - 16px * var(--s))"], h: ["calc(64px * var(--s))"], reg: false },
  },

  fx: {
    rulesOutMs: 260,
    rulesAnims: ["cross", "converge", "sweep", "draw", "blink"],
    rulesInMs: 1100,
    collapseMs: 420,
    blinkMs: 360,
    armMs: 140,
    staggerMs: 110,
    scramble: true,
  },
};
