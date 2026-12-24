/** A stable hue for a name, so a category or a person keeps its colour everywhere. */
export const hue_of = (text: string): number => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7)
