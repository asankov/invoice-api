const ones = [
  '',
  'един',
  'два',
  'три',
  'четири',
  'пет',
  'шест',
  'седем',
  'осем',
  'девет',
  'десет',
  'единадесет',
  'дванадесет',
  'тринадесет',
  'четиринадесет',
  'петнадесет',
  'шестнадесет',
  'седемнадесет',
  'осемнадесет',
  'деветнадесет',
];
const tens = [
  '',
  '',
  'двадесет',
  'тридесет',
  'четиридесет',
  'петдесет',
  'шестдесет',
  'седемдесет',
  'осемдесет',
  'деветдесет',
];
const hundreds = [
  '',
  'сто',
  'двеста',
  'триста',
  'четиристотин',
  'петстотин',
  'шестстотин',
  'седемстотин',
  'осемстотин',
  'деветстотин',
];
function underThousand(value: number, feminine = false): string {
  const parts: string[] = [];
  if (value >= 100) {
    parts.push(hundreds[Math.floor(value / 100)]!);
  }
  const rest = value % 100;
  const unit = (n: number) =>
    feminine && n === 1 ? 'една' : feminine && n === 2 ? 'две' : ones[n]!;
  if (rest) {
    let tail =
      rest < 20
        ? unit(rest)
        : `${tens[Math.floor(rest / 10)]}${rest % 10 ? ` и ${unit(rest % 10)}` : ''}`;
    if (value >= 100 && (rest < 20 || rest % 10 === 0)) {
      tail = `и ${tail}`;
    }
    parts.push(tail);
  }
  return parts.join(' ');
}
function numberWords(value: number): string {
  if (!value) {
    return 'нула';
  }
  const parts: string[] = [];
  for (const [scale, singular, plural] of [
    [1_000_000_000, 'милиард', 'милиарда'],
    [1_000_000, 'милион', 'милиона'],
    [1000, 'хиляда', 'хиляди'],
  ] as const) {
    const group = Math.floor(value / scale);
    if (!group) {
      continue;
    }
    if (scale === 1000 && group === 1) {
      parts.push('хиляда');
    } else {
      parts.push(`${underThousand(group, scale === 1000)} ${group === 1 ? singular : plural}`);
    }
    value %= scale;
  }
  if (value) {
    parts.push(
      `${parts.length && (value < 100 || value % 100 === 0) ? 'и ' : ''}${underThousand(value)}`,
    );
  }
  return parts.join(' ');
}
export function bulgarianAmountWords(value: number, currency: string): string {
  const minor = Math.round(value * 100);
  const whole = Math.floor(minor / 100);
  const fraction = minor % 100;
  const currencyWord =
    currency === 'USD'
      ? whole === 1
        ? 'долар'
        : 'долара'
      : currency === 'EUR'
        ? 'евро'
        : currency;
  const result = `${numberWords(whole)} ${currencyWord}${fraction ? ` и ${numberWords(fraction)} ${fraction === 1 ? 'цент' : 'цента'}` : ''}`;
  return result.charAt(0).toUpperCase() + result.slice(1);
}
