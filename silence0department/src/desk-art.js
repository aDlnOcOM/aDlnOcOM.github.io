const paths = {
  bureau: '<path d="M2 10 12 4l10 6M4 11h16M5 19h14M3 21h18M7 12v5m5-5v5m5-5v5"/><circle cx="12" cy="8" r=".7"/>',
  desk: '<path d="M3 8h18v11H3zM7 8V5h10v3M3 12h18m-11-1v3h4v-3"/>',
  archive: '<path d="M3 5h18v4H3zM5 9v11h14V9m-9 4h4"/>',
  notes: '<path d="M7 3h13v18H7zM4 5h4m-4 4h4m-4 4h4m-4 4h4M11 7h5m-5 4h4"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 6 6M7 10a3 3 0 0 1 3-3"/>',
  talk: '<path d="M3 4h15v10H9l-4 3v-3H3zM10 17h6l4 3v-4h1V8M6.5 8.5h8"/>',
  files: '<path d="M2.5 7h7l2-3h9v15h-18zM3 10h18M6 14h8"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6v6l4 2"/>',
  board: '<rect x="3" y="4" width="6" height="6" rx=".5"/><rect x="15" y="14" width="6" height="6" rx=".5"/><path d="M9 7h6a3 3 0 0 1 3 3v4M6 10v6h5"/>',
  pen: '<path d="m4 20 4.5-1 12-12-3.5-3.5-12 12zM14.5 6.5l3.5 3.5M4 20h8"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="1.4"/><path d="M3 10h18M7 3v5m10-5v5"/>',
  person: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c0-4.4 3.3-7 7.5-7s7.5 2.6 7.5 7"/>',
  paper: '<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>', back: '<path d="m15 5-7 7 7 7"/>',
  plus: '<path d="M12 4v16m-8-8h16"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>', scale: '<path d="M12 3v17m-5 1h10M3 7l9-2 9 2M6 7l-3 7h6L6 7Zm12 0-3 7h6z"/>',
};
export const icon = (name, size = 20) => `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths[name] || ''}</svg>`;

// Measured drawing of the four playable rooms. Door gaps all open on the common hall.
export function floorPlan(data) {
  const positions = [[35, 24, 134, 65], [169, 24, 95, 65], [35, 108, 93, 62], [128, 108, 136, 62]];
  const ids = [['scene', 'office', 'west', 'east'], ['west', 'scene', 'east', 'office'],
    ['office', 'east', 'scene', 'west'], ['east', 'west', 'office', 'scene']][data.layout];
  const furn = [
    '<path d="M7 6h36v12H7zM13 9v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6"/>',
    '<path d="M6 8h15v25H6zM10 12h7v6h-7zM9 29h9M25 7h14v11H25z"/>',
    '<path d="M7 8h37v9H7zM11 9v7m6-7v7m6-7v7m6-7v7m6-7v7"/>',
    '<path d="M8 8h26v12H8zM12 5v3m8-3v3m8-3v3M12 20v4m8-4v4m8-4v4"/>',
  ];
  const rooms = positions.map(([x,y,w,h], i) => {
    const id = ids[i], number = data.locations.findIndex(l => l.id === id) + 1;
    const side = i < 2 ? y+h : y;
    const direction = i < 2 ? -1 : 1;
    const d = x + w - 34;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${id === 'scene' ? '#e8c9a7' : 'url(#squares)'}" stroke="#655d49" stroke-width="3.5"/>
      <g transform="translate(${x+3},${y+4})" fill="none" stroke="#817963" stroke-width=".9">${furn[i]}</g>
      <path d="M${d},${side}h17" stroke="#e8debf" stroke-width="5"/>
      <path d="M${d},${side}v${17*direction}a17 17 0 0 ${direction===1?0:1} 17 ${-17*direction}" fill="none" stroke="#8b8067" stroke-width=".9"/>
      <circle cx="${x+w*.55}" cy="${y+h*.53}" r="${number===1?11:8}" fill="${number===1?'#914c35':'#e9e0c8'}" stroke="${number===1?'#914c35':'#8a7b60'}"/>
      <text x="${x+w*.55}" y="${y+h*.53+3.3}" text-anchor="middle" fill="${number===1?'#fff9e6':'#594d37'}" font-size="10">${number}</text>`;
  }).join('');
  return `<svg class="floor-plan" viewBox="0 0 300 195" aria-hidden="true" focusable="false">
    <defs><pattern id="squares" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6V0h6" stroke="#a99a76" stroke-width=".45" fill="none"/></pattern></defs>
    <g stroke="#988c72" stroke-width=".7" fill="none"><path d="M35 9h229M35 4v12M169 5v11m95-12v12M19 24v146m-5-146h12m-12 65h12m-12 81h12M35 183h229m-229-5v10m93-10v10m136-10v10"/>
    <path d="m32 12 6-6m128 6 6-6m89 6 6-6M16 27l6-6m-6 71 6-6m-6 87 6-6"/></g>
    <g font-family="monospace">${rooms}<path d="M35 89v19m229-19v19" stroke="#655d49" stroke-width="3"/>
    <text x="151" y="101" text-anchor="middle" fill="#766b55" font-size="7.5" letter-spacing="2">КОРИДОР</text></g>
    <g fill="none" stroke="#766a52"><path d="m280 45 4-14 4 14-4-4zM284 30v23"/><path d="M36 25h31m15 0h21m84 0h34M35 169h27m93 0h31m25 0h30" stroke="#f6ecd4" stroke-width="1.5"/></g></svg>`;
}
