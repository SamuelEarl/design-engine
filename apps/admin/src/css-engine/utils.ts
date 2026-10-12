type ShadowLayer = { hOffset: number; vOffset: number; blur: number; spread: number; color: string };

export function serializeBoxShadow(layers: ShadowLayer[]): string {
  return layers.map(l => `${l.hOffset}px ${l.vOffset}px ${l.blur}px ${l.spread}px ${l.color}`).join(", ");
}
