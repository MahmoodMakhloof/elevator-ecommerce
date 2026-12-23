/**
 * typecheck-lite only: the slice of React's API our code uses, typed enough
 * to catch wrong hook usage and wrong props on our own components. Never
 * shipped; the real @types/react replaces it after `npm install`.
 */
declare module 'react' {
  export type Key = string | number | bigint;
  export interface ReactElement<P = any> {
    type: any;
    props: P;
    key: string | null;
  }
  export type ReactNode = ReactElement | string | number | bigint | boolean | null | undefined | Iterable<ReactNode>;
  export type PropsWithChildren<P = unknown> = P & { children?: ReactNode };
  export type FC<P = {}> = (props: P) => ReactNode;
  export type ComponentType<P = {}> = (props: P) => ReactNode;
  export type DependencyList = readonly unknown[];
  export type EffectCallback = () => void | (() => void);
  export type Dispatch<A> = (value: A) => void;
  export type SetStateAction<S> = S | ((prev: S) => S);
  export interface MutableRefObject<T> {
    current: T;
  }
  export interface RefObject<T> {
    current: T | null;
  }
  export type Ref<T> = ((instance: T | null) => void) | RefObject<T> | null;
  export interface Context<T> {
    Provider: (props: { value: T; children?: ReactNode }) => ReactElement;
    Consumer: any;
  }

  export function useState<S>(initial: S | (() => S)): [S, Dispatch<SetStateAction<S>>];
  export function useState<S = undefined>(): [S | undefined, Dispatch<SetStateAction<S | undefined>>];
  export function useEffect(effect: EffectCallback, deps?: DependencyList): void;
  export function useLayoutEffect(effect: EffectCallback, deps?: DependencyList): void;
  export function useMemo<T>(factory: () => T, deps: DependencyList): T;
  export function useCallback<T extends (...args: any[]) => any>(callback: T, deps: DependencyList): T;
  export function useRef<T>(initial: T): MutableRefObject<T>;
  export function useRef<T>(initial: T | null): RefObject<T>;
  export function useRef<T = undefined>(): MutableRefObject<T | undefined>;
  export function useContext<T>(context: Context<T>): T;
  export function createContext<T>(defaultValue: T): Context<T>;
  export function useId(): string;
  export function useReducer<S, A>(reducer: (s: S, a: A) => S, initial: S): [S, Dispatch<A>];
  export function isValidElement(value: unknown): value is ReactElement;
  export function createElement(type: any, props?: any, ...children: ReactNode[]): ReactElement;
  export function forwardRef<T, P = {}>(render: (props: P, ref: Ref<T>) => ReactNode): (props: P & { ref?: Ref<T> }) => ReactNode;
  export function memo<P>(component: (props: P) => ReactNode): (props: P) => ReactNode;
  export const Fragment: any;
  const React: any;
  export default React;
}
