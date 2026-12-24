const still = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
let opened = still.matches;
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

// Play a title each time it scrolls into view, and reset it once it has left.
function onView(elements, margin, enter, leave) {
  const entering = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) enter(entry.target);
  }), { rootMargin: `0px 0px -${margin}% 0px` });
  const leaving = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) leave(entry.target);
  }));
  elements.forEach(element => { entering.observe(element); leaving.observe(element); });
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

// Decode a title: every letter flickers through others, then locks into place
// from left to right. Widths are pinned meanwhile so the line does not jump.
// Each letter only swaps with others about as wide, so they never overlap.
const LETTERS = ['fijlrt', 'aceghnopsuvxz', 'mw', 'ABEHKNRSX'];
const swapFor = letter => {
  const set = LETTERS.find(group => group.includes(letter)) ?? LETTERS[letter === letter.toLowerCase() ? 1 : 3];
  return set[Math.floor(Math.random() * set.length)];
};

function decode(letters, duration) {
  const cells = letters.map(cell => ({ cell, letter: cell.dataset.letter ??= cell.textContent, width: cell.getBoundingClientRect().width }));
  cells.forEach(({ cell, width }) => { cell.style.width = `${width}px`; });
  const start = performance.now();
  let tick = -1;
  (function flicker(now) {
    const progress = clamp((now - start) / duration);
    // Swap letters about 20 times a second, whatever the screen's refresh rate.
    const turn = Math.floor((now - start) / 50);
    if (turn !== tick || progress === 1) {
      tick = turn;
      cells.forEach(({ cell, letter }, i) => {
        const locked = progress === 1 || progress * 1.25 - 0.25 > i / cells.length;
        cell.textContent = locked ? letter : swapFor(letter);
        if (locked) cell.style.width = '';
      });
    }
    if (progress < 1) requestAnimationFrame(flicker);
  })(start);
}

const intro = document.querySelector('.hero-text');
const lead = document.querySelector('.lead');

if (!still.matches) {
  // Section titles decode.
  const headings = new Map();
  document.querySelectorAll('h2').forEach(heading => headings.set(heading, splitLetters(heading)));
  onView([...headings.keys()], 14, heading => {
    if (heading.style.opacity !== '0') return;
    heading.style.opacity = '';
    decode(headings.get(heading), 900);
  }, heading => { heading.style.opacity = 0; });

  // Entry names are uncovered from left to right, which keeps their link underline.
  onView(document.querySelectorAll('h3'), 5, title => {
    if (title.style.opacity !== '0') return;
    title.style.opacity = '';
    title.animate(
      { clipPath: ['inset(-10% 100% -20% 0)', 'inset(-10% 0 -20% 0)'] },
      { duration: 900, easing: EASE }
    );
    title.closest('article').classList.add('seen');
  }, title => { title.style.opacity = 0; });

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
} else {
  // Reduced motion: titles fade in without moving.
  onView(document.querySelectorAll('h2, h3'), 5, title => {
    if (title.style.opacity !== '0') return;
    title.style.opacity = '';
    title.animate({ opacity: [0, 1] }, { duration: 700, easing: 'ease' });
  }, title => { title.style.opacity = 0; });
}

/* Water lines */

// Fills a canvas with flowing lines that thicken wherever a picture is dark.
// `place` returns the picture: { shade, x, w, gap, fade }, where shade gives the
// darkness (0 to 1) at a point and x and w are the columns the picture covers.
// `form` says how fully it has formed, from 0 (plain water) to 1. The lines
// move with the scroll and mouse, then rest.
function water(canvas, area, { place, form, picky = 1 }) {
  const ctx = canvas.getContext('2d');
  const mouse = { x: 0, y: 0, pull: 0, target: 0 };
  let picture = null;
  let width = 0, height = 0, frame = 0, last = 0;
  let shown = 0, flow = scrollY * 0.004, drift = 0;

  function draw() {
    const gap = picture?.gap ?? 5;
    const strength = picture?.shade ? shown * (still.matches ? 1 : form(height)) : 0;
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
          const half = picture.shade(x, y, strength, flow) * gap * 0.48;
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
    const shownGap = (picture?.shade ? 1 : 0) - shown;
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
    if (still.matches && picture.shade) shown = 1;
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

// Turn a drawing into a shade: its opacity at any point, smoothed between pixels.
function readShade(source, w, h) {
  const { data } = source.getImageData(0, 0, w, h);
  const alpha = (x, y) => data[(y * w + x) * 4 + 3];
  return (x, y, strength) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 0;
    return ((alpha(i, j) * (1 - a) + alpha(i + 1, j) * a) * (1 - b)
      + (alpha(i, j + 1) * (1 - a) + alpha(i + 1, j + 1) * a) * b) / 255 * strength;
  };
}

function sheet(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { willReadFrequently: true });
}

let sun;

