export function wrack(g,v){
 const {sin,cos,PI}=Math, tau=2*PI, r=g.rand
 function join(a,b,k,t){for(let i=1;i<a.length;i++)g.quad(a[i-1],a[i],b[i],b[i-1],k,t)}
 function stone(x,y,z,w,h,d,n,m){
  let old;const phase=tau*r(),slant=.56*r()-.28,tone=.45+.94*r(), skew=.3*r()-.15

  const planes=[]
  for(let i=0;i<11;i++){let a=i*2.4+phase,b=r()*1.9-.8;planes.push([cos(a)*cos(b),sin(b),sin(a)*cos(b),.68+.3*r()])}
  for(let j=0;j<=m;j++){
   const row=[], b=PI*(j/m-.5)
   for(let i=0;i<=n;i++){
    const a=tau*(i%n)/n,u=cos(a)*cos(b),s=sin(a)*cos(b),l=sin(b)
    let f=1.075
    for(const [nx,ny,nz,k] of planes){let q=k/Math.max(.1,nx*u+ny*l+nz*s);f=Math.min(f,q)-.032*Math.max(0,1-Math.abs(q-f)/.128)**2}
    let split=Math.abs(u+.29*l+skew*s+.06*sin(6*s+phase)-slant)
    f+=.046*sin(5*u+phase+2*l)*cos(5*s-2*l)+.025*cos(9*s+5*l+phase)*sin(7*u+3*l)+.012*sin(20*u+13*l+8*s)-.12*Math.exp(-split*23)
    row.push([x+w*(u*f+l*slant+skew*s),y+h*(l*f+.14*s+slant*u-.14*Math.abs(s-u)),z+d*(s*f+skew*l),i/n,j/m])
   }
   if(old)join(old,row,10,tone);old=row
  }
 }
 if(v<6){let h=[.29,.475,.21,.36,.24,.42][v];stone(0,h*.38,0,.34+r()*.12,h,.23+r()*.11,56,33)
  for(let j=0;j<13;j++){let a=j*2.4+v*3,f=j<3?.105+r()*.14:.018+r()*.072;let rad=.3+.19*r();stone(rad*cos(a),.011,rad*sin(a),f,f*(.42+.65*r()),f*.88,j<3?23:12,j<3?14:7)}
  return}
 function limb(start,end,w,curve,n,m){let old,mid=[],phase=r()*tau
 const dir=end.map((x,i)=>x-start[i]),l=Math.hypot(...dir),a=Math.atan2(dir[2],dir[0]),b=Math.asin(dir[1]/l)
 for(let j=0;j<=m;j++){
 let t=j/m,p=start.map((x,i)=>x+dir[i]*t);p[1]+=curve*sin(PI*t);p[2]+=.21*w*sin(9*t);mid.push(p)
 const row=[];for(let i=0;i<=n;i++){
 let s=tau*(i%n)/n,rad=w*(1-.54*t)*(.94+.09*cos(5*s+2*t)+.06*sin(9*s+phase)+.12*cos(10*t+s)),u=cos(s)*rad,h=sin(s)*rad
 let split=(j===m||j===0)?w*.42*sin(17*s+phase):0
 row.push([p[0]-sin(a)*u+cos(a)*(split-sin(b)*h),p[1]+cos(b)*h,p[2]+cos(a)*u+sin(a)*(split-sin(b)*h),i/n,t*l/(w*5)])}
 if(old)join(old,row,11,.93+.08*sin(4*t));if(!j||j===m)for(let i=1;i<=n;i++)g.tri(row[i-1],row[i],[...p,.5,.5],12,.87);old=row
 }return mid}
 const path=limb([-.49,.047,0],[.5,.069,.054],.069,.042,17,15)
 for(let i=0;i<7;i++){let p=path[2+i],s=i%2?1:-1;let fork=limb(p,[p[0]+.13+r()*.19,p[1]+.13*r(),p[2]+s*(.09+r()*.16)],.012+.021*r(),.05*r(),8,5);let q=fork[3];limb(q,[q[0]+.06,q[1]+.06*r(),q[2]+.09*s],.009,.013,5,3)}
}
