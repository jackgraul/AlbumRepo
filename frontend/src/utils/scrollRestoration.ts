import {useLayoutEffect} from "react";

interface ScrollPosition {
  windowTop: number;
  listTop: number;
  detailTop: number;
}

const scrollPositions = new Map<string, ScrollPosition>();

const emptyPosition = (): ScrollPosition => ({
  windowTop: 0,
  listTop: 0,
  detailTop: 0
});

export const getScrollPosition = (key: string): ScrollPosition =>
  scrollPositions.get(key) ?? emptyPosition();

export const saveScrollPosition = (
  key: string,
  update: Partial<ScrollPosition>
) => {
  scrollPositions.set(key, {
    ...getScrollPosition(key),
    ...update
  });
};

export const useWindowScrollRestoration = (key: string, enabled: boolean) => {
  useLayoutEffect(() => {
    const saveWindowPosition = () =>
      saveScrollPosition(key, {windowTop: window.scrollY});

    window.addEventListener("scroll", saveWindowPosition, {passive: true});
    return () => window.removeEventListener("scroll", saveWindowPosition);
  }, [key]);

  useLayoutEffect(() => {
    if (enabled) {
      window.scrollTo(0, getScrollPosition(key).windowTop);
    }
  }, [key, enabled]);
};
