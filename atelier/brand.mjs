/** Export the vector mark for print and a full-bleed iOS home-screen icon. */
import {writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {emblem} from '../src/brand.ts'

const vector=(viewBox,content)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${content}</svg>\n`
const symbol=vector('0 0 64 58',emblem('#152f58'))
const app=vector('0 0 80 80',`<path fill="#081a32" d="M0 0H80V80H0Z"/><g transform="translate(8 11)">${emblem('#fff')}</g>`)
await writeFile('public/mountain.svg',symbol)
await sharp(Buffer.from(app)).resize(180,180).png({compressionLevel:9}).toFile('public/apple-touch-icon.png')
