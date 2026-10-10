export function css(...styleObjs: Record<string, Record<string, string>>[]): string {
  const merged = Object.assign({}, ...styleObjs);
  return JSON.stringify(merged);
}
