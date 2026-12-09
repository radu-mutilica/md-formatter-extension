// Replaces the browser's plain-text view with the rendered document. The
// original <pre> stays in the page, hidden, so nothing of the source is lost.

/**
 * @param {Document} document
 * @param {DocumentFragment} fragment
 * @returns {HTMLElement} the element holding the rendered document
 */
export function mount(document, fragment) {
  const pre = document.body.firstElementChild;
  pre.hidden = true;

  const main = document.createElement('main');
  main.className = 'mdf-doc';
  main.append(fragment);
  document.body.append(main);

  // The page URL may carry secrets (presigned S3 links): never send it on.
  const referrer = document.createElement('meta');
  referrer.name = 'referrer';
  referrer.content = 'no-referrer';
  document.head.append(referrer);

  const heading = main.querySelector('h1');
  if (heading?.textContent) document.title = heading.textContent;

  document.documentElement.setAttribute('data-mdf', '');
  return main;
}
