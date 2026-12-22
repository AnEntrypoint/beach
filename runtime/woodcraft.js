const PLACE = 'position:absolute;width:63px;height:48px;display:flex;justify-content:center;align-items:center;font:bold 14px sans-serif;color:white;background:#12373bcc;border:1px solid #ffffff77;border-radius:24px;right:calc(env(safe-area-inset-right) + 10px);bottom:calc(env(safe-area-inset-bottom) + ';
const MARK = 'position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;border:1px solid #fff8;background:#0003;pointer-events:none';
const HINT_SECONDS = 4000;

export function createWoodcraft(boxes, controls) {
  const axe = boxes.spawn({ text: 'Axe', press: {}, style: PLACE + '190px);' });
  const fire = boxes.spawn({ text: 'Fire', press: {}, style: PLACE + '246px);' });
  const mark = document.body.appendChild(document.createElement('div'));
  mark.style.cssText = MARK;
  mark.hidden = true;
  let until = 0, sharp = true;
  const buttons = () => [axe.element, fire.element].filter(Boolean);
  return {
    wishes(armed = true) {
      if (armed !== sharp) {
        sharp = armed;
        for (const element of buttons()) { element.style.opacity = armed ? '' : '.45'; element.title = armed ? '' : 'Still getting ready'; }
      }
      const chopNow = armed && Boolean(controls.chop?.pressed || axe.press.pressed);
      const igniteNow = armed && Boolean(controls.ignite?.pressed || fire.press.pressed);
      const now = performance.now();
      if (chopNow || igniteNow) until = now + HINT_SECONDS;
      mark.hidden = now > until;
      return { chopNow, igniteNow };
    },
  };
}
