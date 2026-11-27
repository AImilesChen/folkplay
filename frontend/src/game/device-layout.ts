export type GameLayout='desktop'|'desktop-narrow'|'mobile-portrait'|'mobile-landscape';

// Window width alone must not turn a narrow desktop preview into a phone.
export function gameLayout(width:number,height:number,touchPrimary:boolean):GameLayout {
 if(touchPrimary&&Math.min(width,height)<=900)return height>=width?'mobile-portrait':'mobile-landscape';
 return width<760&&height>width?'desktop-narrow':'desktop';
}

export const blocksGameInput=(layout:GameLayout,menuCollapsed:boolean):boolean=>
 layout==='mobile-portrait'||layout==='mobile-landscape'&&!menuCollapsed;
