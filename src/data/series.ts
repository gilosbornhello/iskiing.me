/** Verified exhibits with an independent relief sheet, local shots and an area model.
 * Keep aliasing here so the skiing URLs continue to use the snapshot's stable IDs. */
export const modelIds=['genting','wanlong','xueruyi','thaiwoo','fulong','songhua','beidahu','changbaishan','hemu','koktokay','w1101207107','jiangjunshan','yabuli','chongli']
export const modelId=(id:string|null)=>id==='langshan'?'w1101207107':id==='jikepulin'?'hemu':id??''
export const hasModel=(id:string|null)=>modelIds.includes(modelId(id))
export const villageIds=['chongli','genting','wanlong','thaiwoo','songhua','beidahu','changbaishan','jiangjunshan','yabuli','fulong']
export function mapExtent(span:number[]) {
  const width=Math.ceil(Math.max(1200,span[1]*1.18,span[0]*1.27/1.2)/10)*10
  return {width,height:width*1.2,west:-width/2,north:width*.6}
}
