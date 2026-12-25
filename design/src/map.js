renderVals() {
  const p = this.props, big = p.big ? 1.7 : 1;
  const names = CC.streetNames.map((n) => ({ ...n }));
  return {
    names, size: 14 * big, houses: p.houses || CC.vals(this).map.houses, me: p.me || [], areas: p.areas || [],
    pins: (p.pins || []).map((x) => ({ line: '#ffffff', ...x, t: `translate(${x.x} ${x.y}) scale(${big})` })),
    path: p.path || 'M0 0', view: p.view || '0 0 1000 780', width: p.width || '100%', height: p.height || '100%', align: p.align || 'xMidYMid meet', label: p.label || 'Neighborhood map',
  };
}