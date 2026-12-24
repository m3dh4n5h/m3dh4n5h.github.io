const still = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const clamp = value => Math.min(1, Math.max(0, value));

/* Nav */

const header = document.querySelector('.site-header');
const nav = header.querySelector('nav');
const links = new Map([...nav.querySelectorAll('a')].map(link => [link.hash.slice(1), link]));
const navLine = document.createElement('i');
navLine.className = 'nav-line';
nav.append(navLine);

// Glide the underline to a link, or hide it when no section is current.
function underline(link) {
  if (link) {
    // Appear in place instead of sliding in from the last position.
    if (!navLine.style.opacity || navLine.style.opacity === '0') {
      navLine.style.transition = 'none';
      navLine.style.transform = `translateX(${link.offsetLeft}px) scaleX(${link.offsetWidth})`;
      navLine.getBoundingClientRect();
      navLine.style.transition = '';
    }
    navLine.style.transform = `translateX(${link.offsetLeft}px) scaleX(${link.offsetWidth})`;
  }
  navLine.style.opacity = link ? 1 : 0;
}

const currentLink = () => nav.querySelector('[aria-current]');

// Mark the section in the middle of the screen.
const spy = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    const link = links.get(target.id);
    if (!link) continue;
    if (isIntersecting) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  underline(currentLink());
}, { rootMargin: '-50% 0px -50% 0px' });
document.querySelectorAll('main section[id]').forEach(section => spy.observe(section));

nav.addEventListener('pointerover', event => {
  const link = event.target.closest('a');
  if (link && event.pointerType === 'mouse') underline(link);
});
nav.addEventListener('pointerleave', () => underline(currentLink()));
document.fonts.ready.then(() => underline(currentLink()));

// Small screens: the links open as a full-screen menu.
const menuButton = document.querySelector('.menu-button');

function setMenu(open) {
  header.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', open);
  menuButton.setAttribute('aria-label', open ? 'Close' : 'Menu');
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
matchMedia('(min-width: 901px)').addEventListener('change', () => {
  setMenu(false);
  underline(currentLink());
});

/* Entrances */

// Run a callback once, when an element first scrolls into view.
function onArrival(elements, callback) {
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      callback(target);
    }
  }, { rootMargin: '0px 0px -12% 0px' });
  elements.forEach(element => observer.observe(element));
}

// Split a heading into letters, keeping one plain copy for screen readers.
function splitLetters(heading) {
  const plain = document.createElement('span');
  plain.className = 'sr';
  plain.textContent = heading.textContent;
  const visual = document.createElement('span');
  visual.ariaHidden = 'true';
  for (const node of [...heading.childNodes]) {
    if (node.nodeName === 'BR') { visual.append(node); continue; }
    for (const text of node.textContent.trim().split(/\s+/)) {
      const word = document.createElement('span');
      word.className = 'word';
      for (const letter of text) {
        const span = document.createElement('span');
        span.textContent = letter;
        word.append(span);
      }
      visual.append(word, ' ');
    }
  }
  heading.replaceChildren(plain, visual);
  return [...visual.querySelectorAll('.word span')];
}

function rise(letters, delay = 0, stagger = 22) {
  letters.forEach((letter, i) => {
    letter.style.transform = '';
    letter.animate(
      { transform: ['translateY(115%)', 'none'] },
      { duration: 900, delay: delay + i * stagger, easing: EASE, fill: 'backwards' }
    );
  });
}

const intro = document.querySelector('.hero-text');
const lead = document.querySelector('.lead');

