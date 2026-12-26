/**
 * typecheck-lite only: a deliberately loose react-native. Components are
 * `any`; prop/style interfaces are open records so `interface X extends
 * TextProps` keeps accepting every RN prop. The few imperative APIs our code
 * calls (I18nManager, Platform, StyleSheet, AppState…) are typed so misuse
 * shows up.
 */
declare module 'react-native' {
  type Open = { [key: string]: any };
  export type StyleProp<T> = T | Array<StyleProp<T>> | null | undefined | false | any;
  export interface ViewStyle extends Open {}
  export interface TextStyle extends Open {}
  export interface ImageStyle extends Open {}
  export interface ViewProps extends Open {}
  export interface TextProps extends Open {}
  export interface TextInputProps extends Open {}
  export interface PressableProps extends Open {}
  export interface ScrollViewProps extends Open {}
  export interface FlatListProps<T> extends Open {
    data?: ReadonlyArray<T> | null;
  }
  export interface ListRenderItemInfo<T> {
    item: T;
    index: number;
  }
  export type ColorSchemeName = 'light' | 'dark' | null | undefined;
  export type AppStateStatus = 'active' | 'background' | 'inactive' | 'unknown' | 'extension';

  export const View: any;
  export type View = any;
  export const Text: any;
  export type Text = any;
  export const TextInput: any;
  export type TextInput = any;
  export const ScrollView: any;
  export type ScrollView = any;
  export const FlatList: any;
  export type FlatList<T = any> = any;
  export const SectionList: any;
  export const Pressable: any;
  export const TouchableOpacity: any;
  export const Image: any;
  export const Modal: any;
  export const ActivityIndicator: any;
  export const RefreshControl: any;
  export const KeyboardAvoidingView: any;
  export const Switch: any;
  export const Animated: any;
  export const Easing: any;
  export const PanResponder: any;
  export const AccessibilityInfo: {
    isReduceMotionEnabled: () => Promise<boolean>;
    addEventListener: (type: 'reduceMotionChanged' | 'screenReaderChanged', listener: (enabled: boolean) => void) => { remove: () => void };
    announceForAccessibility: (message: string) => void;
  };
  export const Alert: { alert: (title: string, message?: string, buttons?: Array<Open>, options?: Open) => void };
  export const Linking: {
    openURL: (url: string) => Promise<void>;
    canOpenURL: (url: string) => Promise<boolean>;
    openSettings: () => Promise<void>;
  };
  export const Share: { share: (content: Open, options?: Open) => Promise<Open> };
  export const Keyboard: {
    dismiss: () => void;
    addListener: (
      type: 'keyboardWillShow' | 'keyboardDidShow' | 'keyboardWillHide' | 'keyboardDidHide',
      listener: (e: { endCoordinates: { height: number; screenY: number; screenX: number; width: number } }) => void,
    ) => { remove: () => void };
  };
  export interface LayoutChangeEvent {
    nativeEvent: { layout: { x: number; y: number; width: number; height: number } };
  }
  export const TurboModuleRegistry: { get: (name: string) => unknown };
  export const BackHandler: {
    addEventListener: (type: 'hardwareBackPress', handler: () => boolean | null | undefined) => { remove: () => void };
    exitApp: () => void;
  };
  export const I18nManager: {
    isRTL: boolean;
    allowRTL: (allow: boolean) => void;
    forceRTL: (force: boolean) => void;
    swapLeftAndRightInRTL: (swap: boolean) => void;
  };
  export const Platform: {
    OS: 'ios' | 'android' | 'web' | 'windows' | 'macos';
    Version: number | string;
    select: <T>(spec: { ios?: T; android?: T; default?: T; native?: T; web?: T }) => T;
  };
  export const StyleSheet: {
    create: <T extends Open>(styles: T) => T;
    hairlineWidth: number;
    absoluteFill: any;
    absoluteFillObject: any;
    flatten: (style: any) => Open;
  };
  export const AppState: {
    currentState: AppStateStatus;
    addEventListener: (type: 'change', listener: (state: AppStateStatus) => void) => { remove: () => void };
  };
  export const DevSettings: { reload: (reason?: string) => void };
  export const Dimensions: { get: (dim: 'window' | 'screen') => { width: number; height: number; scale: number; fontScale: number } };
  export function useColorScheme(): ColorSchemeName;
  export function useWindowDimensions(): { width: number; height: number; scale: number; fontScale: number };
}
