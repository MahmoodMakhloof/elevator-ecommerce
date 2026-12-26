/**
 * Where the guide's links go. Both apps show the same screens (GuidesHub, GuideArticle); the customer app also
 * asks for a part or a technician from them, and a trader's app, which has neither, leaves those out.
 */
import { createContext, useContext, type ComponentType, type Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { FaultRef } from '../faults/FaultLibrary';

/** What the 3D stage uses of react-native-webview. The app hands it in, so this package does not depend on it. */
export interface GuideWebProps {
  ref?: Ref<GuideWebHandle>;
  source: { uri: string };
  style?: StyleProp<ViewStyle>;
  onMessage?: (e: { nativeEvent: { data: string } }) => void;
  onError?: () => void;
  onHttpError?: (e: { nativeEvent: { statusCode: number } }) => void;
  onRenderProcessGone?: () => void;
  onContentProcessDidTerminate?: () => void;
  onShouldStartLoadWithRequest?: (e: { url: string }) => boolean;
  originWhitelist?: string[];
  scrollEnabled?: boolean;
  bounces?: boolean;
  overScrollMode?: 'never';
  setSupportMultipleWindows?: boolean;
  textInteractionEnabled?: boolean;
  androidLayerType?: 'hardware';
  accessibilityLabel?: string;
}
export interface GuideWebHandle {
  injectJavaScript: (script: string) => void;
}

export interface GuideNav {
  /** Shows the live 3D models. Null in an install from before the WebView was built in: the guide keeps to its pictures. */
  webView: ComponentType<GuideWebProps> | null;
  /** `tab`: where to start in it (LessonTab), e.g. on the faults for someone who has one. */
  openGuide: (slug: string, tab?: string) => void;
  /** «السابق» and «التالي»: the next guide in place of this one, so «back» still leaves the reading. */
  swapGuide?: (slug: string) => void;
  openHub: () => void;
  /** With what was typed in the guide's search, when it reads like a code. */
  openFaults: (code?: string) => void;
  openCode: (ref: FaultRef) => void;
  /** A quote request for a part named in a guide. */
  requestPart?: (term: string, guide: string) => void;
  /** A product, and a shelf (by id or slug), in an app that has the store. */
  openItem?: (id: string) => void;
  openShelf?: (idOrSlug: string) => void;
  hireTechnician?: (title?: string) => void;
}

const none = () => undefined;
export const GuideNavContext = createContext<GuideNav>({ webView: null, openGuide: none, openHub: none, openFaults: none, openCode: none });
export const useGuideNav = (): GuideNav => useContext(GuideNavContext);
