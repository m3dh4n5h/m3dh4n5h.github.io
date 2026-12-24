// Marks the nav link for the section currently in the middle of the screen.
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

// Water lines under the intro. They flow as the page scrolls and part around
// the cursor, and stay still otherwise or when reduced motion is on.
const water = document.querySelector('.water');
const ctx = water.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const LINES = 18;
const pointer = { x: 0, y: 0, pull: 0, target: 0 };
let width = 0, height = 0, flow = 0, frame = 0;

function draw() {
  ctx.clearRect(0, 0, width, height);
  ctx.beginPath();
  for (let i = 0; i < LINES; i++) {
    const base = height * (0.2 + 0.6 * i / (LINES - 1));
    for (let x = 0; x <= width + 6; x += 6) {
      let y = base
        + Math.sin(x * 0.0055 + i * 0.16 + flow) * height * 0.07
        + Math.sin(x * 0.0021 - i * 0.24 + flow * 0.6) * height * 0.09;
      const dx = (x - pointer.x) / 110;
      const dy = y - pointer.y;
      y += dy * 1.1 * pointer.pull * Math.exp(-dx * dx - (dy / 55) ** 2);
      if (x) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
  }
  ctx.stroke();
}

function step() {
  const flowGap = scrollY * 0.004 - flow;
  const pullGap = pointer.target - pointer.pull;
  flow += flowGap * 0.12;
  pointer.pull += pullGap * 0.12;
  draw();
  const moving = Math.abs(flowGap) > 0.002 || Math.abs(pullGap) > 0.002;
  frame = moving ? requestAnimationFrame(step) : 0;
}

function wake() {
  if (still.matches || frame || water.getBoundingClientRect().bottom < 0) return;
  frame = requestAnimationFrame(step);
}

new ResizeObserver(() => {
  const scale = Math.min(devicePixelRatio, 2);
  width = water.clientWidth;
  height = water.clientHeight;
  water.width = width * scale;
  water.height = height * scale;
  ctx.scale(scale, scale);
  ctx.strokeStyle = getComputedStyle(water).color;
  draw();
}).observe(water);

addEventListener('scroll', wake, { passive: true });
water.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return;
  pointer.x = event.offsetX;
  pointer.y = event.offsetY;
  pointer.target = 1;
  wake();
});
water.addEventListener('pointerleave', () => { pointer.target = 0; wake(); });
