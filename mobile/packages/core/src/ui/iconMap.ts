/**
 * App icon names → glyphs. The website uses Lucide; the apps draw Feather (the set
 * Lucide forked from, bundled in @expo/vector-icons) so both surfaces share one
 * stroke look (2 px outline, rounded ends). No new dependency.
 *
 * Names stay the Ionicons-style ones the screens already use (stable API); several
 * names may map to one glyph. Feather has no filled variants, so tab bars and
 * toggles show focus/selection by colour (action vs textMuted), as the web does.
 *
 * A value is a Feather glyph name, or `[set, glyph]` for the few glyphs Feather
 * lacks (keep this list tiny — scripts/check-icons.js allows only these):
 *  - fa  (FontAwesome): `whatsapp` brand logo; filled `star` / `star-half-o` (rating
 *        stars are filled in the v2 identity) and `heart` (saved state); filled
 *        `circle` (small "current step" dot).
 *  - mci (MaterialCommunityIcons, outline glyphs only): `elevator-passenger`,
 *        `calculator-variant-outline`, `office-building-outline` (Lucide building-2),
 *        `storefront-outline` (Lucide store), `wallet-outline` (Lucide wallet),
 *        `check-decagram-outline` (Lucide badge-check, the site's «verified» mark).
 *
 * Adding a name: add it here (npm run check fails on any unmapped name in the apps).
 */

export type IconSet = 'feather' | 'fa' | 'mci';
export type IconTarget = string | readonly [IconSet, string];

