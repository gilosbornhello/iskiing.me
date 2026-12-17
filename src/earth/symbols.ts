import {
  createElement, type IconNode, Search, X, Shuffle, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Maximize2,
  MapPin, Map as MapIcon, Route, Earth, Compass, SlidersHorizontal, ArrowUpRight, Volume2, VolumeOff, Camera, MountainSnow,
  Play, Pause, LocateFixed, CircleHelp, Flag, Heart, Plus, Minus, RotateCcw, Globe, Check, Ticket, Sun, CloudSnow,
  Sunset, Moon, Film, CableCar, Medal, AudioLines, Scan, Navigation, TrainFront, Plane, BookOpen, ArrowLeft, List,
  Copy, Share2, Waves, Wind, Layers, ListFilter, RotateCw, BadgeCheck, Grid2x2, Snowflake, CalendarDays, Trash2,
  ArrowRight, Sparkles, Timer, TrendingDown, Minimize2, MapPinned, Crosshair, Move, PersonStanding, Download
} from 'lucide'
const pass:IconNode=[['rect',{x:4,y:2,width:16,height:20,rx:2}],['circle',{cx:12,cy:10,r:4.1}],['path',{d:'M8 10h8M12 6c2 2 2 6 0 8-2-2-2-6 0-8M8.5 17.6h7'}]]
const ski:IconNode=[['path',{d:'M2.5 19.4 11.9 3Q13.2.9 15 2l.9.7L5.2 21zm7.2.1L19 3q1.6-2.2 3.6-.6L12.4 21zM7.5 11l2.8 1.5m4.2-1.5 2.9 1.5'}]]
const board:IconNode=[['rect',{x:8,y:1,width:8,height:22,rx:4,transform:'rotate(35 12 12)'}],['path',{d:'m11 7 6 4m-9 2 5 4'}]]
const symbols={search:Search,close:X,shuffle:Shuffle,next:ChevronRight,prev:ChevronLeft,down:ChevronDown,up:ChevronUp,
  pin:MapPin,route:Route,globe:Globe,world:Earth,map:MapIcon,play:Play,pause:Pause,passport:pass,music:AudioLines,
  volume:Volume2,mute:VolumeOff,help:CircleHelp,gear:SlidersHorizontal,external:ArrowUpRight,mountain:MountainSnow,
  focus:LocateFixed,compass:Compass,camera:Camera,flag:Flag,heart:Heart,plus:Plus,minus:Minus,reset:RotateCcw,
  check:Check,pass:Ticket,day:Sun,sunset:Sunset,night:Moon,snow:CloudSnow,film:Film,cable:CableCar,medal:Medal,
  fit:Scan,nav:Navigation,train:TrainFront,flight:Plane,guide:BookOpen,back:ArrowLeft,list:List,expand:Maximize2,
  copy:Copy,share:Share2,wave:Waves,wind:Wind,layers:Layers,filter:ListFilter,spin:RotateCw,badge:BadgeCheck,grid:Grid2x2,
  flake:Snowflake,calendar:CalendarDays,trash:Trash2,arrow:ArrowRight,stars:Sparkles,speed:Timer,drop:TrendingDown,
  shrink:Minimize2,place:MapPinned,point:Crosshair,drag:Move,person:PersonStanding,save:Download,skis:ski,board}
export type SymbolName=keyof typeof symbols
const cache=new Map<string,string>()
export function icon(key:SymbolName,size=20){
  const k=key+'-'+size
  if(!cache.has(k))cache.set(k,createElement(symbols[key],{width:size,height:size,'aria-hidden':'true',
    'stroke-width':1.85,fill:key==='play'||key==='pause'?'currentColor':'none'}).outerHTML)
  return cache.get(k)!
}
export function brand(){
  return `<span class="is-mark"><svg viewBox="0 0 69 52" width="46" height="35" fill="currentColor" aria-hidden="true"><path d="M2 46 25.6 5.2c1.35-2.3 4.7-2.3 6.05 0L37.54 15.4 19.85 46H2Zm23.4 0L43 15.6c1.35-2.3 4.7-2.3 6.05 0L64 41.5c1.16 2.01-.28 4.5-2.6 4.5H48.4l-5.16-9-5.24 9H25.4Z"/><circle cx="58.3" cy="8" r="6" fill="var(--heat)"/></svg><b>iSkiing</b></span>`
}
