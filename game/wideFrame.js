import {widePasses as grainPasses} from './grains.js'
export const passes=[
{shader:'coarseSeaGW',target:'coarseRayGW',tiers:[1,2]},
{shader:'traceSeaGW',target:'hitMapGW'},
{shader:'keepSeaGW',target:'pastSeaGW',tiers:[1,2]},
...grainPasses,
{shader:'photo',target:'surface'},
{shader:'overlay',target:'display'}]
