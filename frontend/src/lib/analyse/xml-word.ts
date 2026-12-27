/** Lecture des fichiers XML d'un .docx (WordprocessingML). */

export const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

export function parser(xml: string): Document {
  return new DOMParser().parseFromString(xml, "application/xml");
}

export function enfants(el: Element | null | undefined, nom: string): Element[] {
  return Array.from(el?.children ?? []).filter((c) => c.localName === nom && c.namespaceURI === W);
}

export function enfant(el: Element | null | undefined, nom: string): Element | null {
  return enfants(el, nom)[0] ?? null;
}

export function attr(el: Element | null | undefined, nom: string): string | null {
  return el?.getAttributeNS(W, nom) ?? el?.getAttribute(`w:${nom}`) ?? null;
}

export function nombre(valeur: string | null): number | undefined {
  if (valeur === null) return undefined;
  const n = Number(valeur);
  return Number.isFinite(n) ? n : undefined;
}
