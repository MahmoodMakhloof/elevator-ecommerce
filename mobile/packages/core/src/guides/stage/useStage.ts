/**
 * One 3D model on a screen and everything that can be asked of it: the native twin of the website's
 * components/guides/stage/useStage.ts. With the 3D page in place it answers for the state; without it (an older
 * install, no connection) the same state drives the pictures.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import type { GuideModel, Show } from '../content/lesson-types';
import type { GuideWebHandle } from '../nav';
import { orderScript, readReport, type Pin, type Run, type StageOrder } from './protocol';

interface State {
  /** The 3D page has answered. */
  there: boolean;
  /** The model itself is on show, not its picture. */
  live: boolean;
  picked: string | null;
  open: boolean;
  view: string | null;
  run: Run | null;
}
const REST = { picked: null, open: false, view: null, run: null };

export function useStage(model: GuideModel, on: { tap?: (node: string | null) => void; place?: (key: string) => void } = {}) {
  const [state, setState] = useState<State>({ there: false, live: false, ...REST });
  const web = useRef<GuideWebHandle | null>(null);
  const there = useRef(false);
  const waiting = useRef<StageOrder[]>([]);
  const heard = useRef(on);
  heard.current = on;

  const tell = useCallback((o: StageOrder) => {
    if (there.current) web.current?.injectJavaScript(orderScript(o));
    else waiting.current.push(o);
  }, []);
  const put = useCallback((part: Partial<State>) => setState((s) => ({ ...s, ...part })), []);

  const onMessage = useCallback(
    (data: string) => {
      const r = readReport(data);
      if (!r) return;
      if (!there.current) {
        there.current = true;
        for (const o of waiting.current.splice(0)) web.current?.injectJavaScript(orderScript(o));
        put({ there: true });
        // Its first report is of a page that has not heard the waiting orders yet.
        return;
      }
      if (r.tapped !== undefined) return heard.current.tap?.(r.tapped);
      if (r.place) return heard.current.place?.(r.place);
      const { ready, off: _off, ...rest } = r;
      put({ ...rest, ...(ready === undefined ? {} : { live: ready }) } as Partial<State>);
    },
    [put],
  );
  /** The page went away (left the screen, crashed, lost the connection): back to the pictures until it answers again. */
  const gone = useCallback(() => {
    there.current = false;
    waiting.current = [];
    setState({ there: false, live: false, ...REST });
  }, []);

  const motion = model.motion;
  return useMemo(() => {
    const show = (s?: Show) => {
      put(s?.clip ? { ...REST, view: state.view, run: { clip: s.clip, step: -1, on: true } } : { run: null, picked: s?.piece ?? null });
      tell({ do: 'show', show: s });
    };
    return {
      model,
      ...state,
      web,
      onMessage,
      gone,
      show,
      pick: (key: string | null) => show(key && key !== state.picked ? { piece: key } : undefined),
      toggle: () => tell({ do: 'toggle' }),
      goStep: (i: number) => {
        put({ ...REST, view: state.view, run: motion ? { clip: motion.clip, step: i, on: there.current } : null });
        tell({ do: 'step', i });
      },
      visit: (place: string | null, nodes: string[] | null = null) => {
        put({ ...REST, view: place });
        tell({ do: 'visit', place, nodes });
      },
      spread: (open: boolean) => {
        put({ open, run: null });
        tell({ do: 'spread', open });
      },
      reset: () => {
        put(REST);
        tell({ do: 'reset' });
      },
      pins: (pins: Pin[]) => tell({ do: 'pins', pins }),
      places: (shown: boolean) => tell({ do: 'places', on: shown }),
      free: (whole: boolean) => tell({ do: 'free', on: whole }),
    };
  }, [model, motion, state, onMessage, gone, put, tell]);
}

export type Stage = ReturnType<typeof useStage>;
