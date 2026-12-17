import { Matrix4, Quaternion, Vector3 } from 'three'
import { ease } from './field'
import type { Rider } from './motion'

const X=new Vector3(1,0,0),Y=new Vector3(0,1,0),Z=new Vector3(0,0,1)
const right=new Vector3(),up=new Vector3(),back=new Vector3(),scale=new Vector3()
const q=new Quaternion(),turn=new Quaternion(),base=new Quaternion()
const flightPivot=new Vector3(0,.81,.08),correction=new Vector3()
const pivot=new Matrix4().makeTranslation(0,.81,.08)
const restore=new Matrix4().makeTranslation(0,-.81,-.08)
const flexion=new Matrix4()

// Undersides at the tail, waist and tip. The board is 1.52 m long and
// the two 1.78 m skis are slightly staggered, as in blender/people.py.
const samples=(board:boolean)=>{
  const pts:Vector3[]=[]
  for(const side of [-1,1]){
    if(board){
      for(const end of [-1,1]){
        for(const [y,w,h] of [[.28,.14,.01],[.42,.148,.01],[.5,.15,.012],[.555,.152,.017],[.60,.154,.024],[.645,.152,.036],[.704,.132,.065],[.744,.089,.09],[.76,.044,.104]]){
          pts.push(new Vector3(side*w,h,end*y))
        }
      }
      pts.push(new Vector3(.134*side,.01,0))
    }else for(const [f,half,h] of [[-.5,.28,.034],[-.44,.50,.01],[-.18,.46,.01],[.15,.43,.01],[.39,.52,.02],[.47,.46,.076],[.50,.14,.134]]){
      const y=f*1.78+side*.055
      // Each ski has a sidecut. On a banked turn the inner edge of the
      // uphill ski can be the critical support, in particular on the lip.
      for(const edge of [-1,1])pts.push(new Vector3(side*.158+edge*.108*half,h,-y))
    }
    if(!board)for(const edge of [-1,1]){
      for(const [x,y,h] of [[.049,.14,.01],[.0735,.1425,.0475],[.0435,.1725,.0475]]){
        for(const end of [-1,1])pts.push(new Vector3(side*.158+edge*x,h,-(side*.055+end*y)))
      }
    }
  }
  return pts
}
const skis=samples(false),deck=samples(true),probe=new Vector3()
function contact(r:Rider,size:number,m:Matrix4){
  if(size>=1.48||r.air>1.1)return
  let lift=-.072*(1-ease(r.air/.43))
  for(const p of r.board?deck:skis){
    probe.copy(p).applyMatrix4(m)
    const h=r.height.at(probe.x,probe.z,probe.y-.1)
    lift=Math.max(lift,h-probe.y+.012)
  }
  m.elements[13]+=Math.min(lift,.46)*ease((1.48-size)/.48)*(1-ease((r.air-.65)/.45))
}

/** Shared by the browser and the keyframe baker. Coefficients are dimensionless
 * joint angles. The local origin remains centred between the ski edges. */
export function stance(r:Rider, size:number, legs:Matrix4, torso:Matrix4) {
  right.crossVectors(r.direction,r.normal).normalize()
  back.copy(r.direction).negate()
  up.crossVectors(back,right).normalize()
  q.setFromRotationMatrix(legs.makeBasis(right,up,back))
  q.multiply(turn.setFromAxisAngle(Z,r.roll*(r.board?.73:.38)))
  if(r.spin||r.flip){
    // A tumbling skier rotates around the pelvis. Keep that centre on the
    // parabolic trajectory and let the boots travel around it in free flight.
    base.copy(q)
    q.multiply(turn.setFromAxisAngle(Y,r.spin))
    q.multiply(turn.setFromAxisAngle(X,r.flip))
    correction.copy(flightPivot).applyQuaternion(base)
      .sub(back.copy(flightPivot).applyQuaternion(q)).multiplyScalar(size).add(r.pos)
    legs.compose(correction,q,scale.setScalar(size))
  }else legs.compose(r.pos,q,scale.setScalar(size))
  contact(r,size,legs)
  const flex=.07*Math.cos(2*r.phase)+(r.name==='AE'?.61:.22)*ease(r.air/3.)
  turn.setFromAxisAngle(Z,r.roll*(r.board?.61:.87))
  turn.multiply(q.setFromAxisAngle(X,-flex))
  turn.multiply(q.setFromAxisAngle(Y,(r.board?1.04:0)+Math.sin(r.phase)*.164))
  flexion.makeRotationFromQuaternion(turn)
  torso.copy(legs).multiply(pivot).multiply(flexion).multiply(restore)
}