if (!still.matches) {
  rise(splitLetters(intro.querySelector('h1')), 100, 28);
  intro.querySelectorAll('p, .button').forEach((element, i) => element.animate(
    { opacity: [0, 1], transform: ['translateY(14px)', 'none'] },
    { duration: 800, delay: 650 + i * 100, easing: EASE, fill: 'backwards' }
  ));

  const headings = new Map();
  document.querySelectorAll('h2').forEach(heading => {
    const letters = splitLetters(heading);
    letters.forEach(letter => { letter.style.transform = 'translateY(115%)'; });
    headings.set(heading, letters);
  });
  onArrival([...headings.keys()], heading => rise(headings.get(heading)));
  onArrival(document.querySelectorAll('.entries article'), entry => entry.classList.add('seen'));

  // The opening line of About darkens word by word with the scroll.
  lead.innerHTML = lead.textContent.trim().split(/\s+/).map(word => `<span>${word}</span>`).join(' ');
  const words = [...lead.children];
  const readLead = () => {
    const progress = (innerHeight * 0.92 - lead.getBoundingClientRect().top) / (innerHeight * 0.45);
    words.forEach((word, i) => { word.style.opacity = 0.18 + 0.82 * clamp(progress * (words.length + 3) - i); });
  };
  addEventListener('scroll', readLead, { passive: true });
  addEventListener('resize', readLead);
  readLead();
}
intro.classList.add('ready');

/* Water lines */

// Fills a canvas with flowing lines that thicken wherever a picture is dark.
// `place` returns the picture: { map, mapW, mapH, x, y, w, h, gap, fade }.
// `form` says how fully it has formed, from 0 (plain water) to 1. The lines
// move with the scroll and mouse, then rest.
function water(canvas, area, { place, form, picky = 1 }) {
  const ctx = canvas.getContext('2d');
  const mouse = { x: 0, y: 0, pull: 0, target: 0 };
  let picture = null;
  let width = 0, height = 0, frame = 0, last = 0;
  let shown = 0, flow = scrollY * 0.004, drift = 0;

  function darkness(x, y) {
    const { map, mapW, mapH } = picture;
    const u = Math.min((x - picture.x) / picture.w * (mapW - 1), mapW - 1.01);
    const v = (y - picture.y) / picture.h * (mapH - 1);
    if (u < 0 || v < 0 || v >= mapH - 1) return 0;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * mapW + i;
    return ((map[k] * (1 - a) + map[k + 1] * a) * (1 - b)
      + (map[k + mapW] * (1 - a) + map[k + mapW + 1] * a) * b) / 255;
  }

  function draw() {
    const gap = picture?.gap ?? 5;
    const strength = picture?.map ? shown * (still.matches ? 1 : form(height)) : 0;
    const swell = gap * (4 - strength * 3);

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

    let xs = range(-12, width + 12, 12);
    let wave = waves(xs);
    ctx.beginPath();
    for (let base = -swell * 3; base < height + swell * 3; base += gap) {
      const lineY = wave(base);
      xs.forEach((x, i) => (i ? ctx.lineTo(x, lineY(i)) : ctx.moveTo(x, lineY(i))));
    }
    ctx.stroke();

    if (strength > 0.01) {
      xs = range(picture.x, picture.x + picture.w, (width > 700 ? 4 : 2) / picky);
      wave = waves(xs);
      ctx.beginPath();
      for (let base = -swell * 3; base < height + swell * 3; base += gap) {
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

    if (picture?.fade) fadeOut(...picture.fade);
  }

  function closeLine(under) {
    if (!under.length) return;
    for (let i = under.length - 2; i >= 0; i -= 2) ctx.lineTo(under[i], under[i + 1]);
    ctx.closePath();
    under.length = 0;
  }

  // Erase from one height to another, and everything beyond.
  function fadeOut(from, to) {
    const fade = ctx.createLinearGradient(0, from, 0, to);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(1, '#000');
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade;
    ctx.fillRect(0, Math.min(from, to < from ? 0 : from), width, to < from ? from : height);
    ctx.restore();
  }

  function step(now) {
    // Ease by elapsed time so slow and fast screens match.
    const ticks = last ? Math.min((now - last) / 16.7, 6) : 1;
    const ease = rate => 1 - (1 - rate) ** ticks;
    last = now;
    const shownGap = (picture?.map ? 1 : 0) - shown;
    const flowGap = drift + scrollY * 0.004 - flow;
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
    if (still.matches || frame) return;
    const { top, bottom } = canvas.getBoundingClientRect();
    if (bottom < -100 || top > innerHeight + 100) return;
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
    picture = place(width, height);
    if (still.matches && picture.map) shown = 1;
    draw();
    wake();
  }

  new ResizeObserver(layout).observe(canvas);
  addEventListener('scroll', wake, { passive: true });
  area.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const box = canvas.getBoundingClientRect();
    mouse.x = event.clientX - box.left;
    mouse.y = event.clientY - box.top;
    mouse.target = 1;
    drift += Math.hypot(event.movementX, event.movementY) * 0.0012;
    wake();
  });
  area.addEventListener('pointerleave', () => { mouse.target = 0; wake(); });

  return { layout, draw, state: () => ({ shown, frame }) };
}

