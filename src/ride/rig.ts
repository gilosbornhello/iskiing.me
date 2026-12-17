import { Matrix4, Vector3 } from 'three'
import { clamp, ease } from '../scene/field'
import type { Rider } from '../scene/motion'
import { stance } from '../scene/pose'
import type { Form } from './dynamics'
import { bootCentre, bootAngle } from './boards'
import { Joint } from './pattern'

const temp=new Matrix4(), relative=new Matrix4(), pivot=new Matrix4()
const along=new Vector3(), side=new Vector3(), back=new Vector3(), bend=new Vector3()
const shoulder=new Vector3(), wrist=new Vector3(), elbow=new Vector3(), grip=new Vector3(), tip=new Vector3()
const hip=new Vector3(), ankle=new Vector3(), knee=new Vector3()
const axis=new Vector3(), shift=new Vector3(), point=new Vector3()
const forward=new Vector3(), lateral=new Vector3()

/** Solve on the circle where the two limb lengths intersect, choosing
 * the point nearest the preferred bend direction. */
function hinge(start:Vector3,end:Vector3,hint:Vector3,length1:number,length2:number,out:Vector3) {
  along.subVectors(end,start)
  const d=Math.max(.001,along.length())
  along.multiplyScalar(1/d)
  bend.copy(hint).addScaledVector(along,-hint.dot(along)).normalize()
  const t=(d*d+length1*length1-length2*length2)/(2*d)
  const h=Math.sqrt(Math.max(.0001,length1*length1-t*t))
  return out.copy(start).addScaledVector(along,t).addScaledVector(bend,h)
}

function segment(m:Matrix4,a:Vector3,b:Vector3,axis:Vector3,scale=false) {
  along.subVectors(b,a)
  const d=along.length()
  along.normalize()
  side.copy(axis).addScaledVector(along,-along.dot(axis))
  if (side.lengthSq()<.001) side.set(0,1,0).cross(along)
  side.normalize()
  back.crossVectors(side,along).normalize()
  m.makeBasis(side,scale?along:along.multiplyScalar(d),back).setPosition(a)
}

function legs(m:Matrix4[],board:boolean) {
  const belt=m[Joint.Belt],deck=m[Joint.Deck]
  for (let i=0;i<2;i++) {
    const s=i*2-1
    const boot=m[Joint.BootL+i]
    const [x,y,z]=bootCentre(board,s)
    boot.copy(deck).multiply(temp.makeTranslation(x,y,z)).multiply(temp.makeRotationY(bootAngle(board,s)))
    if (board) hip.set(.016,.782,s*.098+.046)
    else hip.set(s*.101,.795,.095)
    hip.applyMatrix4(belt)
    ankle.set(0,.133,.017).applyMatrix4(boot)
    grip.set(s*.19,0,-1).transformDirection(boot)
    hinge(hip,ankle,grip,.352,.337,knee)
    axis.setFromMatrixColumn(boot,0)
    segment(m[Joint.ThighL+i],hip,knee,axis)
    segment(m[Joint.ShinL+i],knee,ankle,axis)
  }
}

