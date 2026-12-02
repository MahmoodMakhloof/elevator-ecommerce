/** typecheck-lite only: zustand v5 `create<T>()(initializer)` as used in core. */
declare module 'zustand' {
  type SetState<T> = (partial: Partial<T> | ((state: T) => Partial<T>), replace?: false) => void;
  export interface UseBoundStore<T> {
    (): T;
    <U>(selector: (state: T) => U): U;
    getState: () => T;
    setState: SetState<T>;
    subscribe: (listener: (state: T, prev: T) => void) => () => void;
  }
  export function create<T>(): (initializer: (set: SetState<T>, get: () => T) => T) => UseBoundStore<T>;
}
