import {
  Bone, Color, DoubleSide, Matrix4, MeshPhongMaterial, Skeleton, SkinnedMesh, type Material,
} from 'three'
import { Joint, Pattern } from './pattern'
import { deck, boots } from './boards'
import { trousers, jacket, helmet, sleeves, ponytail } from './outerwear'

export function buildSuit(board:boolean,withPonytail=false) {
  const p=new Pattern()
  deck(p,board)
  sleeves(p,board)
  const eye=p.count
  boots(p,board)
  trousers(p)
  jacket(p)
  helmet(p)
  if(withPonytail)ponytail(p)
  return {geometry:p.build(),eye}
}

/** Mirrored visor tint and mountain skyline respond to the view direction.
 * Keeping the visor in the suit material also lets the whole player draw
 * as one opaque skinned mesh, including in helmet view. */
const visorShader=`
  outgoingLight += diffuseColor.rgb*(.07+.73*skiNight*skiNight);
  if (vShield > .5) {
    vec3 reflection = reflect(-normalize(vViewPosition), normal);
    float x=reflection.x;
    float h=reflection.y-.08*reflection.z;
    float ridge=.065*sin(6.3*x-.2)+.043*sin(14.*x)+.025*cos(32.*x);
    vec3 ground=mix(vec3(.29,.025,.014),vec3(.93,.21,.022),smoothstep(-.95,.025,h));
    vec3 sky=mix(vec3(1.,.62,.085),vec3(.87,.185,.017),smoothstep(-.055,.37,h));
    sky=mix(sky,vec3(.095,.36,.59),smoothstep(.33,.92,h));
    vec3 shield=mix(ground,sky,smoothstep(ridge-.014,ridge+.014,h));
    shield+=vec3(.89,.92,1.)*.81*exp(-145.*pow(abs(h-.19-.094*x),2.))*
        (1.-smoothstep(.21,.88,abs(x+.38)));
    shield+=vec3(.98,.86,.36)*.66*exp(-630.*pow(abs(x-.59),2.));
    outgoingLight=mix(shield,shield.bgr*.69+.071,clamp((skiNight-.3)*.9,0.,1.));
  }
  #include <opaque_fragment>
`

/** Both the live player and the optional best-time shadow use this rig.
 * Each has its own draw range so helmet view cannot hide the other body. */
export class Athlete {
  private readonly shapes:ReturnType<typeof buildSuit>[]=[]
  private readonly bones=Array.from({length:Joint.count},()=>new Bone())
  readonly mesh:SkinnedMesh
  readonly pose=this.bones.map(b=>b.matrix)

  private readonly withPonytail:boolean

  constructor(material:Material,board=false,withPonytail=false) {
    this.withPonytail=withPonytail
    const mesh=this.mesh=new SkinnedMesh(this.shape(board).geometry,material)
    mesh.name='Local athlete'
    mesh.frustumCulled=false
    mesh.matrixAutoUpdate=false
    for (const b of this.bones) {
      b.matrixAutoUpdate=false
      mesh.add(b)
    }
    mesh.bind(new Skeleton(this.bones),new Matrix4())
  }
  private shape(board:boolean) {
    return this.shapes[Number(board)]??=buildSuit(board,this.withPonytail)
  }
  equip(board:boolean,eye=false) {
    const {geometry,eye:cut}=this.shape(board)
    geometry.setDrawRange(0,eye?cut:Infinity)
    this.mesh.geometry=geometry
    this.mesh.matrixWorldNeedsUpdate=true
  }
}

export class Suit extends Athlete {
  private readonly dye=new Color()
  constructor(night:{value:number},withPonytail=false) {
    const cloth=new MeshPhongMaterial({
      vertexColors:true,side:DoubleSide,shininess:28,specular:0x172739,
    })
    super(cloth,false,withPonytail)
    cloth.onBeforeCompile=program=>{
      program.uniforms.skiNight=night
      program.uniforms.skiDye={value:this.dye}
      program.vertexShader=`
        attribute float garment;
        varying float vShield;
        uniform vec3 skiDye;
      `+program.vertexShader.replace('#include <color_vertex>',`
        #include <color_vertex>
        vShield=step(1.5,garment);
        vColor.rgb*=mix(vec3(1.),skiDye,garment*(1.-vShield));
      `)
      program.fragmentShader='uniform float skiNight;\nvarying float vShield;\n'+
        program.fragmentShader.replace('#include <opaque_fragment>',visorShader)
    }
  }

  wear(board:boolean,suit:string,eye:boolean) {
    this.equip(board,eye)
    this.dye.set(suit)
  }
}
