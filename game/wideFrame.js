export const passes=[
{shader:'coarseSeaGW',target:'coarseRayGW',tiers:[1,2]},
{shader:'traceSeaGW',target:'hitMapGW'},
{shader:'keepSeaGW',target:'pastSeaGW',tiers:[1,2]},
{shader:'photo',target:'surface'},
{shader:'photoFlameGW',target:'surface',when:'fire',replaces:'photo'},
{shader:'overlay',target:'display'}]
