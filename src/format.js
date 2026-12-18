// Splits an age into the figure and its unit, so the figure can be set large.
export const describeAge = (age, t, lang, now = new Date().getFullYear()) => {
  const number = (value, digits) => value.toLocaleString(lang, { maximumFractionDigits: digits });
  if (age <= 0.00001) return { figure: String(now), unit: t.today };
  if (age >= 1000) return { figure: number(age / 1000, 2), unit: t.billion };
  if (age >= 10) return { figure: number(age, 0), unit: t.million };
  if (age >= 1) {
    const figure = number(age, 1);
    return { figure, unit: figure === '1' ? t.millionOne : t.million };
  }
  const years = age * 1e6;
  const rounded = years >= 10000 ? Math.round(years / 1000) * 1000 : Math.round(years / 10) * 10;
  return { figure: number(rounded, 0), unit: t.years };
};

export const describeSpeed = (maPerSecond, t, lang) => {
  const years = maPerSecond * 1e6;
  const pick = [[1e9, t.billionShort], [1e6, t.millionShort], [1e3, t.thousandShort], [1, '']];
  const [unit, name] = pick.find(([size]) => years >= size) ?? [1, ''];
  const value = (years / unit).toLocaleString(lang, { maximumSignificantDigits: 2 });
  return t.speed.replace('{n}', `${value}${name ? ` ${name}` : ''}`);
};

export const describePosition = ({ lon, lat }) =>
  `${Math.abs(lat).toFixed(0)}°${lat < 0 ? 'S' : 'N'} ${Math.abs(lon).toFixed(0)}°${lon < 0 ? 'W' : 'E'}`;
