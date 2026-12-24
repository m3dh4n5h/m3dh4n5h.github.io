const still = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
let opened = still.matches;
const hasMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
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

// Decode text: each letter starts as a redaction bar, flickers through symbols,
// then lands in the accent color, from left to right. Widths are pinned meanwhile
// and symbols are picked to fit them, so nothing jumps or overlaps.
const SYMBOLS = '#%&/\\|<>[]{}()+=*!?:;$@0123456789XKVZxz';
const ruler = document.createElement('canvas').getContext('2d');
const symbolWidths = new Map();

function symbolsFor(font, room) {
  if (!symbolWidths.has(font)) {
    ruler.font = `100px ${font}`;
    symbolWidths.set(font, [...SYMBOLS].map(symbol => [symbol, ruler.measureText(symbol).width / 100]));
  }
  const fits = symbolWidths.get(font).filter(([, width]) => width <= room * 1.08 && width >= room * 0.45);
  return fits.length ? fits.map(([symbol]) => symbol) : ['|', '/', '!'];
}

function decode(letters, duration, redact = false) {
  const { fontFamily, fontSize } = getComputedStyle(letters[0]);
  const run = letters.run = (letters.run ?? 0) + 1;
  const cells = letters.map(cell => {
    const { width } = cell.getBoundingClientRect();
    return { cell, width, letter: cell.dataset.letter ??= cell.textContent };
  });
  cells.forEach(item => {
    item.cell.style.width = `${item.width}px`;
    item.symbols = symbolsFor(fontFamily, item.width / parseFloat(fontSize));
  });
  const start = performance.now();
  let tick = -1;
  (function flicker(now) {
    if (letters.run !== run) return;
    const progress = clamp((now - start) / duration);
    // Swap symbols about 18 times a second, whatever the screen's refresh rate.
    const turn = Math.floor((now - start) / 55);
    if (turn !== tick || progress === 1) {
      tick = turn;
      cells.forEach(({ cell, letter, symbols }, i) => {
        const place = i / cells.length;
        const solved = progress === 1 || progress > 0.35 + place * 0.55;
        const hidden = redact && progress < 0.08 + place * 0.5;
        cell.textContent = solved || hidden ? letter : symbols[Math.floor(Math.random() * symbols.length)];
        cell.className = hidden ? 'redacted' : solved && progress < 0.45 + place * 0.55 ? 'solved' : '';
        if (solved) cell.style.width = '';
      });
    }
    if (progress < 1) requestAnimationFrame(flicker);
  })(start);
}

// Find every line of text in a block: its words, position and style.
function linesOf(block) {
  const box = block.getBoundingClientRect();
  const lines = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    let line = null, last = 0;
    // Lines can also break after a hyphen, so hyphenated words are measured in parts.
    for (const { 0: word, index } of node.data.matchAll(/[^\s-]*-+|[^\s-]+/g)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const at = range.getClientRects()[0];
      if (!at) continue;
      const gap = index > last ? ' ' : '';
      last = index + word.length;
      if (line && Math.abs(at.top - box.top - line.top) < 2) line.text += gap + word;
      else {
        line = { text: word, top: at.top - box.top, left: at.left - box.left, height: at.height, style: getComputedStyle(node.parentElement) };
        lines.push(line);
      }
    }
  }
  return lines.sort((a, b) => a.top - b.top);
}

