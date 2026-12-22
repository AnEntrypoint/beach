import {phonePasses as grainPasses} from './grains.js'
export const passes=[
{shader:'pocketRayGW',target:'phoneDistanceGW'},
...grainPasses,
{shader:'pocketLightGW',target:'surface'},
{shader:'overlay',target:'display'}]
