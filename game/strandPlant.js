export function strandPlant(g, variant) {
  const r = () => g.rand(), tau = 2 * Math.PI
  const move = (p, a, d, h) => [p[0]+Math.cos(a)*d, p[1]+h, p[2]+Math.sin(a)*d]
  const origin = [0,0,0]
  const offset = tau*r()
  function strip(lo, hi, kind, tone) {
    for (let i=1;i<lo.length;i++) g.quad(lo[i-1],lo[i],hi[i],hi[i-1],kind,tone)
  }

  function bloom(p,a,height,reach,width,tone){
    const axis=t=>move(p,a,reach*t*(.38+.62*t),height*t)
    let prev
    for(let j=0;j<=5;j++){
      let t=j/5, row=[0,1,2,3].map(i=>[...move(axis(t),a+i*tau/3,.0035-.002*t,0),i/3,t])
      if(prev)strip(prev,row,9,tone);prev=row
    }
    for(let j=0;j<17;j++){
      let t=.59+j*.021,f=a+2.4*j,b=axis(t),w=width*(.17+.21*Math.sin(j*.19)),m=move(b,f,w*.78,.021),tip=move(b,f,w,.049)
      let l=move(m,f+1.57,.006,0),d=move(m,f-1.57,.006,0)
      g.tri(b,l,tip,9,tone);g.tri(b,tip,d,9,tone*.86);g.tri(l,d,tip,9,tone*1.12)
    }
  }

  if (variant !== 2 && variant !== 4) {
    const wind = variant === 3 ? .122 : .049
    const count = variant === 1 ? 8 : 10
    for(let i=0;i<count;i++) {
      const a = offset+i*2.4+r()*.49
      const skirt = i<6
      const p = move(origin,a,skirt ? .085+r()*.068 : .056*r(),-.014)
      const height = (skirt ? .19 : .32) + .105*r()
      const reach = skirt ? .14+.072*r() : .035+.058*r()
      const width = height*(.82+r()*.34)
      const face = a + 1.57 + (r()-.5)*.62
      const twist = (r()-.5)*.78
      const tone = .69+.32*r()+(skirt ? .12 : 0)
      for(let j=0;j<7;j++){
        let f=a+(j-3)*.28,prev, h=height*(.56+.46*r()),d=reach*(.61+.98*r())
        for(let t of [0,.33,.67,1]){
          const b=move(p,f,d*t*t,h*t-.12*t**4);b[0]+=wind*t*t
          const row=[0,1].map(u=>[...move(b,f+1.57+twist*t,(u-.5)*(.008+.012*(j%3))*(1-t*t),0),u,t])
          if(prev)strip(prev,row,8,tone*(.69+.6*t));prev=row
        }
      }
    }
    const top = variant === 0 ? .78 : variant === 1 ? .61 : .71
    const seeds = variant === 1 ? 4 : 7
    for(let i=0;i<seeds;i++) {
      const a = offset+i*2.4+r()*.46
      const p = move(origin,a,.018+.082*r(),-.009)
      bloom(p,a,top*(i===0 ? 1 : .68+.3*r()),.043+.153*r(),.055+.05*r(),.98+.32*r())
    }
    return
  }

  const upright = variant === 4
  for(let k=0;k<3;k++) {
    const a = offset+tau*k/3+.4*r()
    let p = [0,-.008,0]
    function ring(radius,v) {
      return [0,1,2,3].map(i => {
        const f = (i%3)*tau/3
        return [...move(p,a+1.57,radius*Math.sin(f),radius*Math.cos(f)),i/3,v]
      })
    }
    let prev = ring(.012,0)
    for(let j=0;j<3;j++) {
      const heading = a+(r()-.5)*.91
      p = move(p,heading,.098+.034*r(),0)
      p[1] = .026 + r()*.029 + (upright ? .032*j : 0)
      const next = ring(.01-.002*j,(j+1)*6)
      strip(prev,next,6,.82)
      prev = next
      for(const side of [-1,1]) {
        const f = heading+side*(1.51-.41*j+.48*(r()-.5))
        const len = (.104+.064*r())*(1-.09*j)
        const rise = .047+.075*r()+(upright ? .036 : 0)
        const width = len*(.84+.34*r())
        const roll = (r()-.5)*.52
        const tone = .73+.26*r()+.087*j

        function edge(t) {
          const b = move(p,f,len*t,rise*t)
          return [0,.5,1].map(u => {
            const d = (u-.5)*width*Math.sin(t*3.14159)**.55
            return [...move(b,f+1.57,d,Math.abs(d)*.37+roll*d),u,t]
          })
        }
        let last
        for(let t of [0,.26,.65,.87,1]){let row=edge(t);if(last)strip(last,row,7,tone);last=row}
      }
      if(j===0 && (k<2 || upright)) {
        const height = (upright ? .58 : .48) - k*.077 + .045*r()
        bloom(p,a+.56*r(),height,.09+.085*r(),.126+.04*r(),1.09+.23*r())
      }
    }
  }
}
