/** Company accounts arrive as "4870_Name"; show the name, not the staff number. */
export const spoken_name = (name: string): string => name.replace(/^\d+[_\s-]+/, '') || name
