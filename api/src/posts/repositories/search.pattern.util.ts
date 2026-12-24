/** Letters a reader may type without accents, with the accented forms they should also find. */
const FOLDS: Readonly<Record<string, string>> = {
  a: 'aàáảãạăằắẳẵặâầấẩẫậ', d: 'dđ', e: 'eèéẻẽẹêềếểễệ', i: 'iìíỉĩị',
  o: 'oòóỏõọôồốổỗộơờớởỡợ', u: 'uùúủũụưừứửữự', y: 'yỳýỷỹỵ',
};
const MAX_WORDS = 8;

/**
 * One pattern per typed word, matching any part of a word. Special characters are escaped, so what the
 * reader types is never run as an expression of their own.
 */
export function search_patterns(query: string): RegExp[] {
  return query.normalize('NFC').split(/\s+/).filter(Boolean).slice(0, MAX_WORDS).map((word) => {
    const source = [...word].map((char) => {
      const folded = FOLDS[char.toLowerCase()];
      return folded ? `[${folded}]` : char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return new RegExp(source, 'iu');
  });
}
