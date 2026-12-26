'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import type { GuideModel } from '@/content/guides/lesson-types'
import type { GuideView } from '@/content/guides/views'
import { StageCaption } from '../lesson/StageCaption'
import { PlaceLabels } from '../lift/PlaceLabels'
import { StageFrame, type Pin } from './StageFrame'
import { tellApp, useAppStage } from './app-stage'
import { useStage } from './useStage'

/** The app's WebView gives the page a way to answer; a browser does not. Known only after the server's markup is in place. */
const useInApp = () => useSyncExternalStore(() => () => undefined, () => !!window.ReactNativeWebView, () => false)

/** Nothing but the model, filling the screen: what the apps show inside a lesson, and what opens on its own from a link. */
export function StageOnly({ model, view, aspect, lift }: { model: GuideModel; view: GuideView; aspect: number; lift: boolean }) {
  /** In a lesson of the app, which draws the captions and lists itself. */
  const bare = useInApp()
  const numbered = useMemo<Pin[]>(() => model.items.map((it, i) => ({ key: it.key, label: it.nameAr, n: i + 1 })), [model])
  const [pins, setPins] = useState(numbered)
  /** The lift's place names: always for a visitor, only when asked for in the app. */
  const [asked, setAsked] = useState(false)
  const places = lift && (asked || !bare)
  /** In a list of the app an up-and-down drag scrolls that list. */
  const [free, setFree] = useState(true)
  // On the lift the app decides what a tap means: a place from afar, a part from close by.
  const stage = useStage(model, view.v, { focus: lift, tap: lift && bare ? (node) => tellApp({ tapped: node }) : undefined })
  useAppStage(stage, { pins: setPins, places: setAsked, free: setFree })
  const line = stage.picked || stage.run ? <StageCaption stage={stage} quiet /> : null
  return (
    <StageFrame stage={stage} view={view} pins={pins} aspect={aspect} className="fixed inset-0 h-dvh" embedded={bare} pan={!free} caption={line} inline={!bare}>
      {places && !stage.view && !stage.run && !stage.picked ? <PlaceLabels stage={stage} view={view} aspect={aspect} onChoose={(place) => (bare ? tellApp({ place }) : stage.visit(place))} /> : undefined}
    </StageFrame>
  )
}
