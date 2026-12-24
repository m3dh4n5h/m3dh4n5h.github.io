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
