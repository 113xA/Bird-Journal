import type { CreateSky } from '@/shell/scene';

import { Stage } from './stage';

/** Builds the sky for the app. Everything about three.js stays behind this function. */
export const createSky: CreateSky = (back, front, events, settled) => {
  const stage = new Stage(back, front, settled);
  stage.onOpened = events.onOpened;
  stage.onFailed = events.onFailed;
  stage.onTheme = events.onTheme;
  stage.onPerch = events.onVisitors;
  stage.onFeather = events.onFeather;
  let flock = 0;
  const fillFlock = () => {
    const { flock: birds } = stage;
    if (birds.count < Math.min(300, flock)) birds.setCount(flock);
    while (birds.count > flock) birds.drop();
  };
  return {
    setWindows: (windows) => {
      stage.setPanes(windows);
    },
    setPlace: (lat, lon) => stage.setPlace(lat, lon),
    setWeather: (weather) => stage.setWeather(weather),
    snapshot: () => stage.snapshot(),
    setFlock: (count) => {
      flock = count;
      // The first birds arrive once the sky is there.
      setTimeout(fillFlock, stage.opened ? 0 : 900);
    },
    setFeathers: (on) => {
      stage.feathers = on;
    },
    setPeek: (on) => stage.setPeek(on),
    climb: (level, part) => stage.climb(level, part),
    celebrate: ({ x, y }) => {
      stage.ripple(x, y);
      stage.perch.cheer();
      stage.flock.release((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    },
    depart: ({ x, y }) => {
      stage.flock.depart();
      stage.ripple(x, y, 0.8);
    },
    scatter: ({ x, y }) => stage.perch.scatter(x, y),
    greet: (visitor) => {
      const guest = stage.perch.guests[visitor];
      stage.perch.greet(visitor);
      return guest ? { x: guest.x, y: guest.y } : null;
    },
    catchFeather: () => {
      stage.feather.catch();
      stage.ripple(stage.feather.x, stage.feather.y, 0.7);
    },
    skip: () => stage.skip(),
    setTest: (test) => stage.setTest(test),
    play: (what) => stage.play(what),
    stats: () => stage.stats(),
    setPaused: (paused) => stage.setPaused(paused),
    dispose: () => stage.dispose(),
  };
};

declare global {
  interface Window {
    createSky?: CreateSky;
  }
}
window.createSky = createSky;
