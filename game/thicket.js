export function thicket(g, variant) {
  const faces = []
  const tau = Math.PI * 2, spiral = 2.39996323
  const {sin, cos, sqrt} = Math
  const r = (a,b) => a+(b-a)*g.rand()
  const step = (p,a,d,h) => [p[0]+cos(a)*d,p[1]+h,p[2]+sin(a)*d]
  const uv = (p,u,v) => [p[0],p[1],p[2],u,v]
  const root = [0,0,0], turn = r(0,tau)
  let high = 0, radius = 0
  function face(a,b,c,d,k,t) {
    for (const p of [a,b,c,d]) {
      high = Math.max(high,p[1])
      radius = Math.max(radius,Math.hypot(p[0],p[2]))
    }
    faces.push([a,b,c,d,k,Math.max(.4,Math.min(1.35,t))])
  }

  function cane(path,widths,n,t,k=6) {
    const phase = r(0,tau)
    let v = 0, last
    for (let j=0;j<path.length;j++) {
      const p = path[j]
      if (j) {
        const q = path[j-1]
        v += Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])/(widths[j]+widths[j-1])
      }
      const ring = []
      for (let i=0;i<=n;i++) {
        ring.push(uv(step(p,phase+tau*(i%n)/n,widths[j],0),i/n,v))
        if (last && i) face(last[i-1],last[i],ring[i],ring[i-1],k,t*(.92+.08*j))
      }
      last = ring
    }
  }

  function blade(base,a,len,w,pitch,bend,k,t,fold) {
    const twist = r(-.53,.53), bank = r(-.36,.36), sweep = r(-.29,.29)
    let p = base, last
    for (let j=0;j<=4;j++) {
      const v = j/4, s = v-.125
      if (j) {
        const e = pitch-bend*s
        p = step(p,a+sweep*s,len*.25*cos(e),len*.25*sin(e))
      }
      const e = pitch-bend*v, dir = a+sweep*v
      const section = []
      for (let side=-1;side<=1;side++) {
        const roll = bank+twist*v+side*fold*(.65+.55*sin(v*Math.PI))
        const wing=side*w*.5*(.025+.975*sin(Math.PI*v)**.58);const rise = wing*sin(roll)
        const q = step(p,dir+Math.PI*.5,wing*cos(roll),rise*cos(e))
        section.push(uv(step(q,dir,-rise*sin(e),0),.5+.5*side,v))
      }
      if (last) for (let b=0;b<2;b++) {
        face(last[b],last[b+1],section[b+1],section[b],k,t*(.81+.21*v))
      }
      last = section
    }
  }

  let span
  if (variant<2) {
    const fan = variant===1
    span = fan ? 1.28 : 1.55

    for (let j=0;j<3;j++) {
      const dir = turn+j*2.51, size = [1,.81,.64][j]
      const base = step(root,dir,j ? .14 : 0,0)
      const neck = step(base,dir,j ? .105 : .035,(fan?.19:.3)*size)
      const waist = step(base,dir,j ? .035 : .012,neck[1]*.48)
      cane([base,waist,neck],[.058*size,.048*size,.024*size],5,.82)
      const count = 7-j
      for (let i=0;i<count;i++) {
        const age = i/(count-1)
        const a = dir+(fan ? i*Math.PI+r(-.35,.35) : spiral*i+r(-.24,.24))
        const angle = 1.44-age*(fan?.93:1.18)+r(-.11,.11)
        const start = step(neck,a,.009, -age*neck[1]*.38)
        const petiole = size*(fan?.36:.22)*r(.85,1.14)
        const joint = step(start,a,petiole*cos(angle),petiole*sin(angle))
        cane([start,joint],[.015*size,.006*size],3,.98-.23*age)
        const len = size*(fan?.49:.58)*r(.89,1.07)*(1-.22*age*age)
        const width = len*(fan?.39:.51)*r(.88,1.1)
        blade(joint,a,len,width,angle+.12,(fan?.35:.46)+age*r(.84,1.22),2,
          1.19-.35*age+r(-.1,.09),i===0?.87:r(-.34,.27))
      }
      if (fan) {
        const a = dir+1.43
        const joint = step(neck,a,.14*size,.31*size)
        cane([neck,joint],[.011,.005],3,.94)
        for(let j=0;j<7;j++){
          const az=a+j*2.4,tip=step(joint,az,.05*size,.17*size),mid=step(joint,az,.042*size,.095*size)
          face(joint,step(mid,az+1.57,.016*size,0),tip,step(mid,az-1.57,.016*size,0),9,1.1)
        }
      }
    }
  } else if (variant<4) {
    const scrub = variant===3
    span = scrub ? 1.62 : 1.38
    const fork = step(root,turn,.08,scrub?.105:.31)
    cane([root,step(root,turn+.72,.068,fork[1]*.55),fork],[.078,.06,.049],6,.8,0)

    for (let j=0;j<5;j++) {
      const a = turn+j*spiral+r(-.26,.26)
      const reach = j===0?.13:r(.34,.46)
      const h = (scrub?.53:.47)-j*.066+r(-.035,.035)
      const crook = step(fork,a+.49,reach*.57,h*.38)
      const bud = step(fork,a,reach,h)
      cane([fork,crook,bud],[.036,.024,.012],4,r(.67,.9),0)
      for (let s=-1;s<=1;s+=2) {
        const dir = a+s*r(.81,1.31)
        const tip = step(bud,dir,r(.102,.166),r(.091,.175))
        cane([bud,tip],[.014,.006],3,.91)
        for (let i=0;i<7;i++) {
          const f = i/6
          const p = bud.map((x,b)=>x+(tip[b]-x)*f)
          const az = dir+spiral*i+r(-.36,.36)
          const angle = -.4+1.38*f+r(-.34,.34)
          const len = r(.175,.254)*(1-.29*f*f)
          const w = len*r(.78,1.03)
          const tilt = r(-.59,.59)
          const end = step(p,az,len*cos(angle),len*sin(angle))
          const tone = r(.79,1.1)+.19*f-.032*j
          for (let side of [-1,1]) {
            const roll = tilt+side*r(.12,.4)
            const lift = side*w*.5*sin(roll)
            const edge = q=>step(step(q,az+Math.PI*.5,side*w*.5*cos(roll),lift*cos(angle)),az,-lift*sin(angle),0)
            const u = .5+side*.5
            const m=step(p,az,len*cos(angle)*.54,len*sin(angle)*.54+.014)
            const e=edge(m),l=edge(step(p,az,len*cos(angle)*.28,len*sin(angle)*.28)),h=edge(step(p,az,len*cos(angle)*.79,len*sin(angle)*.79))
            face(uv(p,.5,0),uv(l,u,.28),uv(e,u,.54),uv(m,.5,.54),7,tone)
            face(uv(m,.5,.54),uv(e,u,.54),uv(h,u,.79),uv(end,.5,1),7,tone)
          }
        }
      }
    }
  } else {
    span = 1.61
    const head = step(root,turn,.063,.55)
    cane([root,step(root,turn,.016,.25),step(head,turn,-.018,-.1),head],
      [.079,.054,.069,.091],8,.75,0)
    for (let i=0;i<26;i++) {
      const age = i/25, a = turn+i*spiral+r(-.14,.14)
      const origin = step(head,a,.058,-.012-.108*age)
      const len = (.49+.25*sin(Math.PI*age)-.087*age)*r(.9,1.06)
      blade(origin,a,len,len*r(.31,.43),1.49-1.59*age+r(-.087,.087),
        .71+.93*age,3,1.24-.42*age+r(-.082,.082),r(-.52,-.19))
    }
  }
  const scale = span/(2*radius)
  const fit = p=>[p[0]*scale,Math.max(0,p[1]/high),p[2]*scale,p[3],p[4]]
  for (const [a,b,c,d,k,t] of faces) g.quad(fit(a),fit(b),fit(c),fit(d),k,t)
}
