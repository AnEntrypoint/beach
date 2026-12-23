export const passes=[
{shader:'groundBakeGW',count:262144},
{shader:'rollScanGW',count:512},
{shader:'rollWidenGW',count:512},
{shader:'meshVertexGW',count:172865},
{shader:'meshVertGW',raster:{fragment:'meshFragGW',color:'hitMapGW',depth:'meshDepthGW',args:'meshArgsGW',indices:'meshIndexGW',offset:0,draws:1}},
{shader:'carryFoamGW',count:9216},
{shader:'traceCanopyGW',target:'canopyView'},
{shader:'traceCoverGW',target:'coverView'},
{shader:'beachGW',target:'surface'},
{shader:'beachFlameGW',target:'surface',when:'fire',replaces:'beachGW'},
{shader:'overlay',target:'display'}]
