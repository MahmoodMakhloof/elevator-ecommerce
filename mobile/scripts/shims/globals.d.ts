/** typecheck-lite only: globals that react-native / expo types provide in a real install. */
declare var process: { env: Record<string, string | undefined> };
declare const __DEV__: boolean;
/** Metro asset require (fonts, images): react-native/types/modules/globals.d.ts declares it. */
declare function require(id: string): any;
