import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Is the code of the page there? On a slow phone people see a form before it can work. A press on "Log in" in that
 * moment only opened the page again, empty. So the button waits for this.
 */
export const usePageReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
