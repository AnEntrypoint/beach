export const shader=`
fn foamNoise(x:vec2f)->f32{let i=floor(x);let a=fract(x);let b=a*a*(3.-2.*a);return mix(mix(diceLL(i),diceLL(i+vec2f(1,0)),b.x),mix(diceLL(i+vec2f(0,1)),diceLL(i+1.),b.x),b.y);}
fn cloudB(x:vec2f)->f32{let r=mat2x2f(.8,.6,-.6,.8);let y=r*x*2.13;return .53*foamNoise(x)+.27*foamNoise(y)+.14*foamNoise(r*y*2.12)+.06*foamNoise(y*4.7);}
`
