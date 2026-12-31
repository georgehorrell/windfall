/* The time of year: ?season=summer in the address, else the menu's setting, else autumn. Trees, fallen leaves and grass read it once at the start; only that season's files are loaded */
let s = null; try { s = new URLSearchParams(location.search).get('season') || (JSON.parse(localStorage.getItem('riverside-bus:settings')) || {}).season; } catch { /* no storage: autumn */ }
export const SEASON = s === 'summer' ? 'summer' : 'autumn', SUMMER = SEASON === 'summer';
