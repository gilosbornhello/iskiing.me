import './styles/frame.css'
import './styles/directory.css'
import './styles/map.css'
import './styles/plan.css'
import './styles/adaptive.css'
import './styles/languages.css'
import * as account from '../account'
import type { Mountain } from '../scene/world'
import type { Traffic } from '../scene/traffic'
import type { CameraRig } from '../scene/camera'
import { Board } from './board'

export class Lodge extends Board {
  constructor(world: Mountain, rig: CameraRig, traffic: Traffic) {
    super(world,rig,traffic,account)
  }
}
