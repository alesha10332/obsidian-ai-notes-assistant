declare module 'snowball-stemmers' {
	export interface Stemmer {
		stem(word: string): string;
	}
	export function newStemmer(language: string): Stemmer;
	export const algorithms: Record<string, unknown>;
}
