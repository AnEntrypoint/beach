export const MATERIALS=[
 {name:'coconut palm',shape:'bole',cleave:'fibre',density:720,toughness:52,along:80,across:6,brittle:35,fibrous:235,moisture:150,flammability:120,ignition:640,fuel:200,hold:175,face:[182,146,106],late:[104,70,46],bark:[96,80,62],ring:0,rays:0,bundle:255,grain:0},
 {name:'sea almond hardwood',shape:'bole',cleave:'fibre',density:640,toughness:70,along:90,across:9,brittle:60,fibrous:170,moisture:110,flammability:140,ignition:600,fuel:230,hold:170,face:[190,152,112],late:[128,86,58],bark:[72,58,46],ring:19,rays:90,bundle:0,grain:0},
 {name:'pine softwood',shape:'bole',cleave:'fibre',density:480,toughness:40,along:75,across:4,brittle:80,fibrous:200,moisture:90,flammability:200,ignition:540,fuel:210,hold:200,face:[214,184,136],late:[158,108,66],bark:[110,66,44],ring:14,rays:20,bundle:0,grain:0},
 {name:'soft stalk',shape:'bole',cleave:'fibre',density:350,toughness:18,along:20,across:3,brittle:10,fibrous:255,moisture:220,flammability:60,ignition:700,fuel:80,hold:320,face:[176,186,110],late:[120,140,70],bark:[84,106,48],ring:0,rays:0,bundle:180,grain:0},
 {name:'driftwood',shape:'bole',cleave:'fibre',density:450,toughness:60,along:55,across:4,brittle:150,fibrous:210,moisture:30,flammability:220,ignition:500,fuel:230,hold:280,face:[210,192,164],late:[158,138,112],bark:[138,128,112],ring:11,rays:50,bundle:0,grain:0},
 {name:'granite',shape:'lump',cleave:'conchoidal',density:2700,toughness:150,along:14,across:12,brittle:225,fibrous:0,moisture:0,flammability:0,ignition:30000,fuel:0,hold:200,face:[186,160,138],late:[92,74,62],bark:[150,122,100],ring:0,rays:0,bundle:0,grain:255},
 {name:'basalt',shape:'lump',cleave:'conchoidal',density:2900,toughness:170,along:20,across:18,brittle:190,fibrous:0,moisture:0,flammability:0,ignition:30000,fuel:0,hold:200,face:[82,80,82],late:[42,40,44],bark:[72,64,56],ring:0,rays:0,bundle:0,grain:90},
 {name:'glass or shell',shape:'lump',cleave:'conchoidal',density:2500,toughness:12,along:35,across:35,brittle:255,fibrous:0,moisture:0,flammability:0,ignition:30000,fuel:0,hold:400,face:[220,230,226],late:[180,196,196],bark:[232,224,206],ring:0,rays:0,bundle:0,grain:0},
]

const byName=Object.fromEntries(MATERIALS.map((m,i)=>[m.name,i]))

export function materialOf(variant){
 if(variant>=21)return byName['driftwood']
 if(variant>=15)return byName['granite']
 if(variant>=10)return byName['soft stalk']
 if(variant>=5)return byName['sea almond hardwood']
 return byName['coconut palm']
}
