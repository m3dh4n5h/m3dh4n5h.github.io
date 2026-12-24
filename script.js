// Nav: mark the section currently in the middle of the screen.
const header = document.querySelector('.site-header');
const links = new Map(
  [...document.querySelectorAll('nav a')].map(link => [link.hash.slice(1), link])
);

const observer = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    const link = links.get(target.id);
    if (!link) continue;
    if (isIntersecting) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}, { rootMargin: '-50% 0px -50% 0px' });

document.querySelectorAll('main section[id]').forEach(section => observer.observe(section));

// Small screens: the links open as a full-screen menu.
const menuButton = document.querySelector('.menu-button');

function setMenu(open) {
  header.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', open);
  menuButton.textContent = open ? 'Close' : 'Menu';
  document.body.style.overflow = open ? 'hidden' : '';
  document.querySelector('main').inert = open;
  document.querySelector('footer').inert = open;
}

menuButton.addEventListener('click', () => setMenu(!header.classList.contains('menu-open')));
header.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !header.classList.contains('menu-open')) return;
  setMenu(false);
  menuButton.focus();
});
matchMedia('(min-width: 901px)').addEventListener('change', () => setMenu(false));

// Hero: flowing water lines that thicken into a portrait. portrait-map.png
// holds how dark each point is; darker points get thicker lines. The lines
// form the face on load, move with the mouse and scroll, then come to rest.
const canvas = document.querySelector('.engraving');
const ctx = canvas.getContext('2d');
const text = document.querySelector('.hero-text');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const MAP_W = 320, MAP_H = 400;
const mouse = { x: 0, y: 0, pull: 0, target: 0 };
let map = null;
let width = 0, height = 0, gap = 6, frame = 0;
let face = { x: 0, y: 0, w: 1, h: 1 };
let wide = true, textTop = 0, last = 0;
let shown = 0, flow = 0, flowTarget = 0;

const clamp = value => Math.min(1, Math.max(0, value));

function darkness(x, y) {
  const u = Math.min((x - face.x) / face.w * (MAP_W - 1), MAP_W - 1.01);
  const v = (y - face.y) / face.h * (MAP_H - 1);
  if (u < 0 || v < 0 || v >= MAP_H - 1) return 0;
  const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * MAP_W + i;
  return ((map[k] * (1 - a) + map[k + 1] * a) * (1 - b)
    + (map[k + MAP_W] * (1 - a) + map[k + MAP_W + 1] * a) * b) / 255;
}

function draw() {
  const melt = clamp(scrollY / (height * 0.7));
  const strength = map ? shown * (1 - melt) : 0;
  const swell = gap * (4 - strength * 3);
  const xStep = width > 700 ? 4 : 2;

  // Heights of one line at every x in xs. The sines are split into parts that
  // depend on x alone, so each is computed once per frame instead of per line.
  function waves(xs) {
    const parts = xs.map(x => [
      Math.sin(x * 0.0042 + flow), Math.cos(x * 0.0042 + flow),
      Math.sin(x * 0.0017 + flow * 0.6), Math.cos(x * 0.0017 + flow * 0.6),
      mouse.pull < 0.001 ? 0 : 0.7 * mouse.pull * Math.exp(-(((x - mouse.x) / 95) ** 2)),
    ]);
    return base => {
      const s1 = Math.sin(base * 0.011) * swell, c1 = Math.cos(base * 0.011) * swell;
      const s2 = Math.sin(base * 0.017) * swell * 1.4, c2 = Math.cos(base * 0.017) * swell * 1.4;
      return i => {
        const p = parts[i];
        const y = base + p[0] * c1 + p[1] * s1 + p[2] * c2 - p[3] * s2;
        if (p[4] < 0.002) return y;
        const dy = y - mouse.y;
        return y + dy * p[4] * Math.exp(-((dy / 70) ** 2));
      };
    };
  }

  ctx.clearRect(0, 0, width, height);

  // Thin water lines across the whole hero.
  let xs = range(-12, width + 12, 12);
  let wave = waves(xs);
  ctx.beginPath();
  for (let base = -swell * 3; base < height + swell * 3; base += gap) {
    const lineY = wave(base);
    xs.forEach((x, i) => (i ? ctx.lineTo(x, lineY(i)) : ctx.moveTo(x, lineY(i))));
  }
  ctx.stroke();

  // The same lines, thickened wherever the portrait is dark.
  if (strength > 0.01) {
    ctx.beginPath();
    xs = range(face.x, face.x + face.w, xStep);
    wave = waves(xs);
    for (let base = face.y - swell * 3; base < height + swell * 3; base += gap) {
      const under = [];
      const lineY = wave(base);
      for (let i = 0; i < xs.length; i++) {
        const x = xs[i], y = lineY(i);
        const half = darkness(x, y) * strength * gap * 0.48;
        if (half > 0.12) {
          if (under.length) ctx.lineTo(x, y - half);
          else ctx.moveTo(x, y - half);
          under.push(x, y + half);
        } else closeLine(under);
      }
      closeLine(under);
    }
    ctx.fill();
  }

  // On narrow screens the portrait sits above the text and fades into it.
  if (!wide) fadeBelow(textTop - 90, textTop + 5);
}

