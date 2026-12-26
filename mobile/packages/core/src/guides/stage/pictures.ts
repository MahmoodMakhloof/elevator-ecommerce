/** The pictures of the guide's 3D parts, on the website: the same files the 3D page starts from. */
import { config } from '../../config';
import { GUIDE_VIEWS } from '../content/views';

const site = config.webUrl.replace(/\/+$/, '');

/** `-s` for lists, `-parts` taken apart, `-<place>` a close-up of the lift. */
export const partPicture = (key: string, kind = ''): string => `${site}/images/guides/3d/${key}${kind}.webp?v=${GUIDE_VIEWS[key]?.v ?? '0'}`;
export const modelPage = (key: string): string => `${site}/guides/3d/${key}`;
