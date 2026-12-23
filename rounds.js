export const phases = [
  { id: 'eastEarly', wind: 'east', hand: 1, name: '東一・東二', title: '春・花信', season:'spring', color: '#e9b2c6', note: '粉櫻、遠山與春日落花' },
  { id: 'eastLate', wind: 'east', hand: 3, name: '東三・東四', title: '夏・青嵐', season:'summer', color: '#78b9a5', note: '綠蔭、荷塘與白花' },
  { id: 'southEarly', wind: 'south', hand: 1, name: '南一・南二', title: '秋・楓染', season:'autumn', color: '#dda36d', note: '暖陽、紅楓與金橘落花' },
  { id: 'southLate', wind: 'south', hand: 3, name: '南三・南四', title: '冬・雪晴', season:'winter', color: '#92b3d0', note: '雪松、霧藍與冰白花瓣' },
];
export const defaultColors = Object.fromEntries(phases.map(p => [p.id, p.color]));
export const defaultState = () => ({ wind: 'east', hand: 1, colors: { ...defaultColors }, revision: 0 });
export function phaseId(state) { return `${state.wind}${state.hand <= 2 ? 'Early' : 'Late'}`; }
export function roundLabel(state) { return `${state.wind === 'east' ? '東' : '南'}${['', '一', '二', '三', '四'][state.hand]}局`; }
export function phase(state) { return phases.find(p => p.id === phaseId(state)); }
export function validateState(value) {
  if (!value || !['east', 'south'].includes(value.wind) || !Number.isInteger(value.hand) || value.hand < 1 || value.hand > 4) throw new Error('局數必須為東一至南四');
  if (!value.colors || phases.some(p => !/^#[0-9a-f]{6}$/i.test(value.colors[p.id]))) throw new Error('配色必須為六位十六進位色碼');
  return { wind: value.wind, hand: value.hand, colors: Object.fromEntries(phases.map(p => [p.id, value.colors[p.id]])), revision: Number.isSafeInteger(value.revision) ? value.revision : 0 };
}
