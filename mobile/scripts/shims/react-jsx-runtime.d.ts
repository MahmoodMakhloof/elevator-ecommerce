/** typecheck-lite only: JSX namespace so our own components' props are checked. */
declare module 'react/jsx-runtime' {
  import type { Key, ReactElement, ReactNode } from 'react';
  export namespace JSX {
    type ElementType = any;
    interface Element extends ReactElement {}
    interface ElementAttributesProperty {
      props: {};
    }
    interface ElementChildrenAttribute {
      children: {};
    }
    interface IntrinsicAttributes {
      key?: Key | null;
    }
    interface IntrinsicElements {
      [name: string]: any;
    }
  }
  export const jsx: any;
  export const jsxs: any;
  export const Fragment: any;
  export type { ReactNode };
}
