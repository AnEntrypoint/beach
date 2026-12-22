const buttons=['Dig','Build','Look','Reset'].map(text=>spawn({text,press:{},style:'position:absolute;'}))
let shown=-1
export function panel(mode){
 const compact=pointer.touch&&canvas.width<600, layout=mode+(compact?4:0)
 let pick=-1
 for(let i=0;i<4;i++){
 const b=buttons[i],active=i===mode
 if(layout!==shown)b.style=`position:absolute;bottom:calc(${compact?16+55*Math.floor((3-i)/2):16}px + env(safe-area-inset-bottom));right:calc(env(safe-area-inset-right) + ${10+(compact?(3-i)%2:3-i)*68}px); width:63px;height:48px;display:flex;justify-content:center;align-items:center;font:bold 14px sans-serif;color:${active?'#183839':'white'};background:${active?'#ffedc2':'#12373bcc'};border:1px solid #ffffff77;border-radius:24px;&:active{background:#e6c88e;color:#183839}`
 if(b.press.pressed)pick=i
 }
 shown=layout;return pick
}

export function panTouch(){
 if(!pointer.touch)return null
 for(let i=1;i<pointers.length;i++){const p=pointers[i];if(p&&p.down)return p}
 return null
}
