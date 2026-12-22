export function palmTree(g, variant) {
  const { sin, cos, hypot, PI } = Math
  const turn = 2 * PI, spiral = 2.39996323
  const pick = (lo, hi) => lo + (hi - lo) * g.rand()

  const [dx, dz, bow, side, spread, phase] = [
    [-.29,-.20,.48, .057,.99,.33],
    [ .07,-.09,.16,-.024,.91,.94],
    [ .38,-.34,.69,-.053,1.05,1.31],
    [-.09,-.45,.73,-.061,1.00,1.73],
    [ .21,-.18,.37, .065,.95,2.21]
  ][variant]
  const size = pick(.93,1.07)
  const baseAngle = phase + pick(-.28,.28)
  const stem = y => {
    const t = y + bow * y * (1-y)
    const w = side * sin(PI*y) * (1.1-y)
    return [dx*t+w, y, dz*t+w*.53]
  }
  const point = (p, a, r, h, u, v) => [p[0]+cos(a)*r,p[1]+h,p[2]+sin(a)*r,u,v]

  let prev, last, barkV = 0, oldRadius = 0
  const ribs = Array.from({length:10}, () => pick(.94,1.07))
  for (const [y, radius] of [
    [-.03,.056],[0,.051],[.018,.041],[.043,.032],[.08,.027],
    [.145,.024],[.23,.022],[.32,.021],[.42,.020],[.515,.019],
    [.61,.0184],[.70,.018],[.79,.0176],[.87,.017],[.93,.0168],
    [.966,.019],[.986,.028],[1,.024],[1.01,.012]
  ]) {
    const p = stem(y), r = radius*size
    const q = stem(y+.001)
    const sx = (q[0]-p[0])*1000, sz = (q[2]-p[2])*1000
    const tilt = Math.min(1,Math.max(0,y/.11))/hypot(sx,sz,1)
    if (last) barkV += hypot(p[0]-last[0],y-last[1],p[2]-last[2])/(oldRadius+r)
    const row = []
    for (let i=0; i<=10; i++) {
      const a = PI*.5 + (i%10)*turn/10 + y*.24
      const foot = Math.max(0,1-Math.abs(y)*16)
      const rad = r*(ribs[i%10]+(i%2 ? -.066 : .14)*foot)
      const x = cos(a)*rad, z = sin(a)*rad
      const h = -(sx*x+sz*z)*tilt
      const k = h/(1+hypot(sx,sz,1))
      row.push([p[0]+x+k*sx,y+h,p[2]+z+k*sz,i/10,barkV])
      if (i && prev) {
        const light = y>.965 ? .64 : y<.05 ? .78 : y>.92 ? .84 : 1
        g.quad(prev[i-1],prev[i],row[i],row[i-1],0,light)
      }
      if (i && (!prev || y===1.01)) g.tri(row[i-1],row[i],[...p,.5,barkV+.5],6,.6)
    }
    prev = row; oldRadius = r; last = p
  }

  const heart = [dx,1,dz]

  for (let i=0; i<10; i++) {
    const a = baseAngle+i*spiral, y = .936+.0047*i
    const p = stem(y), b = stem(y+.021), end = pick(.032,.051)
    const left = point(p,a-.31,.016,0,0,0), right = point(p,a+.31,.016,0,1,0)
    const mid = point(p,a,.018,-.004,.5,0)
    const l = point(b,a-.47,.024,0,0,.55), r = point(b,a+.47,.024,0,1,.55)
    const m = point(b,a,.03,-.005,.5,.55)
    const tl = point(b,a-.21,end,.012,0,1), tr = point(b,a+.21,end,.017,1,1)
    const tm = point(b,a,end+.004,.009,.5,1)
    const light = pick(.65,1.05)
    g.quad(left,mid,m,l,6,light); g.quad(mid,right,r,m,6,light*.87)
    g.quad(l,m,tm,tl,6,light); g.quad(m,r,tr,tm,6,light*.87)
  }

  for (let i=0; i<6; i++) {
    const a = baseAngle+2.56*(i%2)+.49*Math.floor(i/2)
    const h = i<2 ? -.014 : i<4 ? -.035 : -.006
    const r = pick(.012,.016), light = pick(.76,1.14)
    const top = point(heart,a,.019,h+.025,.5,1)
    const toe = point(heart,a,.057,h-.021,.5,0)
    const upper = point(heart,a,.036,h+.008,0,0)
    const lower = point(heart,a,.049,h-.009,0,0)
    let u, l
    for (let j=0; j<=6; j++) {
      const angle = turn*(j%6)/6
      const ring = (p,w,v) => {
        const t = point(p,a+PI*.5,w*cos(angle),w*sin(angle)*.67,j/6,v)
        return point(t,a,w*sin(angle)*.74,0,j/6,v)
      }
      const un = ring(upper,r*.94,.72), ln = ring(lower,r,.32)
      if (j) {
        g.tri(top,u,un,4,light); g.quad(u,l,ln,un,4,light)
        g.tri(toe,ln,l,4,light*.88)
      }
      u = un; l = ln
    }
  }

  const count = 21 + variant%3
  for (let i=-3; i<count; i++) {
    const dry = i<0, spear = i>=count-2
    const age = Math.max(0,i/(count-3))
    const a = baseAngle+i*spiral+pick(-.15,.15)
    const length = spread*(dry ? pick(.23,.385) : spear ? pick(.295,.428) :
      pick(.577,.638)*(.91+.09*sin(PI*age)-.132*age**6))
    const start = dry ? pick(-.72,-.13) : spear ? pick(1.37,1.55) : .25+1.17*age+pick(-.115,.115)
    const end = dry ? pick(-2.04,-1.77) : spear ? pick(.69,1.26) : -1.95+1.29*age+.82*age**4+pick(-.22,.2)
    const bend = start-end
    const width = length*(dry ? .20 : spear ? .094 : pick(.154,.199))
    const roll = pick(-.39,.39), twist = pick(-.55,.55)
    const sweep = pick(-.135,.135), kink = pick(-.047,.047)
    const fold = dry ? .91 : spear ? -.94 : pick(.33,.61)-.5*age**5
    const light = dry ? pick(.75,1.12) : spear ? 1.19 : pick(.83,1.02)+.14*age
    const kind = dry ? 5 : 1
    const root = point(heart,a,.012,dry ? -.024 : -.012+.028*age,0,0)
    let left, ridge, right
    for (const v of dry ? [0,.13,.31,.54,.79,1] : [0,.1,.23,.39,.56,.73,.88,1]) {
      const theta = start-bend*v
      const d = length*(sin(start)-sin(theta))/bend
      const h = length*(cos(theta)-cos(start))/bend
      const drift = length*(sweep*v*v+kink*v*v*v*v)
      const p = point(point(root,a,d,h,0,0),a+PI*.5,drift,0,.5,v)
      const phi = roll+twist*v
      const crease = fold*(.78+.32*sin(v*PI))+.23*v
      const wing = sign => {
        const t = phi-sign*crease
        const climb = width*sign*sin(t)
        const q = point(p,a,-sin(theta)*climb,cos(theta)*climb,0,0)
        return point(q,a+PI*.5,width*sign*cos(t),0,(sign+1)/2,v)
      }
      const l = wing(-1), r = wing(1)
      if (ridge) {
        const value = light*(.76+.24*Math.min(1,v*2))
        const lerp=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t)
        for(const [old,end] of [[left,l],[right,r]]){
          g.quad(ridge,lerp(ridge,old,.046),lerp(p,end,.035),p,kind,value)
          for(let j=0;j<5;j++){
            const t=j*.2,s=ridge[4]+(v-ridge[4])*t
            if(s<.071)continue
            const base=lerp(ridge,p,t),mid=lerp(base,lerp(old,end,t),(.59+.1*pick(-1,1))*sin(PI*s)**.42)
            const tip=lerp(base,lerp(old,end,t),pick(.81,1.04)*sin(PI*s)**.43)
            const slide=length*.092*(1-s)
            for(let q of [mid,tip]){const w=q===tip?1:.48;q[0]+=slide*w*cos(theta)*cos(a);q[2]+=slide*w*cos(theta)*sin(a);q[1]+=slide*w*sin(theta)-width*w*w*pick(.1,.37)}
            const plus=q=>q.map((x,i)=>x+.173*(p[i]-ridge[i]))
            g.quad(base,plus(base),plus(mid),mid,kind,value);g.tri(mid,plus(mid),tip,kind,value*.91)
          }
        }
      }
      left=l; ridge=p; right=r
    }
  }
}