export const ICON_MAP = {
  // Arrows & chevrons (directional ones take flipRTL at the call site)
  'arrow-back': 'arrow-left',
  'arrow-forward': 'arrow-right',
  'arrow-down-circle': 'arrow-down-circle',
  'arrow-up-circle': 'arrow-up-circle',
  'arrow-undo-outline': 'corner-up-left',
  'chevron-back': 'chevron-left',
  'chevron-forward': 'chevron-right',
  'chevron-down': 'chevron-down',
  'chevron-up': 'chevron-up',
  'return-down-back-outline': 'corner-down-left',
  'swap-horizontal': 'repeat',
  'swap-horizontal-outline': 'repeat',
  'swap-vertical-outline': 'repeat',
  'repeat-outline': 'repeat',
  'refresh': 'refresh-cw',
  'refresh-outline': 'refresh-cw',
  'resize-outline': 'maximize-2',
  'open-outline': 'external-link',
  'navigate-outline': 'navigation',
  'trending-up-outline': 'trending-up',
  'log-in-outline': 'log-in',
  'log-out-outline': 'log-out',
  'download-outline': 'download',
  'cloud-upload-outline': 'upload-cloud',
  'cloud-offline-outline': 'cloud-off',

  // Actions
  'add': 'plus',
  'add-circle': 'plus-circle',
  'add-circle-outline': 'plus-circle',
  'remove': 'minus',
  'close': 'x',
  'close-circle': 'x-circle',
  'close-circle-outline': 'x-circle',
  'checkmark': 'check',
  'checkmark-circle': 'check-circle',
  'checkmark-circle-outline': 'check-circle',
  'checkmark-done': 'check-circle',
  'checkmark-done-outline': 'check-circle',
  'search': 'search',
  'search-outline': 'search',
  'create-outline': 'edit-2',
  'copy-outline': 'copy',
  'trash-outline': 'trash-2',
  'save-outline': 'save',
  'send': 'send',
  'send-outline': 'send',
  'share-outline': 'share',
  'gift-outline': 'gift',
  'share-social-outline': 'share-2',
  'print-outline': 'printer',
  'link-outline': 'link',
  'attach-outline': 'paperclip',
  'options-outline': 'sliders',
  'filter': 'filter',
  'menu': 'menu',
  'ellipsis-horizontal': 'more-horizontal',
  'ellipsis-vertical': 'more-vertical',
  'eye-outline': 'eye',
  'eye-off-outline': 'eye-off',
  'play': 'play',
  'pause': 'pause',
  'stop': 'square',
  'stop-circle-outline': 'stop-circle',
  'mic-outline': 'mic',
  'camera': 'camera',
  'camera-outline': 'camera',

  // Toggles
  'checkbox': 'check-square',
  'square-outline': 'square',
  'radio-button-on': 'disc',
  'radio-button-off': 'circle',
  'ellipse': ['fa', 'circle'],
  'ellipse-outline': 'circle',

  // Status & feedback
  'alert-circle': 'alert-circle',
  'alert-circle-outline': 'alert-circle',
  'warning-outline': 'alert-triangle',
  'information-circle': 'info',
  'information-circle-outline': 'info',
  'help-circle': 'help-circle',
  'help-circle-outline': 'help-circle',
  'time-outline': 'clock',
  'hourglass-outline': 'clock',
  'flash': 'zap',
  'flash-outline': 'zap',
  'sparkles': 'star',
  'sparkles-outline': 'star',
  'star': ['fa', 'star'],
  'star-half': ['fa', 'star-half-o'],
  'star-outline': 'star',
  'heart': ['fa', 'heart'],
  'heart-outline': 'heart',
  'ribbon': 'award',
  'ribbon-outline': 'award',
  'trophy': 'award',
  'shield-checkmark': 'shield',
  'shield-checkmark-outline': 'shield',
  'shield-outline': 'shield',
  'verified-outline': ['mci', 'check-decagram-outline'],
  'lock-closed': 'lock',
  'lock-closed-outline': 'lock',
  'flag-outline': 'flag',
  'speedometer-outline': 'activity',
  'stats-chart-outline': 'bar-chart-2',
  'notifications': 'bell',
  'notifications-outline': 'bell',
  'notifications-off-outline': 'bell-off',
  'megaphone-outline': 'volume-2',

  // People & places
  'person': 'user',
  'person-outline': 'user',
  'person-circle': 'user',
  'person-circle-outline': 'user',
  'person-add-outline': 'user-plus',
  'people': 'users',
  'people-outline': 'users',
  'home': 'home',
  'home-outline': 'home',
  'business': ['mci', 'office-building-outline'],
  'business-outline': ['mci', 'office-building-outline'],
  'storefront-outline': ['mci', 'storefront-outline'],
  'briefcase-outline': 'briefcase',
  'location-outline': 'map-pin',
  'map-outline': 'map',
  'globe-outline': 'globe',
  'earth-outline': 'globe',
  'language-outline': 'globe',
  'car-outline': 'truck',
  'elevator': ['mci', 'elevator-passenger'],

  // Commerce & money
  'cart-outline': 'shopping-cart',
  'bag-check-outline': 'shopping-bag',
  'bag-handle-outline': 'shopping-bag',
  'pricetag-outline': 'tag',
  'pricetags-outline': 'tag',
  'receipt-outline': 'file-text',
  'card-outline': 'credit-card',
  'id-card-outline': 'credit-card',
  'cash-outline': 'dollar-sign',
  'wallet': ['mci', 'wallet-outline'],
  'wallet-outline': ['mci', 'wallet-outline'],
  'calculator-outline': ['mci', 'calculator-variant-outline'],
  'cube': 'box',
  'cube-outline': 'box',

  // Work & tools
  'construct': 'tool',
  'construct-outline': 'tool',
  'build-outline': 'tool',
  'hammer-outline': 'tool',
  'hardware-chip-outline': 'cpu',
  'cog-outline': 'settings',
  'settings-outline': 'settings',
  'color-palette-outline': 'pen-tool',
  'water-outline': 'droplet',
  'layers-outline': 'layers',
  'albums': 'layers',
  'albums-outline': 'layers',
  'grid-outline': 'grid',
  'list-outline': 'list',
  'git-commit-outline': 'git-commit',

  // Documents & messages
  'document-outline': 'file',
  'document-text-outline': 'file-text',
  'document-attach-outline': 'file-plus',
  'newspaper-outline': 'file-text',
  'clipboard': 'clipboard',
  'clipboard-outline': 'clipboard',
  'book-outline': 'book-open',
  'bookmark-outline': 'bookmark',
  'calendar-outline': 'calendar',
  'image-outline': 'image',
  'images-outline': 'image',
  'file-tray-outline': 'inbox',
  'file-tray-full': 'inbox',
  'file-tray-full-outline': 'inbox',
  'mail-outline': 'mail',
  'mail-open-outline': 'mail',
  'mail-unread-outline': 'mail',
  'call-outline': 'phone',
  'chatbubble': 'message-circle',
  'chatbubble-outline': 'message-circle',
  'chatbubble-ellipses-outline': 'message-circle',
  'chatbubbles-outline': 'message-circle',
  'chatbox-ellipses-outline': 'message-square',
  'logo-whatsapp': ['fa', 'whatsapp'],
} as const satisfies Record<string, IconTarget>;

export type IconName = keyof typeof ICON_MAP;

/**
 * Glyphs that point along the reading direction: mirrored in RTL by <Icon/> itself, so
 * they come out right inside Button / ListItem / Chip too (which have no flipRTL).
 */
export const DIRECTIONAL_ICONS: ReadonlySet<string> = new Set<IconName>([
  'arrow-back',
  'arrow-forward',
  'chevron-back',
  'chevron-forward',
  'send',
  'send-outline',
  'log-out-outline',
  'return-down-back-outline',
  'arrow-undo-outline',
]);

/** [set, glyph] for an app icon name (unknown names fall back to a neutral circle). */
export function resolveIcon(name: string): readonly [IconSet, string] {
  const target: IconTarget | undefined = (ICON_MAP as Record<string, IconTarget>)[name];
  if (!target) return ['feather', 'circle'];
  return typeof target === 'string' ? ['feather', target] : target;
}