// Unscramble a whole block: symbols type in line by line, then turn into the text.
// It is painted on a canvas over the block, so the browser lays nothing out.
function unscramble(block) {
  const layer = document.createElement('canvas');
  const pen = layer.getContext('2d');
  const scale = Math.min(devicePixelRatio, 2);
  const spare = 12;
  const width = block.clientWidth + spare, height = block.clientHeight + spare;
  layer.className = 'cipher';
  layer.ariaHidden = 'true';
  layer.width = width * scale;
  layer.height = height * scale;
  layer.style.width = `${width}px`;
  layer.style.height = `${height}px`;
  pen.scale(scale, scale);

  const signal = getComputedStyle(document.documentElement).getPropertyValue('--signal');
  const lines = linesOf(block).map(({ text, top, left, style }) => {
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const spacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    pen.font = font;
    pen.letterSpacing = spacing;
    return { text, left, font, spacing, color: style.color, base: top + pen.measureText(text).fontBoundingBoxAscent };
  });
  block.append(layer);

  const start = performance.now();
  let tick = -1;
  (function step(now) {
    const progress = clamp((now - start) / 1500);
    const turn = Math.floor((now - start) / 80);
    if (turn !== tick) {
      tick = turn;
      pen.clearRect(0, 0, width, height);
      lines.forEach(({ text, left, font, spacing, color, base }, i) => {
        // Each line runs over 60% of the time, starting a little after the last.
        const p = clamp((progress - i / lines.length * 0.4) / 0.6);
        const typed = Math.round(text.length * clamp(p / 0.45));
        const solved = Math.round(text.length * clamp((p - 0.3) / 0.6));
        const settled = p === 1 ? text.length : Math.max(0, solved - 5);
        const noise = text.slice(solved, typed)
          .replace(/\S/g, () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]);
        pen.font = font;
        pen.letterSpacing = spacing;
        let x = left;
        [[text.slice(0, settled), color], [text.slice(settled, solved), signal], [noise, color]].forEach(([part, ink]) => {
          if (!part) return;
          pen.fillStyle = ink;
          pen.fillText(part, x, base);
          x += pen.measureText(part).width;
        });
      });
    }
    if (progress < 1) requestAnimationFrame(step);
    else {
      block.classList.remove('veiled');
      layer.remove();
    }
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
    decode(headings.get(heading), 1200, true);
  }, heading => { heading.style.opacity = 0; });

  if (hasMouse) {
    // Entry names are uncovered from left to right, which keeps their link
    // underline, while the line under them decodes.
    const roles = new Map();
    document.querySelectorAll('.role').forEach(role => roles.set(role, splitLetters(role)));
    onView(document.querySelectorAll('h3'), 5, title => {
      if (title.style.opacity !== '0') return;
      title.style.opacity = '';
      title.animate(
        { clipPath: ['inset(-10% 100% -20% 0)', 'inset(-10% 0 -20% 0)'] },
        { duration: 900, easing: EASE }
      );
      const entry = title.closest('article');
      entry.classList.add('seen');
      decode(roles.get(entry.querySelector('.role')), 900);
    }, title => { title.style.opacity = 0; });
  } else {
    // Touch screens: each entry appears out of nothing, once, as one block.
    const entries = document.querySelectorAll('.entries article, .impact-grid article');
    entries.forEach(entry => entry.classList.add('veiled'));
    const arriving = new IntersectionObserver(seen => seen.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      arriving.unobserve(target);
      target.classList.add('seen');
      unscramble(target);
    }), { rootMargin: '0px 0px -12% 0px' });
    entries.forEach(entry => arriving.observe(entry));
  }

  // Menu links decode under the mouse, and as the phone menu opens.
  const labels = [...links.values()].map(link => splitLetters(link.firstElementChild));
  [...links.values()].forEach((link, i) => link.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') decode(labels[i], 450);
  }));
  menuButton.addEventListener('click', () => {
    if (header.classList.contains('menu-open')) labels.forEach((label, i) => decode(label, 700 + i * 90));
  });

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
    if (picture?.shade) picture.track?.(strength);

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

    sun = { left: centerX - radius, top: highest - radius, width: radius * 2, height: radius * 2, horizon };
    if (locked === 'sun') lock('sun', true);

    return {
      shade: opened ? shade : null, x: centerX - radius * 1.2, w: radius * 2.4,
      gap: Math.max(4.5, radius / 38),
      track: strength => follow((1 - strength) * radius * 2),
      // On narrow screens the scene sits above the text and fades into it.
      fade: wide ? null : [textTop - 60, textTop + 5],
    };
  },
});

// Corner marks close in on the sun, then on the entry under the mouse. Touch
// screens only get the sun, so nothing chases the page while it scrolls.
const main = document.querySelector('main');
const corners = Array.from({ length: 4 }, () => {
  const corner = document.createElement('i');
  corner.className = 'lock';
  corner.ariaHidden = 'true';
  main.append(corner);
  return corner;
});
const scope = document.querySelector('.scope');
const ring = document.querySelector('.ring');
let locked = null;
let sunk = 0, lifted = 0;

// The ring and the top marks ride down with the sun while the bottom marks rise
// to the waterline, so the frame closes around whatever is left of the sun.
function follow(distance) {
  sunk = distance;
  lifted = Math.min(distance, sun.top + sun.height - sun.horizon);
  // The scope's lower edge cuts the ring off. It slides up as the ring slides
  // down, so the browser only moves layers and repaints nothing.
  const rise = lifted * 1.5;
  scope.style.overflow = scrollY > 8 ? 'hidden' : '';
  scope.style.translate = `0 ${-rise}px`;
  ring.style.translate = `0 ${sunk + rise}px`;
  if (locked === 'sun') corners.forEach((corner, i) => { corner.style.translate = `0 ${shift('sun', i)}px`; });
}
// How far a mark sits from its resting place: top pair down, bottom pair up.
const shift = (target, i) => (target !== 'sun' ? 0 : i < 2 ? sunk : -lifted);
const sunIsUp = () => scrollY < heroArea.offsetHeight * 0.5;