function arms(m:Matrix4[],r:Rider,form:Form,eye:boolean) {
  const board=r.board, deck=m[Joint.Deck], torso=m[Joint.Torso]
  const tuck=form.tuck
  const aerial=Math.sin(Math.abs(r.spin+r.flip)*.5)
  const carve=ease((Math.abs(r.roll)-.59)/.31)
  for (let i=0;i<2;i++) {
    const s=2*i-1, grabbing=i?form.grab:0
    shoulder.set(.203*s,1.163,-.079).applyMatrix4(torso)
    if (eye) {
      forward.copy(r.forward).setY(0).normalize()
      lateral.set(-forward.z,0,forward.x)
      wrist.copy(r.pos).addScaledVector(lateral,s*(board?.54:.447))
        .addScaledVector(forward,.49+.12*tuck)
      wrist.y+=.857+.09*tuck-.065*Math.cos(r.phase+s)
      elbow.copy(wrist).addScaledVector(lateral,s*.16).addScaledVector(forward,-.43)
      elbow.y-=.28
      shoulder.copy(r.pos).addScaledVector(lateral,s*.26).addScaledVector(forward,-.31)
      shoulder.y+=.74
      axis.copy(lateral)
    } else {
      const open=board?.65:.415
      const rest=board?.125:.434
      const height=board?1.052+s*.094:.959
      const oscillation=.052*Math.sin(r.phase*1.37)*s
      wrist.set((open+.059*form.brake-.088*tuck)*s,height+.09*tuck+oscillation*.54,
        -rest-s*.046-.132*tuck-oscillation).applyMatrix4(torso)
      if (aerial>.01) {
        grip.set(.308*s,.946,-.363).applyMatrix4(torso)
        wrist.lerp(grip,aerial)
      }
      if (carve>.01 && s*Math.sign(r.roll)<0) {
        grip.set(s*.94,1.08,-.143).applyMatrix4(torso)
        grip.y=r.height.at(grip.x,grip.z,grip.y)+.108
        wrist.lerp(grip,.86*carve)
      }
      if (grabbing) {
        grip.set(board?-.141:.195,.114,board?-.129:-.241).applyMatrix4(deck)
        wrist.lerp(grip,grabbing)
      } else if (form.grab) {
        grip.set(-.57,1.14,.085).applyMatrix4(torso)
        wrist.lerp(grip,form.grab)
      }
      grip.set(s*.85,-.54,board?.31:1).transformDirection(torso)
      hinge(shoulder,wrist,grip,.316,.303,elbow)
      axis.setFromMatrixColumn(torso,0)
    }
    segment(m[Joint.ArmL+i],shoulder,elbow,axis)
    segment(m[Joint.SleeveL+i],elbow,wrist,axis)
    segment(m[Joint.HandL+i],elbow,wrist,axis,true)
    m[Joint.HandL+i].setPosition(wrist)
    if (board) continue
    tip.set(s*.51,.028,.684-s*.063).applyMatrix4(deck)
    if (grabbing) {
      grip.set(s*.53,-.67,1).transformDirection(deck).multiplyScalar(1.08).add(wrist)
      tip.lerp(grip,grabbing)
    }
    if (r.air<.12) tip.y=Math.max(r.height.at(tip.x,tip.z,tip.y)+.012,tip.y)
    segment(m[Joint.PoleL+i],wrist,tip,axis)
  }
}

export function poseSuit(m:Matrix4[],r:Rider,form:Form,eye:boolean) {
  const deck=m[Joint.Deck], belt=m[Joint.Belt], torso=m[Joint.Torso], head=m[Joint.Head]
  stance(r,1,deck,torso)
  const fall=Math.abs(form.crash)
  if (fall>.001) {
    relative.copy(deck).invert().multiply(torso)
    deck.multiply(temp.makeRotationZ(-form.crash*1.43))
    deck.elements[13]+=fall*.22
    torso.copy(deck).multiply(relative)
  }
  const air=ease(r.air/2.6)
  const aerial=Math.sin(Math.abs(r.spin+r.flip)*.5)
  const deep=ease((Math.abs(r.roll)-.58)/.36)
  const crouch=clamp(.141*form.tuck+.246*form.grab+.11*form.catch+.109*form.brake+.032*air+.12*aerial+.096*deep,0,.303)
  const pitch=-(.29*form.tuck+.62*form.grab+.16*form.catch+.086*form.brake+.245*aerial)
  shift.set(r.board?.033*crouch:0,-crouch,r.board?-.014:.54*crouch).applyMatrix4(deck)
    .sub(point.setFromMatrixPosition(deck))
  belt.copy(deck).setPosition(point.add(shift))
  torso.setPosition(point.setFromMatrixPosition(torso).add(shift))
  pivot.makeTranslation(0,.81,.08).multiply(temp.makeRotationX(pitch)).multiply(relative.makeTranslation(0,-.81,-.08))
  torso.multiply(pivot)
  head.copy(torso).multiply(temp.makeTranslation(0,1.281,-.112))
  // Counter some of the bank at the neck. Keep looking along the line of
  // travel when the rider is low and a hand is on the snow.
  head.multiply(temp.makeRotationY((r.board?-.81:0)-Math.sin(r.phase)*.082-(r.board?.16:.35)*r.roll))
  if(r.board)head.multiply(temp.makeRotationZ(-r.roll*(.32+.27*deep)))
  head.multiply(temp.makeRotationX(-.062-.51*pitch+.056*air+(r.board?.15*deep:0)))
  // Lift and sway with the airflow, using simulation phase for stills and replay.
  const airflow=clamp(r.speed/17)
  m[Joint.Ponytail].copy(head).multiply(temp.makeTranslation(0,.124,.151))
    .multiply(temp.makeRotationY(.19*r.roll+.15*airflow*Math.sin(2.2*r.phase)))
    .multiply(temp.makeRotationX(.86-airflow*(.84+.11*Math.sin(r.phase*3))))
  legs(m,r.board)
  arms(m,r,form,eye)
}
