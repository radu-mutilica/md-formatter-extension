# Bundled fonts

All fonts are SIL OFL 1.1 (see `licenses/`). Latin subset, woff2, variable `wght` axis (Inter and Literata `opsz` axis not included). Total: 310.9 KB.

| file | family | upstream | package | wght range | unicode range | KB | sha256 |
|---|---|---|---|---|---|---|---|
| inter-normal.woff2 | Inter normal | https://github.com/rsms/inter | @fontsource-variable/inter@5.3.1 | 100-900 | `U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD` | 47.1 | `3100e775e8616cd2611beecfa23a4263d7037586789b43f035236a2e6fbd4c62` |
| inter-italic.woff2 | Inter italic | https://github.com/rsms/inter | @fontsource-variable/inter@5.3.1 | 100-900 | `U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD` | 50.6 | `7291b5970da2237441273c03b424a504b70b18f09791473fab99687dcc314720` |
| literata-normal.woff2 | Literata normal | https://github.com/googlefonts/literata | @fontsource-variable/literata@5.3.1 | 200-900 | `U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD` | 51.3 | `9adbeac5b167fe5ad6c49d9e29aa0c76e2f1bb3b46bf4ebf12a9eca7d3525384` |
| literata-italic.woff2 | Literata italic | https://github.com/googlefonts/literata | @fontsource-variable/literata@5.3.1 | 200-900 | `U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD` | 52.5 | `ab198d6616c7cc966f26a4a5b28a3977dc47439640f09d9b3361226bd465c404` |
| atkinson-hyperlegible-next-normal.woff2 | Atkinson Hyperlegible Next normal | https://github.com/googlefonts/atkinson-hyperlegible-next | @fontsource-variable/atkinson-hyperlegible-next@5.3.1 | 200-800 | `U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD` | 33.2 | `18b2a1a39a2fa298b0ba5390aca68462669826c90925656f1c1f6796e0e1bbaf` |
| atkinson-hyperlegible-next-italic.woff2 | Atkinson Hyperlegible Next italic | https://github.com/googlefonts/atkinson-hyperlegible-next | @fontsource-variable/atkinson-hyperlegible-next@5.3.1 | 200-800 | `U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD` | 36.8 | `4a5037bfaf6680f40147407407ec09fa42925774bde809a579283d27f9f08106` |
| jetbrains-mono-normal.woff2 | JetBrains Mono normal | https://github.com/JetBrains/JetBrainsMono | @fontsource-variable/jetbrains-mono@5.3.1 | 100-800 | `U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD` | 39.5 | `18be452724bfdc236c074ca94a249a7f41a86752c7d04ab258ce9ed5651f6a7e` |

Licenses: the OFL texts are the npm packages' LICENSE files.

## Reserved Font Names

The subsets above are Modified Versions under the OFL, and OFL section 3 forbids
a Modified Version from using a Reserved Font Name. So every bundled family must
declare none. Checked on 2026-12-09 against both the npm package LICENSE and the
upstream repository's licence file (`OFL.txt`, Inter `LICENSE.txt`): the
copyright line of Inter, Literata, Atkinson Hyperlegible Next and JetBrains Mono
names no Reserved Font Name. Re-check this when adding or updating a font.

Rejected for this reason: Source Serif 4 (RFN "Source"), Lora (RFN "Lora") and
Merriweather (RFN "Merriweather").

## How to refresh

```sh
mkdir tmp && cd tmp
for p in inter@<ver> literata@<ver> atkinson-hyperlegible-next@<ver> jetbrains-mono@<ver>; do
  n=${p%@*}; mkdir $n; (cd $n && npm pack --ignore-scripts @fontsource-variable/$p && tar xzf *.tgz)
  cp $n/package/files/$n-latin-wght-normal.woff2 ../fonts/$n-normal.woff2
  cp $n/package/files/$n-latin-wght-italic.woff2 ../fonts/$n-italic.woff2   # not for jetbrains-mono
  cp $n/package/LICENSE ../fonts/licenses/$n-OFL.txt
done
cd ../fonts && sha256sum *.woff2 > SHA256SUMS
uvx --from 'fonttools[woff]' python -c "from fontTools.ttLib import TTFont;import sys;[print(f,[(a.axisTag,a.minValue,a.maxValue) for a in TTFont(f)['fvar'].axes]) for f in sys.argv[1:]]" *.woff2
```
