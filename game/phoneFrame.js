export const passes=[
{shader:'pocketRayGW',target:'phoneDistanceGW'},
{shader:'pocketCanopyGW',target:'canopyView'},
{shader:'pocketLightGW',target:'surface'},
{shader:'pocketFlameGW',target:'surface',when:'fire',replaces:'pocketLightGW'},
{shader:'overlay',target:'display'}]
