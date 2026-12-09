// Bundled OFL fonts (assets/fonts). They are registered with FontFace only
// when the reader picks one, so the default system font never causes a font
// request, and nothing is added to pages that are not rendered.
// This list is also what the build copies and check-fonts verifies; each family
// ships with its OFL text.

export const BUNDLED_FONTS = {
  inter: {
    family: 'Inter',
    weight: '100 900',
    faces: { normal: 'fonts/inter-normal.woff2', italic: 'fonts/inter-italic.woff2' },
    license: 'fonts/licenses/inter-OFL.txt',
  },
  literata: {
    family: 'Literata',
    weight: '200 900',
    faces: { normal: 'fonts/literata-normal.woff2', italic: 'fonts/literata-italic.woff2' },
    license: 'fonts/licenses/literata-OFL.txt',
  },
  atkinson: {
    family: 'Atkinson Hyperlegible Next',
    weight: '200 800',
    faces: {
      normal: 'fonts/atkinson-hyperlegible-next-normal.woff2',
      italic: 'fonts/atkinson-hyperlegible-next-italic.woff2',
    },
    license: 'fonts/licenses/atkinson-hyperlegible-next-OFL.txt',
  },
  // Code font, loaded together with any bundled body font.
  mono: {
    family: 'JetBrains Mono',
    weight: '100 800',
    faces: { normal: 'fonts/jetbrains-mono-normal.woff2' },
    license: 'fonts/licenses/jetbrains-mono-OFL.txt',
  },
};

const added = new WeakMap();

/**
 * Registers the faces for a font id (plus the code font) once per document.
 * Faces load lazily, when text first uses them. 'system' registers nothing.
 * @param {Document} document
 * @param {string} fontId
 * @param {(path: string) => string} getUrl resolves a packaged file, e.g. chrome.runtime.getURL
 *   (with use_dynamic_url this returns a per-session URL)
 */
export function ensureFonts(document, fontId, getUrl) {
  if (!Object.hasOwn(BUNDLED_FONTS, fontId)) return;
  const done = added.get(document) ?? new Set();
  added.set(document, done);
  for (const id of [fontId, 'mono']) {
    if (done.has(id)) continue;
    done.add(id);
    const { family, weight, faces } = BUNDLED_FONTS[id];
    for (const [style, path] of Object.entries(faces)) {
      const face = new FontFace(family, `url("${getUrl(path)}") format("woff2")`, {
        style,
        weight,
        display: 'swap',
      });
      document.fonts.add(face);
    }
  }
}
