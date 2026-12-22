const FLOOR = 0.6, STEP = 0.1, LATE = 18.5, STEADY = 17.2;

export function createScale(ceiling, start = ceiling) {
  let scale = start, pace = 16.7, held = 0, patience = 300, probing = false;
  return elapsed => {
    pace += (Math.min(elapsed, 100) - pace) * 0.05;
    held++;
    if (held > 90 && pace > LATE && scale > FLOOR) {
      if (probing) patience = Math.min(patience * 2, 9600);
      scale = Math.max(FLOOR, scale - STEP);
      probing = false;
      held = 0;
    } else if (held > patience && pace < STEADY && scale < ceiling) {
      scale = Math.min(ceiling, scale + STEP);
      probing = true;
      held = 0;
    }
    return scale;
  };
}