function lock(target, moved = false) {
  if (target === locked && !moved) return;
  const previous = locked;
  locked = target;
  ring.style.opacity = target === 'sun' ? 1 : 0;
  corners.forEach(corner => { corner.style.opacity = target ? 1 : 0; });
  if (!target) return;
  corners.forEach((corner, i) => {
    const from = shift(previous, i), to = shift(target, i);
    corner.style.translate = `0 ${to}px`;
    if (from !== to && !still.matches) corner.animate({ translate: [`0 ${from}px`, `0 ${to}px`] }, { duration: 600, easing: EASE });
  });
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
  if (target === 'sun') {
    const size = box.width * 1.1;
    ring.style.width = ring.style.height = `${size}px`;
    ring.style.left = `${box.left + (box.width - size) / 2}px`;
    ring.style.top = `${box.top + (box.height - size) / 2}px`;
    scope.style.height = `${box.top + (box.height + size) / 2}px`;
  }
  if (still.matches || moved) return;

  // Confirm the lock: the marks blink and the ring turns into place.
  corners.forEach(corner => corner.animate({ opacity: [1, 0.1, 1, 0.1, 1] }, { duration: 420, delay: 380 }));
  if (target === 'sun') ring.animate({ transform: ['rotate(-120deg) scale(1.25)', 'none'] }, { duration: 1400, easing: EASE });
}

if (hasMouse) {
  document.querySelectorAll('.photo, .entries article, .impact-grid article')
    .forEach(entry => entry.addEventListener('pointerenter', () => lock(entry)));
}
addEventListener('scroll', () => {
  if (!opened || hunting) return;
  const atTop = scrollY < innerHeight * 0.15;
  if (locked !== 'sun' && (atTop || (!locked && sunIsUp()))) lock('sun');
  else if (locked === 'sun' && !sunIsUp()) lock(null);
}, { passive: true });
addEventListener('resize', () => lock(locked, true));

// The crosshair follows the mouse across the hero.
const heroArea = document.querySelector('.hero');
const crossX = document.querySelector('.cross-x'), crossY = document.querySelector('.cross-y');
let hunting = false;

function aim(x, y, strength) {
  crossX.style.transform = `translateY(${y}px)`;
  crossY.style.transform = `translateX(${x}px)`;
  crossX.style.opacity = crossY.style.opacity = strength;
}
heroArea.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || still.matches || hunting || !opened) return;
  const box = heroArea.getBoundingClientRect();
  aim(event.clientX - box.left, event.clientY - box.top, 0.4);
});
heroArea.addEventListener('pointerleave', () => { crossX.style.opacity = crossY.style.opacity = 0; });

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

/* Opening: on a black screen a crosshair hunts for the sun as it rises and the
   name is declassified, then the corner marks and ring lock on. */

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
  decode(splitLetters(intro.querySelector('h1')), 2200, true);
  appear(header, 500);
  appear(document.querySelector('.sunrise'), 200);
  intro.querySelectorAll('p, .button').forEach((element, i) => appear(element, 1300 + i * 120, 'translateY(14px)'));

  if (!atTop) return;
  corners.forEach((corner, i) => {
    const x = i === 0 || i === 3 ? 24 : innerWidth - 38;
    const y = i < 2 ? 24 : innerHeight - 110;
    corner.style.transform = `translate(${x}px, ${y}px)`;
  });
  hunt();
}

// Sweep past the sun, correct, and settle on its center.
async function hunt() {
  hunting = true;
  const { offsetWidth: width, offsetHeight: height } = heroArea;
  const x = sun.left + sun.width / 2, y = sun.top + sun.height / 2;
  const timing = { duration: 1300, easing: 'linear', fill: 'both' };
  const ease = 'cubic-bezier(0.65, 0, 0.35, 1)';
  const path = (axis, stops) => ({
    transform: stops.map(stop => `translate${axis}(${stop}px)`),
    offset: [0, 0.45, 0.6, 0.85, 1],
    opacity: [0, 0.8, 0.8, 0.8, 0.8],
    easing: ease,
  });
  const over = Math.min(x + width * 0.1, width - 8);
  const moves = [
    crossX.animate(path('Y', [height, y * 0.55, y * 0.55, y, y]), timing),
    crossY.animate(path('X', [0, over, over, x, x]), timing),
  ];
  await Promise.all(moves.map(move => move.finished));
  if (sunIsUp()) lock('sun');
  aim(x, y, 0.8);
  moves.forEach(move => move.cancel());
  requestAnimationFrame(() => aim(x, y, 0));
  hunting = false;
}

// Wait for the title font, but never for long.
Promise.race([
  document.fonts.load(`100px ${SERIF}`),
  new Promise(resolve => setTimeout(resolve, 1200)),
]).then(open, open);