// Hero: a sun that rises out of the water on load, and sets as the page scrolls.
const hero = water(document.querySelector('.sunrise'), document.querySelector('.hero'), {
  form: height => 1 - clamp(scrollY / (height * 0.75)),
  place(width, height) {
    const wide = width > 900;
    const textTop = intro.offsetTop;
    const floor = wide ? height : textTop;
    const radius = wide ? Math.min(height * 0.32, width * 0.19) : Math.min(floor * 0.36, width * 0.36);
    const centerX = width * (wide ? 0.75 : 0.5);
    const horizon = floor * (wide ? 0.7 : 0.74);
    const highest = horizon - radius * 0.8;

    function shade(x, y, strength, flow) {
      const centerY = highest + (1 - strength) * radius * 2;
      const dx = x - centerX;
      if (y < horizon) {
        // The sun: light at its top, dark towards the water.
        const edge = clamp((radius - Math.hypot(dx, y - centerY)) / 3);
        return edge && edge * (0.25 + 0.6 * clamp((y - centerY + radius) / (radius * 1.8)));
      }
      // Its reflection: bands that break up and fade with depth.
      const depth = (y - horizon) / (floor - horizon);
      const up = clamp((horizon - centerY + radius) / radius);
      const sway = radius * 0.16 * depth * Math.sin(y * 0.07 + flow * 3);
      const reach = radius * (0.95 - depth * 0.3) * (0.72 + 0.28 * Math.sin(y * 0.19 - flow * 4));
      return 0.8 * up * clamp(1 - depth) * clamp((reach - Math.abs(dx - sway)) / (radius * 0.12));
    }

    sun = { left: centerX - radius, top: highest - radius, width: radius * 2, height: radius * 2 };

    return {
      shade: opened ? shade : null, x: centerX - radius * 1.2, w: radius * 2.4,
      gap: Math.max(4.5, radius / 38),
      // On narrow screens the scene sits above the text and fades into it.
      fade: wide ? null : [textTop - 60, textTop + 5],
    };
  },
});

// Corner marks close in on the sun, then on whichever entry is being read:
// the one under the mouse, or on touch screens the one mid-screen.
const main = document.querySelector('main');
const corners = Array.from({ length: 4 }, () => {
  const corner = document.createElement('i');
  corner.className = 'lock';
  corner.ariaHidden = 'true';
  main.append(corner);
  return corner;
});
let locked = null;

function lock(target) {
  locked = target;
  corners.forEach(corner => { corner.style.opacity = target ? 1 : 0; });
  if (!target) return;
  let box = sun;
  let space = 18;
  if (target !== 'sun') {
    const a = target.getBoundingClientRect(), b = main.getBoundingClientRect();
    box = { left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height };
    space = innerWidth > 900 ? 22 : 12;
  }
  const left = box.left - space, top = box.top - space;
  const right = box.left + box.width + space - 14, bottom = box.top + box.height + space - 14;
  [[left, top], [right, top], [right, bottom], [left, bottom]].forEach(([x, y], i) => {
    corners[i].style.transform = `translate(${x}px, ${y}px)`;
  });
}

const entriesList = document.querySelectorAll('.entries article, .impact-grid article');
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  entriesList.forEach(entry => entry.addEventListener('pointerenter', () => lock(entry)));
} else {
  const middle = new IntersectionObserver(seen => seen.forEach(entry => {
    if (entry.isIntersecting) lock(entry.target);
  }), { rootMargin: '-45% 0px -55% 0px' });
  entriesList.forEach(entry => middle.observe(entry));
}
addEventListener('scroll', () => {
  const inHero = scrollY < innerHeight * 0.15;
  if (!opened) return;
  if (inHero && locked !== 'sun') lock('sun');
  else if (!inHero && locked === 'sun') lock(null);
}, { passive: true });
addEventListener('resize', () => lock(locked));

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
      shade: serifReady ? readShade(pen, width, height) : null, x: 0, w: width,
      gap: Math.max(3.2, size / 62),
      fade: [height * 0.14, 0],
    };
  },
});

document.fonts.load(`100px ${SERIF}`).then(() => {
  serifReady = true;
  hello.layout();
});

/* Opening: a bar runs across a black screen, then the name decodes, the sun
   rises, and the corner marks close in on it. */

function open() {
  opened = true;
  document.documentElement.classList.add('ready');
  hero.layout();
  const atTop = scrollY < innerHeight * 0.15;
  if (still.matches) {
    if (atTop) lock('sun');
    return;
  }
  const appear = (element, delay, from = 'none') => element.animate(
    { opacity: [0, 1], transform: [from, 'none'] },
    { duration: 900, delay, easing: EASE, fill: 'backwards' }
  );
  decode(splitLetters(intro.querySelector('h1')), 1300);
  appear(header, 200);
  appear(document.querySelector('.sunrise'), 0);
  intro.querySelectorAll('p, .button').forEach((element, i) => appear(element, 700 + i * 120, 'translateY(14px)'));

  if (!atTop) return;
  corners.forEach((corner, i) => {
    const x = i === 0 || i === 3 ? 24 : innerWidth - 38;
    const y = i < 2 ? 24 : innerHeight - 110;
    corner.style.transform = `translate(${x}px, ${y}px)`;
  });
  setTimeout(() => { if (!locked && scrollY < innerHeight * 0.15) lock('sun'); }, 1000);
}

if (still.matches) open();
else {
  const bar = document.createElement('i');
  bar.className = 'load-bar';
  document.body.append(bar);
  bar.animate({ transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: 900, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' })
    .finished.then(() => {
      open();
      bar.animate({ opacity: [1, 0] }, { duration: 400, fill: 'forwards' }).finished.then(() => bar.remove());
    });
}
