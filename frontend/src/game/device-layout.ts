export type GameLayout='desktop'|'desktop-narrow'|'mobile-portrait'|'mobile-landscape';

// A phone with a connected mouse can report a fine primary pointer. A touch
// laptop alone is not a phone and must retain the desktop layout.
export const mobileTouchDevice=(coarsePointer:boolean,touchPoints:number,userAgent:string):boolean=>
 coarsePointer||(touchPoints>0&&/Android|iPhone|iPad|iPod/i.test(userAgent));

// Window width alone must not turn a narrow desktop preview into a phone.
export function gameLayout(width:number,height:number,touchPrimary:boolean):GameLayout {
 if(touchPrimary&&Math.min(width,height)<=900)return height>=width?'mobile-portrait':'mobile-landscape';
 return width<760&&height>width?'desktop-narrow':'desktop';
}

export const blocksGameInput=(layout:GameLayout,menuCollapsed:boolean):boolean=>
 layout==='mobile-portrait'||layout==='mobile-landscape'&&!menuCollapsed;
