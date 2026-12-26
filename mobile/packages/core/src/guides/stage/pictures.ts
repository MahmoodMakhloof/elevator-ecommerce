/** The pictures of the guide's 3D parts, on the website: the same files the 3D page starts from. */
import { Dimensions } from 'react-native';
import { config } from '../../config';
import { GUIDE_VIEWS } from '../content/views';

const site = config.webUrl.replace(/\/+$/, '');

/** `-s` for lists, `-m` for a card, `-parts` taken apart, `-<place>` a close-up of the lift. */
export const partPicture = (key: string, kind = ''): string => `${site}/images/guides/3d/${key}${kind}.webp?v=${GUIDE_VIEWS[key]?.v ?? '0'}`;
const { width, height, scale } = Dimensions.get('window');
/** What fills this phone's width without a pixel wasted: many have 720 across. */
const FULL = Math.min(width, height) * scale <= 860 ? '-m' : '';
export const partPoster = (key: string, kind = ''): string => partPicture(key, `${kind}${FULL}`);
export const modelPage = (key: string): string => `${site}/guides/3d/${key}`;
