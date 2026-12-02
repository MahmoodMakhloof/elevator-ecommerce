/** typecheck-lite only: globals that react-native / expo types provide in a real install. */
declare var process: { env: Record<string, string | undefined> };
declare const __DEV__: boolean;
