const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
const INK = '#0b2430', SEA = '#0f4254', SHALLOWS = '#1f7f8f', FOAM = '#bfeaea'
/** The delivery boat seen from the side, about 256 × 190, with its keel on y = 176. It floats with the water at about y = 150. */
const BOAT = `
  <g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
    <g transform="translate(6 -6) rotate(-5 80 100)">
      <path fill="#c4915a" d="M18 72h62v48H18z"/><path fill="#b27f4b" d="M82 72h62v48H82z"/><path fill="#c4915a" d="M30 28h52v44H30z"/><path fill="#b27f4b" d="M84 32h46v40H84z"/><path fill="#d09c63" d="M56-8h42v36H56z"/>
      <path stroke="none" fill="#ffbe3d" d="M44 75h11v42H44zM108 75h11v42h-11zM51 31h10v38H51zM102 35h9v34h-9zM73-5h9v30h-9z"/>
    </g>
    <path fill="none" d="M196 34V6"/><path fill="#ffbe3d" d="M196 4l26 9-26 9z"/>
    <path fill="#fff6e4" d="M158 112V50h48l14 62z"/><path fill="#df3b30" d="M150 34h58l6 18h-64z"/><path fill="#9fd0d8" d="M174 64h24l7 28h-31z"/>
    <path fill="#df3b30" d="M2 108h172l12-10h72q-8 48-42 78H28Q6 150 2 108z"/><path fill="none" stroke="#fff6e4" stroke-width="6" d="M20 124h150l12-10h48"/>
  </g>`
/** The buoy, leaning after something has gone past too close. It floats at y = 0. */
const BUOY = `
  <g transform="rotate(13)" stroke="${INK}" stroke-width="7" stroke-linejoin="round">
    <path fill="#ffbe3d" d="M-11-122h22v24h-22z"/><path fill="none" stroke-width="8" d="M-25-34-9-98H9l16 64"/><path fill="none" stroke-width="6" d="M-17-64h34"/>
    <path fill="#df3b30" d="M-40-36h80l-9 60h-62z"/><path fill="#fff6e4" d="M-37-16h74l-3 20h-68z"/>
  </g>`
const END = `<g transform="translate(836 202)">${BUOY}</g>`
const SWELL = 'q32-24 64 0t64 0 64 0 64 0 64 0 64 0 64 0'
const SLABS = `
    <path fill="${SEA}" d="M78 66h432l-22 176H52z"/>
    <path fill="${SEA}" d="M52 212h404${SWELL}l-36 286H18z"/>
    <path fill="${SHALLOWS}" d="M28 458q32-24 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0l12-6-6 46H18z"/>`
const BOATS = `<g transform="translate(520 40)">${BOAT}</g>${END}`
/** The app icon: square and full-bleed, because iOS and Android round the corners themselves. */
export const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <path fill="${SEA}" d="M0 0h512v512H0z"/>
  <g transform="translate(56 104) scale(1.56)">${BOAT}</g>
  <path fill="${SHALLOWS}" d="M-32 372q32-26 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0v160H-32z"/>
  <path fill="none" stroke="${FOAM}" stroke-width="10" stroke-linecap="round" d="M-32 372q32-26 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0"/>
</svg>`
export const TAGLINE = 'Mind the buoy.'
/** The title lockup: Tiny Tarmac's sign with the sea for a road. The slabs and TINY TIDE are the same on all three games. */
const lockup = (tagline: string) => `<svg class="logo-art" xmlns="http://www.w3.org/2000/svg" viewBox="-12 -28 960 640" role="img" aria-label="Tiny Tide">
  <style>.halo *{fill:#fff!important;stroke:#fff!important;stroke-width:44px!important;stroke-linejoin:round}</style>
  <g transform="rotate(-3 460 290)">
    <g class="halo">${SLABS}${BOATS}<path stroke-linecap="round" d="M527 88h1"/></g>
    ${BOATS}
    ${SLABS}
    <path fill="none" stroke="${FOAM}" stroke-width="8" stroke-linecap="round" d="M520 212q32 24 64 0t64 0 64 0 64 0 64 0 54 4"/>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="60" y="438" font-size="280" fill="#fff" textLength="800" lengthAdjust="spacingAndGlyphs">TIDE</text>
    </g>
    ${tagline}
  </g></svg>`
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
export const LOGO = lockup(outlined(`<text x="460" y="566" text-anchor="middle" ${FONT} font-size="45" fill="#fff" stroke="${INK}" stroke-width="14" stroke-linejoin="round" paint-order="stroke">${TAGLINE}</text>`))
/** Without its tagline, for games.trovster.com. */
export const LETTERING = lockup('')
