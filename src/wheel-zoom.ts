import { useEffect, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

type ZoomWheel = Pick<WheelEvent, 'ctrlKey' | 'metaKey' | 'deltaY' | 'deltaMode'>;
export function wheelZoomValue(value: number, event: ZoomWheel, min: number, max: number, viewportHeight = 800) {
    if ((!event.ctrlKey && !event.metaKey) || !Number.isFinite(event.deltaY) || !event.deltaY) return null;
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewportHeight : 1);
    const factor = Math.exp(-Math.max(-120, Math.min(120, pixels)) * .002);
    return Math.max(min, Math.min(max, value * factor));
}

/** A local, non-passive listener prevents browser zoom only over this preview. */
export function useWheelZoom<T extends HTMLElement>(ref: RefObject<T | null>, value: number, onChange: (value: number) => void, min: number, max: number, enabled = true) {
    const current = useRef({ value, onChange, min, max });
    current.current = { value, onChange, min, max };
    const anchor = useRef<{ page: HTMLElement; x: number; y: number; clientX: number; clientY: number } | null>(null);
    useEffect(() => {
        const container = ref.current;
        if (!container || !enabled) return;
        let resetTimer: ReturnType<typeof setTimeout>;
        const wheel = (event: WheelEvent) => {
            const state = current.current;
            const next = wheelZoomValue(state.value, event, state.min, state.max, container.clientHeight);
            if (next === null) return;
            event.preventDefault();
            if (next === state.value) return;
            let page = event.target instanceof Element ? event.target.closest<HTMLElement>('.pdf-page') : null;
            if (!page || !container.contains(page)) {
                page = Array.from(container.querySelectorAll<HTMLElement>('.pdf-page')).reduce<HTMLElement | null>((nearest, candidate) => {
                    const distance = (el: HTMLElement) => { const bounds = el.getBoundingClientRect(); return Math.abs(Math.max(bounds.top, Math.min(bounds.bottom, event.clientY)) - event.clientY); };
                    return !nearest || distance(candidate) < distance(nearest) ? candidate : nearest;
                }, null);
            }
            if (page) {
                const bounds = page.getBoundingClientRect();
                anchor.current = { page, x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height, clientX: event.clientX, clientY: event.clientY };
            }
            container.classList.add('wheel-zooming');
            clearTimeout(resetTimer);
            resetTimer = setTimeout(() => container.classList.remove('wheel-zooming'), 180);
            current.current.value = next;
            state.onChange(next);
        };
        container.addEventListener('wheel', wheel, { passive: false });
        return () => { container.removeEventListener('wheel', wheel); clearTimeout(resetTimer); container.classList.remove('wheel-zooming'); anchor.current = null; };
    }, [ref, enabled]);
    useLayoutEffect(() => {
        const point = anchor.current, container = ref.current;
        anchor.current = null;
        if (!point?.page.isConnected || !container) return;
        const bounds = point.page.getBoundingClientRect();
        container.scrollLeft += bounds.left + point.x * bounds.width - point.clientX;
        container.scrollTop += bounds.top + point.y * bounds.height - point.clientY;
    }, [value, ref]);
}