function range(from, to, step) {
  return Array.from({ length: Math.ceil((to - from) / step) + 1 }, (_, i) => from + i * step);
}

function closeLine(under) {
  if (!under.length) return;
  for (let i = under.length - 2; i >= 0; i -= 2) ctx.lineTo(under[i], under[i + 1]);
  ctx.closePath();
  under.length = 0;
}

function fadeBelow(from, to) {
  const fade = ctx.createLinearGradient(0, from, 0, to);
  fade.addColorStop(0, 'transparent');
  fade.addColorStop(1, '#000');
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fade;
  ctx.fillRect(0, from, width, height);
  ctx.restore();
}

function step(now) {
  // Ease by elapsed time so slow and fast screens match.
  const ticks = last ? Math.min((now - last) / 16.7, 6) : 1;
  const ease = rate => 1 - (1 - rate) ** ticks;
  last = now;
  const shownGap = (map ? 1 : 0) - shown;
  const flowGap = flowTarget + scrollY * 0.004 - flow;
  const pullGap = mouse.target - mouse.pull;
  shown += shownGap * ease(0.035);
  flow += flowGap * ease(0.06);
  mouse.pull += pullGap * ease(0.1);
  draw();
  const moving = Math.max(Math.abs(shownGap), Math.abs(flowGap), Math.abs(pullGap)) > 0.002;
  frame = moving ? requestAnimationFrame(step) : 0;
  if (!frame) last = 0;
}

function wake() {
  if (still.matches || frame || scrollY > height + 100) return;
  frame = requestAnimationFrame(step);
}

function layout() {
  const scale = Math.min(devicePixelRatio, 2);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  ctx.fillStyle = getComputedStyle(canvas).color;
  ctx.strokeStyle = getComputedStyle(canvas).getPropertyValue('--water');
  ctx.lineWidth = 0.75;
  wide = width > 900;
  textTop = text.offsetTop;
  const w = wide
    ? Math.min(height * MAP_W / MAP_H, width * 0.48)
    : Math.min(width, (textTop + 50) * MAP_W / MAP_H);
  const h = w * MAP_H / MAP_W;
  face = { x: width - w, y: wide ? height - h : 4, w, h };
  gap = Math.max(3.2, h / 185);
  draw();
}

new ResizeObserver(layout).observe(canvas);
addEventListener('scroll', wake, { passive: true });

document.querySelector('.hero').addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return;
  const box = canvas.getBoundingClientRect();
  mouse.x = event.clientX - box.left;
  mouse.y = event.clientY - box.top;
  mouse.target = 1;
  flowTarget += Math.hypot(event.movementX, event.movementY) * 0.0012;
  wake();
});
document.querySelector('.hero').addEventListener('pointerleave', () => { mouse.target = 0; wake(); });

const image = new Image();
image.onload = () => {
  const buffer = document.createElement('canvas');
  buffer.width = MAP_W;
  buffer.height = MAP_H;
  const pixels = buffer.getContext('2d');
  pixels.drawImage(image, 0, 0);
  const { data } = pixels.getImageData(0, 0, MAP_W, MAP_H);
  map = new Uint8Array(MAP_W * MAP_H);
  for (let i = 0; i < map.length; i++) map[i] = data[i * 4];
  if (still.matches) { shown = 1; draw(); }
  else wake();
};
image.src = 'assets/portrait-map.png';
