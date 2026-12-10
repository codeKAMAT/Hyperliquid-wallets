/** Marks the current page's link for screen readers (react-native-web passes aria-current through). */
export const ariaCurrent = (on: boolean) => (on ? ({ 'aria-current': 'page' } as object) : null);
