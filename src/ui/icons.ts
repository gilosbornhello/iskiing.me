import { createElement, type IconNode, Sun, Moon, Sunset, Info, CableCar, MapPin, ChevronDown, ChevronUp, ChevronRight, ChevronLeft,
  Volume2, VolumeOff, Maximize, Minimize, Map, Plus, Minus, Layers, RotateCcw, Play, Pause, MountainSnow, Flag,
  X, Orbit, Search, ArrowUpRight, Check, MoveRight, Box, Route, ListFilter, Camera, Snowflake, Copy,
  Wind, Video, Landmark, Navigation, Ruler, MapPinned, CircleHelp, Mouse, Hand, Scan, ArrowLeft, Eye, ArrowLeftRight, Printer, Link2 } from 'lucide'

const Skier: IconNode=[
  ['circle',{cx:15.5,cy:4.1,r:1.78,fill:'currentColor'}],
  ['path',{d:'m7.7 9.4 4.9-2.7 4 4.2 3.2-1.5M12.6 6.7 8.8 12l5.6 2.3-4.1 4M2.2 15.7l16 6a3 3 0 0 0 3.3-1M7.7 9.4 1.4 12.5'}],
]
const Snowboard: IconNode=[
  ['path',{d:'M13.42 2.77a3.99 3.99 0 0 1 6.92 4C17.2 11.3 14.61 15.8 12.1 20.31a4.04 4.04 0 0 1-7.02-4.04C8.19 11.5 10.69 7.15 13.42 2.77Z'}],
  ['path',{d:'m13.15 6.6 3.08 1m-7.28 6.52 2.76 2.54'}],
]
const Skis: IconNode=[
  ['path',{d:'M2 19.6 11.35 3.4c.75-1.31 2-1.9 2.73-1.48s.84 1.82.09 3.12L4.84 21.23Z M9.7 20.25l9.34-16.18c.75-1.31 2-1.9 2.73-1.48s.84 1.82.09 3.12L12.5 21.88Z'}],
  ['path',{d:'m6.14 12.44 2.82 1.64m4.87-.97 2.82 1.64'}],
]
const Rotate: IconNode=[
  ['path',{d:'M4.9 7.8C2.4 8.8 1 10.2 1 12c0 3.1 4.9 5.5 11 5.5S23 15 23 12c0-1.8-1.5-3.3-4-4.2M15.8 14.5 12 17.6l3.8 3M12 3v8.5'}],
]
const all = { board:Snowboard,skis:Skis,sun:Sun,moon:Moon,sunset:Sunset,info:Info,cable:CableCar,pin:MapPin,down:ChevronDown,
  right:ChevronRight,left:ChevronLeft,audio:Volume2,mute:VolumeOff,expand:Maximize,exit:Minimize,map:Map,
  plus:Plus,minus:Minus,layers:Layers,reset:RotateCcw,play:Play,pause:Pause,mountain:MountainSnow,
  flag:Flag,close:X,orbit:Orbit,search:Search,external:ArrowUpRight,check:Check,arrow:MoveRight,box:Box,
  route:Route,filter:ListFilter,cam:Camera,snow:Snowflake,copy:Copy,wind:Wind,video:Video,landmark:Landmark,
  navigate:Navigation,ruler:Ruler,resorts:MapPinned,help:CircleHelp,mouse:Mouse,drag:Hand,scan:Scan,
  link:Link2,print:Printer,swap:ArrowLeftRight,return:ArrowLeft,eye:Eye,up:ChevronUp,skier:Skier,rotate:Rotate }
export type Glyph=keyof typeof all
export function icon(name:Glyph,size=20) {
  const el=createElement(all[name],{
    'aria-hidden':'true',width:size,height:size,'stroke-width':name==='skier'?1.95:1.86,
    fill:name==='play'||name==='pause'?'currentColor':'none',
  })
  return el.outerHTML
}
