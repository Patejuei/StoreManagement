import { useSyncExternalStore } from 'react';

const MOBILE_BREAKPOINT = 768;
const DESKTOP_LG_BREAKPOINT = 1024;

function createMediaStore(query: string, defaultServer = false) {
    const mql =
        typeof window === 'undefined' ? undefined : window.matchMedia(query);

    const subscribe = (callback: (event: MediaQueryListEvent) => void) => {
        if (!mql) {
            return () => {};
        }

        mql.addEventListener('change', callback);

        return () => {
            mql.removeEventListener('change', callback);
        };
    };

    const getSnapshot = () => mql?.matches ?? defaultServer;
    const getServerSnapshot = () => defaultServer;

    return { subscribe, getSnapshot, getServerSnapshot };
}

const mobileStore = createMediaStore(
    `(max-width: ${MOBILE_BREAKPOINT - 1}px)`,
    false,
);
const desktopLgStore = createMediaStore(
    `(min-width: ${DESKTOP_LG_BREAKPOINT}px)`,
    true,
);

export function useIsMobile(): boolean {
    return useSyncExternalStore(
        mobileStore.subscribe,
        mobileStore.getSnapshot,
        mobileStore.getServerSnapshot,
    );
}

export function useIsDesktopLg(): boolean {
    return useSyncExternalStore(
        desktopLgStore.subscribe,
        desktopLgStore.getSnapshot,
        desktopLgStore.getServerSnapshot,
    );
}