function range(from, to, step) {
  return Array.from({ length: Math.ceil((to - from) / step) + 1 }, (_, i) => from + i * step);
}

// Read a drawing as one darkness value (0 to 255) per pixel.
function readMap(source, mapW, mapH, channel) {
  const { data } = source.getImageData(0, 0, mapW, mapH);
  const map = new Uint8Array(mapW * mapH);
  for (let i = 0; i < map.length; i++) map[i] = data[i * 4 + channel];
  return map;
}

function sheet(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { willReadFrequently: true });
}

// Hero: the portrait. It melts back into water as the page scrolls.
const heroCanvas = document.querySelector('.engraving');
const PORTRAIT_W = 320, PORTRAIT_H = 400;
let portrait = null;

const hero = water(heroCanvas, document.querySelector('.hero'), {
  form: height => 1 - clamp(scrollY / (height * 0.7)),
  place(width, height) {
    const wide = width > 900;
    const textTop = intro.offsetTop;
    const w = wide
      ? Math.min(height * PORTRAIT_W / PORTRAIT_H, width * 0.48)
      : Math.min(width, (textTop + 50) * PORTRAIT_W / PORTRAIT_H);
    const h = w * PORTRAIT_H / PORTRAIT_W;
    return {
      map: portrait, mapW: PORTRAIT_W, mapH: PORTRAIT_H,
      x: width - w, y: wide ? height - h : 4, w, h,
      gap: Math.max(3.2, h / 185),
      // On narrow screens the portrait sits above the text and fades into it.
      fade: wide ? null : [textTop - 90, textTop + 5],
    };
  },
});

const image = new Image();
image.onload = () => {
  const pixels = sheet(PORTRAIT_W, PORTRAIT_H);
  pixels.drawImage(image, 0, 0);
  portrait = readMap(pixels, PORTRAIT_W, PORTRAIT_H, 0);
  hero.layout();
};
image.src = 'assets/portrait-map.png';

// Contact: the water swells into "Say hello" as it scrolls into view.
const helloCanvas = document.querySelector('.hello');
const SERIF = '"Libre Caslon Condensed"';
let serifReady = false;

const hello = water(helloCanvas, helloCanvas, {
  picky: 2,
  form: height => clamp((innerHeight - helloCanvas.getBoundingClientRect().top - height * 0.35) / (height * 0.6)),
  place(width, height) {
    const lines = width > 600 ? ['Say hello'] : ['Say', 'hello'];
    const left = document.querySelector('.contact h2').getBoundingClientRect().left;
    const pen = sheet(width, height);
    pen.font = `100px ${SERIF}`;
    const widest = Math.max(...lines.map(line => pen.measureText(line).width));
    const size = Math.min((width - left * 2) / widest * 100, height * 0.86 / (0.02 + lines.length * 1.05));
    pen.font = `${size}px ${SERIF}`;
    const bottom = height - size * 0.34;
    lines.forEach((line, i) => pen.fillText(line, left, bottom - (lines.length - 1 - i) * size * 1.12));
    return {
      map: serifReady ? readMap(pen, width, height, 3) : null, mapW: width, mapH: height,
      x: 0, y: 0, w: width, h: height,
      gap: Math.max(3.2, size / 62),
      fade: [height * 0.14, 0],
    };
  },
});

document.fonts.load(`100px ${SERIF}`).then(() => {
  serifReady = true;
  hello.layout();
});
