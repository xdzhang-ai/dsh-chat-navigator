/**
 * dsh-chat-navigator — Client half.
 *
 * Two conversation-surface refinements for DeepSeek Harness:
 *
 *  1. An in-conversation find bar (Cmd/Ctrl+F) that searches the already
 *     rendered transcript, shows `current/total`, highlights the active hit
 *     strongly and every other hit weakly, and cycles with Enter / Shift+Enter.
 *
 *  2. A hover panel on the transcript's turn rail: moving the pointer onto the
 *     rail slides out the list of user questions for every turn (wheel-scroll),
 *     clicking a row jumps to that turn.
 *
 * Everything is plain DOM + one React overlay entry; no Harness client package
 * is imported and no Host code is required.
 */
window.__ModuleLoader__.load({
  id: 'dsh-chat-navigator',
  factory(require) {
    const React = require('react')
    const { useEffect, useRef, useSyncExternalStore } = React
    const h = React.createElement

    const NS = 'dsh-chat-navigator'
const BUILD_VERSION = '0.3.1'
  const MAX_MATCHES = 2000

    const EN = {
      'finder.label': 'Search conversation',
      'finder.placeholder': 'Search conversation',
      'finder.next': 'Next match',
      'finder.prev': 'Previous match',
      'finder.close': 'Close search',
      'finder.loading': 'Loading earlier turns',
      'panel.label': 'Conversation turns',
      'panel.empty': 'No messages yet',
      'panel.turn': 'Turn {turn}',
    }

    const ZH = {
      'finder.label': '搜索对话',
      'finder.placeholder': '搜索对话内容',
      'finder.next': '下一个',
      'finder.prev': '上一个',
      'finder.close': '关闭搜索',
      'finder.loading': '正在加载更早的对话',
      'panel.label': '历史轮次',
      'panel.empty': '暂无消息',
      'panel.turn': '第 {turn} 轮',
    }

    const CSS = `
      .cp-finder {
        position: fixed;
        -webkit-app-region: no-drag;
        z-index: 60;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: 2px;
        height: 40px;
        padding: 0 4px 0 12px;
        border-radius: 10px;
        background: var(--dsw-alias-button-floating-fill);
        border: 1px solid var(--dsw-alias-border-l2);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28);
        color: var(--dsw-alias-label-primary);
        pointer-events: auto;
        animation: cp-finder-in 0.14s ease-out both;
      }
      @keyframes cp-finder-in {
        from { opacity: 0; transform: translateY(-4px) scale(0.98); }
        to { opacity: 1; transform: none; }
      }
      .cp-finder-input {
        width: 208px;
        border: 0;
        outline: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        font-size: 13px;
        line-height: 20px;
        padding: 0 6px 0 0;
      }
      .cp-finder-input::placeholder {
        color: var(--dsw-alias-label-secondary);
      }
      .cp-finder-count {
        min-width: 46px;
        padding-right: 4px;
        text-align: right;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        color: var(--dsw-alias-label-secondary);
      }
      .cp-finder-count.is-empty {
        color: var(--dsw-alias-state-error-primary);
      }
      /* Rewind spinner: the finder has to pull the older pages in before it can
         land on the first turn, so show that the wait has a reason. */
      .cp-finder-busy {
        width: 12px;
        height: 12px;
        flex: none;
        margin-right: 2px;
        border-radius: 50%;
        border: 2px solid var(--dsw-alias-border-l2);
        border-top-color: var(--dsw-alias-label-primary);
        animation: cp-spin 0.8s linear infinite;
      }
      @keyframes cp-spin {
        to { transform: rotate(360deg); }
      }
      .cp-finder-divider {
        width: 1px;
        height: 18px;
        margin: 0 2px;
        background: var(--dsw-alias-border-l2);
      }
      .cp-icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        cursor: pointer;
      }
      .cp-icon-btn:hover {
        background: var(--dsw-alias-interactive-bg-hover);
        color: var(--dsw-alias-label-primary);
      }
      .cp-icon-btn:active {
        transform: scale(0.95);
      }
      .cp-icon-btn:focus-visible,
      .cp-panel-row:focus-visible {
        outline: 2px solid var(--dsw-alias-border-l2);
        outline-offset: 1px;
      }
      .cp-icon-btn[disabled] {
        opacity: 0.35;
        cursor: default;
      }
      /* A scoped window of native smooth scrolling: the host keeps writing the
         position, the browser animates the movement, and the host stays the
         only owner of the scroll state. */
      .cp-glide {
        scroll-behavior: smooth !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .cp-glide {
          scroll-behavior: auto !important;
        }
        .cp-finder-busy {
          animation: none;
          opacity: 0.6;
        }
      }

      .cp-panel {
        position: fixed;
        -webkit-app-region: no-drag;
        z-index: 55;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        width: 340px;
        padding: 6px 0;
        border-radius: 12px;
        background: var(--dsw-alias-button-floating-fill);
        border: 1px solid var(--dsw-alias-border-l2);
        box-shadow: 0 16px 44px rgba(0, 0, 0, 0.3);
        pointer-events: auto;
        overflow: hidden;
        opacity: 0;
        visibility: hidden;
        transform: translateX(8px) scale(0.98);
        transform-origin: 100% 50%;
        transition:
          opacity 0.16s ease,
          transform 0.18s cubic-bezier(0.22, 0.61, 0.36, 1),
          visibility 0s linear 0.16s;
      }
      .cp-panel::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        right: -12px;
        width: 12px;
      }
      /* Keep the shell's own turn rail on the right: it is drawn in the left
         gutter of the transcript frame, and the preview it opens must mirror
         to the other side so it never leaves the window. */
      [data-cp-rail-slot] {
        align-self: flex-end !important;
        left: auto !important;
        right: 0 !important;
      }
      [data-cp-rail] {
        left: auto !important;
        right: 12px !important;
      }
      [data-cp-rail] [role='tooltip'] {
        left: auto !important;
        right: calc(100% + 10px) !important;
      }
      [data-cp-rail] button::before {
        left: auto !important;
        right: 0 !important;
        transform-origin: 100% !important;
      }
      .cp-panel[data-side='left'] {
        transform: translateX(-8px) scale(0.98);
        transform-origin: 0% 50%;
      }
      .cp-panel[data-side='left']::after {
        right: auto;
        left: -12px;
      }
      .cp-panel[data-side='left'][data-open='true'] {
        transform: none;
      }
      .cp-panel[data-open='true'] {
        opacity: 1;
        visibility: visible;
        transform: none;
        transition:
          opacity 0.16s ease,
          transform 0.18s cubic-bezier(0.22, 0.61, 0.36, 1),
          visibility 0s linear 0s;
      }
      .cp-panel-scroll {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--dsw-alias-border-l2) transparent;
      }
      .cp-panel-scroll::-webkit-scrollbar {
        width: 6px;
      }
      .cp-panel-scroll::-webkit-scrollbar-thumb {
        background: var(--dsw-alias-border-l2);
        border-radius: 3px;
      }
      .cp-panel-row {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
        flex: none;
        width: 100%;
        padding: 6px 14px 6px 16px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font: inherit;
        font-size: 13px;
        line-height: 20px;
        text-align: right;
        cursor: pointer;
      }
      .cp-panel-row:hover {
        background: var(--dsw-alias-interactive-bg-hover);
        color: var(--dsw-alias-label-primary);
      }
      .cp-panel-row[data-unloaded] .cp-panel-text {
        opacity: 0.72;
      }
      .cp-panel-row.is-active {
        color: var(--dsw-alias-label-primary);
        font-weight: 500;
      }
      .cp-panel-mark {
        flex: none;
        position: relative;
        width: 26px;
        height: 12px;
        color: var(--dsw-alias-label-secondary);
      }
      .cp-panel-mark::after {
        content: '';
        position: absolute;
        right: 0;
        top: 6px;
        width: 10px;
        height: 1px;
        border-radius: 1px;
        background: currentColor;
        opacity: 0.75;
        transform-origin: right center;
        transition: transform 0.15s ease, opacity 0.15s ease;
      }
      .cp-panel-row:hover .cp-panel-mark::after {
        transform: scaleX(1.6);
        opacity: 1;
      }
      .cp-panel-row.is-active .cp-panel-mark {
        color: var(--dsw-alias-label-primary);
      }
      .cp-panel-row.is-active .cp-panel-mark::after {
        transform: scaleX(2.6);
        opacity: 1;
      }
      @media (prefers-reduced-motion: reduce) {
        .cp-panel-mark::after {
          transition: none;
        }
      }
      .cp-panel-text {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .cp-panel-empty {
        padding: 10px 14px;
        font-size: 12px;
        text-align: right;
        color: var(--dsw-alias-label-secondary);
      }
      [data-cp-rail][data-cp-open='true'] [role='tooltip'] {
        display: none !important;
      }
      /* A panel jump glides the transcript, and the host samples the rail's
         active turn while it runs: the native tick would race up and down
         before landing. Pin it on the destination for the whole ride. */
      [data-cp-rail][data-cp-travel] button[aria-current='true']::before {
        transform: translateY(-50%) scaleX(0.6) !important;
        background: var(--dsw-alias-border-l4) !important;
        opacity: 1 !important;
      }
      [data-cp-rail][data-cp-travel] button[data-cp-target]::before {
        transform: translateY(-50%) scaleX(1) !important;
        background: var(--dsw-alias-label-primary) !important;
        opacity: 1 !important;
      }
      ::highlight(cp-find-all) {
        background-color: rgba(255, 196, 0, 0.26);
        color: inherit;
      }
      ::highlight(cp-find-active) {
        background-color: rgba(255, 196, 0, 0.92);
        color: #16161a;
      }
      @media (prefers-reduced-motion: reduce) {
        .cp-finder,
        .cp-panel {
          animation: none !important;
          transition-duration: 0.001s !important;
        }
      }
    `

    /* ------------------------------------------------------------------ */
    /* tiny state store                                                    */
    /* ------------------------------------------------------------------ */

    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        get() {
          return value
        },
        set(next) {
          if (Object.is(next, value)) return
          value = next
          for (const listener of [...listeners]) listener()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
      }
    }

    function clamp(value, lo, hi) {
      return Math.max(lo, Math.min(hi, value))
    }

    /**
     * Read the host rail's own model through React's fiber props: the merged
     * item list (including turns only known from the session outline) and the
     * navigation callback that pages unloaded turns in. Read-only, and absent
     * on any React build without the fiber props this walks.
     */
    function railModelOf(nav) {
      if (!nav) return null
      const key = Object.keys(nav).find(
        (name) => name.startsWith('__reactFiber$') || name.startsWith('__reactInternalInstance$'),
      )
      if (!key) return null
      let fiber = nav[key]
      for (let depth = 0; fiber && depth < 16; depth += 1) {
        const props = fiber.memoizedProps
        if (props && Array.isArray(props.items) && typeof props.onNavigate === 'function') {
          return {
            items: props.items,
            onNavigate: props.onNavigate,
            activeTurn: typeof props.activeTurn === 'number' ? props.activeTurn : null,
          }
        }
        fiber = fiber.return
      }
      return null
    }

    function wrapIndex(index, length) {
      if (!length) return 0
      return ((index % length) + length) % length
    }

    function isApplePlatform() {
      const nav = window.navigator
      const platform = (nav.userAgentData && nav.userAgentData.platform) || nav.platform || ''
      return /mac|iphone|ipad/i.test(platform) || /mac os x/i.test(nav.userAgent || '')
    }

    function isInside(target, element) {
      return !!target && !!element && element.contains(target)
    }

    /* ------------------------------------------------------------------ */
    /* controller: owns DOM discovery, highlighting, panel binding         */
    /* ------------------------------------------------------------------ */

    class ChatPolishController {
      constructor({ t }) {
        this.t = t
        this.finder = createStore({
          open: false,
          query: '',
          active: 0,
          total: 0,
          capped: false,
          busy: false,
          nonce: 0,
          top: 64,
          right: 24,
        })
        this.panel = createStore({
          open: false,
          rows: [],
          activeTurn: null,
          top: 80,
          right: 24,
          maxHeight: 380,
        })
        this.ranges = []
        this.scope = null
        this.turnEls = new Map()
        this.rail = null
        this.hoverSources = new Set()
        this.scrollRaf = 0
        this.railHandlers = null
        this.listEl = null
        this.scanTimer = 0
        this.closeTimer = 0
        this.syncTimer = 0
        this.savedFocus = null
        this.disposed = false
        this.hookedPorts = new WeakSet()
        this.cpWrites = []
        this.cpGuards = []
        this.selfWriting = false
        this.hostWriteSince = 0
        this.panelPin = null
      }

      /* -------------------------------------------------------------- */
      /* lifecycle                                                       */
      /* -------------------------------------------------------------- */

      start() {
        this.onKeyDown = (event) => {
          if (event.isComposing || event.keyCode === 229) return
          const mod = isApplePlatform() ? event.metaKey : event.ctrlKey
          const key = (event.key || '').toLowerCase()
          if (mod && key === 'f' && !event.altKey) {
            event.preventDefault()
            event.stopPropagation()
            this.openFinder()
            return
          }
          if (event.key === 'Escape' && this.finder.get().open) {
            event.preventDefault()
            event.stopPropagation()
            this.closeFinder()
          }
        }
        document.addEventListener('keydown', this.onKeyDown, true)

        this.onResize = () => {
          if (this.finder.get().open) this.repositionFinder()
          if (this.panel.get().open) this.refreshPanel()
        }
        window.addEventListener('resize', this.onResize)

        this.onScroll = () => {
          if (!this.panel.get().open || this.scrollRaf) return
          this.scrollRaf = window.requestAnimationFrame(() => {
            this.scrollRaf = 0
            if (this.disposed || !this.panel.get().open) return
            if (this.isHovering()) {
              this.panel.set({ ...this.panel.get(), ...this.panelGeometry() })
              return
            }
            this.refreshPanel()
          })
        }
        window.addEventListener('scroll', this.onScroll, { capture: true, passive: true })

        // Any deliberate gesture means the reader owns the viewport: the arrival
        // watchdog must never fight them for it.
        // The reader owning the viewport is what the arrival guard yields to.
        // Pressing our own find bar buttons is navigation, not reading, so it
        // must not silence the guard for the next second.
        this.onGesture = (event) => {
          // Our own reader-intent announcement is synthetic; it must not count
          // as the reader taking the viewport back.
          if (!event.isTrusted) return
          const node = event.target instanceof Element ? event.target : null
          if (node && node.closest('.cp-finder, .cp-panel')) return
          // A real reader gesture ends a rewind: they took the page back.
          this.cancelRewind()
          // And it takes the rail tick back from a jump the user interrupted.
          this.unpinRailJump()
          // The panel keeps the navigated turn highlighted only until the reader
          // takes the viewport back themselves.
          this.panelPin = null
          this.gestureAt = window.performance.now()
        }
        for (const type of ['wheel', 'pointerdown', 'touchstart']) {
          window.addEventListener(type, this.onGesture, { capture: true, passive: true })
        }
        // Keyboard scrolling also means the reader owns the viewport; typing in
        // the find bar (Enter, Escape) must not count.
        this.onScrollKey = (event) => {
          if (!/^(PageUp|PageDown|ArrowUp|ArrowDown|Home|End| )$/.test(event.key)) return
          this.panelPin = null
          this.unpinRailJump()
          this.gestureAt = window.performance.now()
        }
        window.addEventListener('keydown', this.onScrollKey, true)

        this.observer = new MutationObserver(() => this.scheduleSync())
        // Attribute changes matter too: expanding a folded process block only
        // removes `data-turn-process-hidden`, and the find pool must follow.
        this.observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['hidden', 'aria-hidden', 'data-turn-process-hidden'],
        })

        this.attachRail()
        this.syncTimer = window.setTimeout(() => this.sync(), 300)
      }

      dispose() {
        if (this.disposed) return
        this.disposed = true
        document.removeEventListener('keydown', this.onKeyDown, true)
        window.removeEventListener('resize', this.onResize)
        window.removeEventListener('scroll', this.onScroll, true)
        if (this.onGesture) {
          for (const type of ['wheel', 'pointerdown', 'touchstart']) {
            window.removeEventListener(type, this.onGesture, true)
          }
        }
        if (this.onScrollKey) window.removeEventListener('keydown', this.onScrollKey, true)
        if (this.scrollRaf) window.cancelAnimationFrame(this.scrollRaf)
        if (this.observer) this.observer.disconnect()
        clearTimeout(this.scanTimer)
        clearTimeout(this.closeTimer)
        clearTimeout(this.syncTimer)
        clearTimeout(this.idleScanTimer)
        clearTimeout(this.rewindTimer)
        clearTimeout(this.scrollGuard)
        this.unpinRailJump()
        this.detachRail()
        this.clearHighlights()
      }

      /* -------------------------------------------------------------- */
      /* transcript discovery                                            */
      /* -------------------------------------------------------------- */

      getScope() {
        if (this.scope && this.scope.isConnected) return this.scope
        this.scope = document.querySelector('[data-chat-flow]')
        return this.scope
      }

      findRail(scope) {
        if (!scope) return null
        const rect = scope.getBoundingClientRect()
        let best = null
        let bestOverlap = 0
        for (const nav of document.querySelectorAll('nav')) {
          if (!nav.querySelector('button[data-index]')) continue
          const box = nav.getBoundingClientRect()
          if (box.width <= 0 || box.height <= 0) continue
          const overlap = Math.min(box.bottom, rect.bottom) - Math.max(box.top, rect.top)
          if (overlap <= 0) continue
          // The rail sits beside the transcript, never inside it. Newer shells
          // draw it in the left gutter, older ones on the right; both count.
          const beside = box.right <= rect.left + 24 || box.left >= rect.right - 24
          if (!beside) continue
          if (overlap > bestOverlap) {
            best = nav
            bestOverlap = overlap
          }
        }
        return best
      }

      scheduleSync() {
        clearTimeout(this.syncTimer)
        this.syncTimer = window.setTimeout(() => this.sync(), 220)
      }

      sync() {
        if (this.disposed) return
        this.attachRail()
        // The shell can re-render the gutter around the rail; keep the marker
        // that pins the rail to the right side of the frame.
        if (this.railSlot && !this.railSlot.hasAttribute('data-cp-rail-slot')) {
          this.railSlot.setAttribute('data-cp-rail-slot', '')
        }
        const finder = this.finder.get()
        if (finder.open && finder.query) {
          // Streaming mutates the transcript many times a second; a full walk on
          // every batch makes Enter and wheel scrolling stutter. Rebuild the
          // match pool only when the page has been quiet, and only while no
          // scroll animation is running.
          if (window.performance.now() - this.lastScanAt > 420) this.scheduleScanIdle()
        }
        if (this.panel.get().open) this.refreshPanel()
      }

      scheduleScanIdle() {
        clearTimeout(this.idleScanTimer)
        const run = () => {
          this.idleScanTimer = 0
          if (this.disposed) return
          // Defer while an animation owns the viewport instead of dropping the
          // update: a dropped scan left expanded process blocks unsearchable.
          if (this.scrolling) {
            this.idleScanTimer = window.setTimeout(run, 200)
            return
          }
          if (window.performance.now() - this.lastScanAt < 400) {
            this.idleScanTimer = window.setTimeout(run, 160)
            return
          }
          const finder = this.finder.get()
          if (!finder.open || !finder.query) return
          this.scan(finder.query, false, this.rewinding ? 0 : this.activeIdentity() ?? finder.active)
        }
        this.idleScanTimer = window.setTimeout(run, 220)
      }

      /* -------------------------------------------------------------- */
      /* find bar                                                        */
      /* -------------------------------------------------------------- */

      openFinder() {
        const current = this.finder.get()
        if (current.open) {
          this.finder.set({ ...current, nonce: current.nonce + 1 })
          return
        }
        this.savedFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
        let initial = current.query
        const selection = window.getSelection()
        const picked = selection && !selection.isCollapsed ? String(selection).replace(/\s+/g, ' ').trim() : ''
        if (picked.length > 0 && picked.length <= 96) initial = picked
        this.finder.set({
          ...current,
          open: true,
          query: initial,
          active: 0,
          total: 0,
          capped: false,
          nonce: current.nonce + 1,
        })
        this.repositionFinder()
        this.scan(initial, true)
      }

      closeFinder() {
        this.cancelRewind()
        this.clearHighlights()
        this.ranges = []
        this.finder.set({
          ...this.finder.get(),
          open: false,
          active: 0,
          total: 0,
          capped: false,
        })
        const focus = this.savedFocus
        this.savedFocus = null
        if (focus && focus.isConnected) {
          try {
            focus.focus({ preventScroll: true })
          } catch {
            /* ignore */
          }
        }
      }

      setQuery(query) {
        this.cancelRewind()
        this.finder.set({ ...this.finder.get(), query, active: 0 })
        clearTimeout(this.scanTimer)
        this.scanTimer = window.setTimeout(() => this.scan(query, true), 90)
      }

      scrollport() {
        const scope = this.getScope()
        const marked = scope ? scope.closest('[data-conversation-scroll]') : null
        if (marked) return marked
        if (!scope) return document.scrollingElement || document.documentElement
        return this.nearestScrollable(scope)
      }

      nearestScrollable(node) {
        let element = node instanceof Element ? node : node && node.parentElement
        for (; element; element = element.parentElement) {
          if (!(element instanceof HTMLElement)) continue
          const overflow = getComputedStyle(element).overflowY
          if (!/(auto|scroll|overlay)/.test(overflow)) continue
          if (element.scrollHeight <= element.clientHeight + 2) continue
          return element
        }
        return document.scrollingElement || document.documentElement
      }

      /**
       * The band of `port` that actually shows transcript: below the find bar and
       * above the sticky composer, which lives inside the host scrollport.
       */
      bandFor(port) {
        const isDocument = port === document.scrollingElement
        const box = port ? port.getBoundingClientRect() : { top: 0, bottom: window.innerHeight }
        const top = (isDocument ? 0 : box.top) + (this.finder.get().open ? 52 : 16)
        let bottom = (isDocument ? window.innerHeight : box.bottom) - 16
        const scope = this.getScope()
        const scrollport = scope ? scope.closest('[data-conversation-scroll]') : null
        const seat = (scrollport || document).querySelector('[data-composer-seat]')
        if (seat && (!scrollport || scrollport.contains(seat))) {
          const seatTop = seat.getBoundingClientRect().top
          if (seatTop > top + 80) bottom = Math.min(bottom, seatTop - 12)
        }
        return { top, bottom }
      }

      safeTop() {
        return this.bandFor(this.scrollport()).top
      }

      safeBottom() {
        return this.bandFor(this.scrollport()).bottom
      }

      /**
       * Non-scrollable `overflow: hidden/clip` boxes enclosing `element`, up to
       * the scrollport. Text inside a collapsed (max-height) block is still laid
       * out, so `checkVisibility` says yes while the match is clipped and
       * unreachable; such matches used to inflate the counter. Results are
       * cached per element so a scan pays for each ancestor once, not per match.
       */
      clipsFor(element, port, cache) {
        let cursor = element
        const chain = []
        while (cursor && cursor !== port && !cache.has(cursor)) {
          chain.push(cursor)
          cursor = cursor.parentElement
        }
        let boxes = cursor && cache.has(cursor) ? cache.get(cursor) : []
        for (let index = chain.length - 1; index >= 0; index -= 1) {
          const node = chain[index]
          const style = window.getComputedStyle(node)
          const clipX = /(hidden|clip)/.test(style.overflowX)
          const clipY = /(hidden|clip)/.test(style.overflowY)
          let next = boxes
          // `overflow: hidden/clip` cannot be scrolled by the reader, so it is
          // always a clipping box: that is exactly the collapsed-block case.
          if (clipX || clipY) next = boxes.concat([{ rect: node.getBoundingClientRect(), x: clipX, y: clipY }])
          cache.set(node, next)
          boxes = next
        }
        return boxes
      }

      clippedOut(rect, boxes) {
        for (const box of boxes) {
          if (box.y && (rect.bottom < box.rect.top + 1 || rect.top > box.rect.bottom - 1)) return true
          if (box.x && (rect.right < box.rect.left + 1 || rect.left > box.rect.right - 1)) return true
        }
        return false
      }

      isVisible(element) {
        if (typeof element.checkVisibility === 'function') {
          try {
            return element.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true, contentVisibilityAuto: true })
          } catch {
            /* fall back to a rect probe */
          }
        }
        return element.getClientRects().length > 0
      }

      pickInitialIndex(ranges) {
        const top = this.safeTop()
        for (let index = 0; index < ranges.length; index += 1) {
          if (ranges[index].getBoundingClientRect().bottom > top + 1) return index
        }
        return 0
      }

      next(step) {
        // While a rewind is pulling the older pages in, keep the steps and
        // replay them once the conversation is whole: fighting the loading
        // pages would leave the highlight stranded off screen.
        if (this.rewinding) {
          this.rewindPending = (this.rewindPending || 0) + step
          return
        }
        this.cancelRewind()
        // The finder takes the highlight over from a panel jump.
        this.panelPin = null
        // Resolve where we are by identity, not by index: a page loaded above us
        // inserts matches at the front, so the old index would point somewhere
        // else and the next Enter would restart from the wrong place.
        const identity = this.activeIdentity()
        const live0 = this.poolLive()
        if (!live0 || identity === null) this.rescanKeepingActive(identity)
        const finder = this.finder.get()
        const length = this.ranges.length
        if (!length) return
        const exact = this.indexOfIdentity(identity)
        const from = exact >= 0 ? exact : clamp(finder.active, 0, length - 1)
        const active = wrapIndex(from + step, length)
        this.finder.set({ ...finder, active })
        this.applyHighlights(active)
        // Wrapping past the last match must go back to the first TURN, not to
        // whatever the mounted window happens to hold: the host keeps only a
        // window of the conversation, so that first match sits in the middle.
        if (step > 0 && from === length - 1 && this.earlierButton()) {
          this.rewindToStart()
          return
        }
        this.scrollToActive(active)
      }

      /** The host's "load earlier" control, while older turns still exist. */
      earlierButton() {
        const scope = this.getScope()
        const edge = scope ? scope.querySelector('[data-chat-history]') : null
        const button = edge ? edge.querySelector('button') : null
        return button && button.isConnected && !button.disabled ? button : null
      }

      cancelRewind() {
        this.rewindPending = 0
        if (this.finder.get().busy) this.finder.set({ ...this.finder.get(), busy: false })
        if (!this.rewinding) return
        this.rewinding = false
        this.rewindToken = (this.rewindToken || 0) + 1
        window.clearTimeout(this.rewindTimer)
        window.clearTimeout(this.rewindSettle)
      }

      /**
       * Pull the whole conversation in before landing on the first match.
       *
       * The finder pool only covers mounted rows, so right after a wrap the
       * "first" match is really the first one in the tail window — a middle
       * turn. Click the host's load-earlier edge until it stops producing
       * rows, then rescan and land on the earliest match that now exists.
       */
      rewindToStart() {
        this.cancelRewind()
        const query = this.finder.get().query
        if (!query || !this.getScope()) return
        const token = (this.rewindToken = (this.rewindToken || 0) + 1)
        this.rewinding = true
        this.finder.set({ ...this.finder.get(), busy: true })
        const deadline = Date.now() + 8000
        const measure = () => {
          const live = this.getScope()
          const port = this.scrollport()
          return `${live ? live.querySelectorAll('[data-chat-turn]').length : 0}:${port ? port.scrollHeight : 0}`
        }
        let last = measure()
        let stalls = 0
        const finish = () => {
          if (this.disposed || token !== this.rewindToken) return
          this.rewinding = false
          this.finder.set({ ...this.finder.get(), busy: false })
          const pending = this.rewindPending || 0
          this.rewindPending = 0
          const finder = this.finder.get()
          if (!finder.open || finder.query !== query) return
          this.scan(finder.query, false, 0)
          this.scrollToActive(0)
          if (pending) {
            this.rewindSettle = window.setTimeout(() => {
              if (this.disposed || this.rewinding) return
              this.next(pending > 0 ? 1 : -1)
            }, 220)
          }
        }
        const tick = () => {
          if (this.disposed || token !== this.rewindToken) return
          const finder = this.finder.get()
          if (!finder.open || finder.query !== query) {
            this.cancelRewind()
            return
          }
          const button = this.earlierButton()
          if (!button || Date.now() > deadline) {
            finish()
            return
          }
          const current = measure()
          if (current === last) stalls += 1
          else {
            last = current
            stalls = 0
          }
          // Two quiet ticks: the host either has no more pages or is behind.
          if (stalls >= 2) {
            finish()
            return
          }
          button.click()
          this.rewindTimer = window.setTimeout(tick, 260)
        }
        tick()
      }

      /** What the user is standing on right now, independent of its index. */
      activeIdentity() {
        const finder = this.finder.get()
        const range = this.ranges[clamp(finder.active, 0, this.ranges.length - 1)]
        if (!range || range.startContainer.nodeType !== 3 || !range.startContainer.isConnected) return null
        const turn = this.hitTurns ? this.hitTurns[clamp(finder.active, 0, this.hitTurns.length - 1)] : null
        return { node: range.startContainer, start: range.startOffset, end: range.endOffset, turn }
      }

      /** Index of that identity in the current pool; falls back to its row. */
      indexOfIdentity(identity) {
        if (!identity) return -1
        const exact = this.ranges.findIndex(
          (range) => range.startContainer === identity.node && range.startOffset === identity.start && range.endOffset === identity.end,
        )
        if (exact >= 0) return exact
        if (identity.turn === null || identity.turn === undefined || !this.hitTurns) return -1
        const inRow = []
        for (let i = 0; i < this.hitTurns.length; i += 1) {
          if (this.hitTurns[i] === identity.turn) inRow.push(i)
        }
        if (!inRow.length) return -1
        // The row survived but its text nodes were rebuilt: stand on the hit of
        // that row nearest to where the reader was, never on a distant one.
        const current = clamp(this.finder.get().active, 0, this.ranges.length - 1)
        return inRow.reduce((best, i) => (Math.abs(i - current) < Math.abs(best - current) ? i : best), inRow[0])
      }

      /**
       * Darwin keeps the conversation header as a window drag region; mouse
       * events over it never reach the DOM, so the bar must sit below it.
       */
      dragRegionBottom(right) {
        const edge = window.innerWidth - right
        let bottom = 0
        document.querySelectorAll('[data-window-drag]').forEach((node) => {
          const rect = node.getBoundingClientRect()
          if (!rect.height || rect.top > 260) return
          if (rect.right < window.innerWidth * 0.45 || rect.left > edge + 40) return
          bottom = Math.max(bottom, rect.bottom)
        })
        return bottom
      }

      repositionFinder() {
        const scope = this.getScope()
        let top = 12
        let right = 24
        if (scope) {
          // Sit just left of the turn rail so the bar never covers its marks.
          const rail = this.rail || this.findRail(scope)
          const railRect = rail ? rail.getBoundingClientRect() : null
          const scopeRect = scope.getBoundingClientRect()
          // Keep the bar clear of the marks on whichever side the rail is.
          const anchor = railRect && railRect.left >= scopeRect.left ? railRect.left : scopeRect.right
          right = Math.max(12, Math.round(window.innerWidth - anchor + 10))
        }
        const clear = this.dragRegionBottom(right)
        top = clamp(Math.round((clear > 0 ? clear : (scope ? scope.getBoundingClientRect().top : 12)) + 8), 8, window.innerHeight - 56)
        this.finder.set({ ...this.finder.get(), top, right })
      }

      /**
       * Rebuild the match pool without moving the viewport, keeping the active
       * index when it still exists.
       */
      rescanKeepingActive(identity = this.activeIdentity()) {
        const finder = this.finder.get()
        if (!finder.open || !finder.query) return
        this.scan(finder.query, false, identity ?? finder.active)
      }

      /** False once streaming or a re-render replaced the nodes the pool points into. */
      poolLive() {
        const ranges = this.ranges
        if (!ranges.length) return true
        const active = clamp(this.finder.get().active, 0, ranges.length - 1)
        // A range whose boundary points were removed collapses onto an element
        // (text nodes have nodeType 3), so that is the reliable staleness mark.
        const live = (range) =>
          range === undefined || (range.startContainer.nodeType === 3 && range.startContainer.isConnected)
        return [ranges[0], ranges[ranges.length - 1], ranges[active]].every(live)
      }

      scan(query, preferVisible, keepActive) {
        const scope = this.getScope()
        const needle = String(query || '')
        if (!scope || !needle) {
          this.ranges = []
          this.clearHighlights()
          this.finder.set({ ...this.finder.get(), total: 0, active: 0, capped: false })
          return
        }
        this.lastScanAt = window.performance.now()
        this.clipCache = new Map()
        const lowerNeedle = needle.toLowerCase()
        const ranges = []
        const rowTurns = []
        let total = 0
        const port = this.scrollport()
        const portRect = port.getBoundingClientRect()
        const contentLeft = portRect.left - port.scrollLeft
        const contentTop = portRect.top - port.scrollTop
        const contentRight = contentLeft + port.scrollWidth
        const contentBottom = contentTop + port.scrollHeight
        const insideContent = (rect) => rect.right > contentLeft - 1 && rect.left < contentRight + 1 && rect.bottom > contentTop - 1 && rect.top < contentBottom + 1
        const rows = scope.querySelectorAll('[data-chat-flow-kind]')
        for (const row of rows) {
          const haystack = row.textContent
          if (!haystack || haystack.toLowerCase().indexOf(lowerNeedle) === -1) continue
          const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
              const text = node.nodeValue
              if (!text || !text.trim()) return NodeFilter.FILTER_REJECT
              const parent = node.parentElement
              if (!parent) return NodeFilter.FILTER_REJECT
              if (
                parent.closest(
                  '[hidden], [aria-hidden="true"], script, style, noscript, .cp-panel, .cp-finder, [data-turn-process-hidden]',
                )
              ) {
                return NodeFilter.FILTER_REJECT
              }
              return NodeFilter.FILTER_ACCEPT
            },
          })
          const rowRanges = []
          const rowTurn = row.getAttribute('data-chat-turn')
          let node = walker.nextNode()
          while (node) {
            const text = node.nodeValue
            const lower = text.toLowerCase()
            let from = 0
            for (;;) {
              const at = lower.indexOf(lowerNeedle, from)
              if (at === -1) break
              const range = document.createRange()
              range.setStart(node, at)
              range.setEnd(node, at + needle.length)
              rowRanges.push(range)
              from = at + Math.max(1, needle.length)
            }
            node = walker.nextNode()
          }
          if (!rowRanges.length) continue
          for (const range of rowRanges) {
            const parent = range.startContainer.parentElement
            if (!parent || !this.isVisible(parent)) continue
            const rect = range.getBoundingClientRect()
            if (!rect || (!rect.width && !rect.height)) continue
            if (!insideContent(rect)) continue
            if (this.clippedOut(rect, this.clipsFor(parent, port, this.clipCache))) continue
            total += 1
            if (ranges.length < MAX_MATCHES) {
              ranges.push(range)
              rowTurns.push(rowTurn)
            }
          }
        }
        this.ranges = ranges
        this.hitTurns = rowTurns
        const finder = this.finder.get()
        const savedIdentity = keepActive && typeof keepActive === 'object' ? keepActive : null
        let active = 0
        if (ranges.length) {
          if (preferVisible) active = this.pickInitialIndex(ranges)
          else if (savedIdentity) {
            this.hitTurns = rowTurns.slice(0, ranges.length)
            const found = this.indexOfIdentity(savedIdentity)
            active = found >= 0 ? found : clamp(typeof keepActive === 'number' ? keepActive : finder.active, 0, ranges.length - 1)
          } else active = clamp(keepActive ?? finder.active, 0, ranges.length - 1)
        }
        this.finder.set({
          ...finder,
          total: Math.min(total, MAX_MATCHES),
          active,
          capped: total > MAX_MATCHES,
        })
        this.applyHighlights(active, true)
        if (preferVisible && ranges.length) this.scrollToActive(active)
      }

      applyHighlights(active, rebuildAll = false) {
        const css = window.CSS
        if (!css || !css.highlights || typeof window.Highlight !== 'function') return
        try {
          if (!this.ranges.length) {
            css.highlights.delete('cp-find-all')
            css.highlights.delete('cp-find-active')
            this.highlightedPool = null
        this.clipCache = new Map()
            return
          }
          if (rebuildAll || this.highlightedPool !== this.ranges) {
            css.highlights.set('cp-find-all', new window.Highlight(...this.ranges))
            this.highlightedPool = this.ranges
          }
          const range = this.ranges[active]
          if (range) css.highlights.set('cp-find-active', new window.Highlight(range))
          else css.highlights.delete('cp-find-active')
        } catch {
          /* ignore */
        }
      }

      clearHighlights() {
        const css = window.CSS
        if (!css || !css.highlights) return
        try {
          css.highlights.delete('cp-find-all')
          css.highlights.delete('cp-find-active')
        } catch {
          /* ignore */
        }
      }

      scrollToActive(active) {
        const query = this.finder.get().query
        window.requestAnimationFrame(() => {
          if (this.disposed) return
          const finder = this.finder.get()
          if (finder.query !== query || finder.active !== active) return
          let range = this.ranges[active]
          if (!range || !range.startContainer.isConnected || !range.endContainer.isConnected) {
            this.rescanKeepingActive()
            range = this.ranges[this.finder.get().active]
          }
          if (!range || !range.startContainer.isConnected) {
            const turn = this.hitTurns && this.hitTurns[this.finder.get().active]
            const element = turn ? this.rowOf(turn) : null
            if (element && element.isConnected) this.ensureVisible(element, null)
            return
          }
          const row = range.startContainer.parentElement
          this.ensureVisible(range, row ? row.closest('[data-chat-flow-kind]') || row : null)
        })
      }

      /** The host's own rail mark for a turn, used when the fiber is not readable. */
      railButtonFor(turn) {
        const scope = this.getScope()
        const rail = this.rail || (scope ? this.findRail(scope) : null)
        if (!rail) return null
        const buttons = rail.querySelectorAll('button[data-index]')
        for (const button of buttons) {
          const label = button.getAttribute('aria-label') || ''
          const digits = label.match(/(\d+)/)
          if (digits && Number(digits[1]) === turn) return button
        }
        return null
      }

      /**
       * A turn known only from the outline cannot be scrolled to until the host
       * has rendered it. Keep checking for a while: if the host lands
       * elsewhere, or never lands, finish the jump ourselves.
       */
      retryLanding(turn) {
        window.clearTimeout(this.landRetry)
        const port = this.scrollport()
        const started = Date.now()
        let tries = 0
        let lastTop = port ? port.scrollTop : null
        let quiet = 0
        const tick = () => {
          if (this.disposed) return
          const element = this.rowOf(turn)
          const rect = element && element.isConnected ? element.getBoundingClientRect() : null
          if (rect && rect.height > 0) {
            const band = this.bandFor(this.scrollport())
            if (rect.top >= band.top - 4 && rect.top <= band.top + 40) {
              // The host has landed: the native tick is now the truth again.
              this.unpinRailJump()
              return
            }
            // The host's rail navigation rides a smooth scroll for up to a
            // second and a half. Writing `scrollTop` while it runs makes the
            // browser re-ease from the current offset, which reads as a hitch
            // mid-ride, so only judge the landing after two quiet beats.
            const top = port ? port.scrollTop : 0
            if (lastTop !== null && Math.abs(top - lastTop) > 0.5) quiet = 0
            else quiet += 1
            lastTop = top
            if (quiet >= 2) {
              tries += 1
              if (tries >= 2) {
                this.ensureVisible(element, null, 'top')
                return
              }
            }
          } else {
            tries += 1
            if (tries >= 10) return
          }
          if (Date.now() - started > 6000) return
          this.landRetry = window.setTimeout(tick, 200)
        }
        this.landRetry = window.setTimeout(tick, 240)
      }

      /**
       * Every element that could scroll `node` into view, most specific first:
       * the host's marked scrollport, then any scrolling ancestor, then the
       * document. The find bar and the turn panel must follow whichever one
       * actually moves the transcript.
       */
      scrollCandidates(node) {
        const list = []
        const scope = this.getScope()
        const marked = scope ? scope.closest('[data-conversation-scroll]') : null
        if (marked && marked.contains(node)) list.push(marked)
        let element = node instanceof Element ? node : node && node.parentElement
        for (; element; element = element.parentElement) {
          if (!(element instanceof HTMLElement) || list.includes(element)) continue
          const overflow = getComputedStyle(element).overflowY
          if (!/(auto|scroll|overlay)/.test(overflow)) continue
          if (element.scrollHeight <= element.clientHeight + 2) continue
          list.push(element)
        }
        const root = document.scrollingElement || document.documentElement
        if (!list.includes(root)) list.push(root)
        return list
      }

      /**
       * Drive `scrollTop` ourselves, easing toward the live delta every frame.
       * A single smooth `scrollBy` is not enough here: streaming replies and
       * scroll anchoring move the target while the animation runs, and the
       * host may pin the transcript back to the tail.
       */


      /**
       * Keep `target` (Range or Element) inside the visible band of whichever
       * ancestor really scrolls it. Falls through candidates when one of them
       * cannot move.
       */
      /**
       * Let the browser animate the next scroller write for a short window.
       * The host still owns the value: it writes, the browser smooths, and the
       * host's scroll listener updates the rail as usual.
       */
      glide(port) {
        if (!port) return
        const element = port === (document.scrollingElement || document.documentElement) ? document.documentElement : port
        element.classList.add('cp-glide')
        window.clearTimeout(this.glideTimer)
        this.glideTimer = window.setTimeout(() => element.classList.remove('cp-glide'), 900)
      }

      /** The host transcript's scrollport, the one that holds its paging anchor. */
      hostedPort(port) {
        return port instanceof HTMLElement && port.hasAttribute('data-conversation-scroll') ? port : null
      }

      /**
       * Announce a reader move on the host transcript before we scroll it.
       *
       * After it pages in earlier turns the host keeps the loaded anchor and
       * re-applies that offset on its next content commit. It only releases
       * the anchor when its own `wheel` intent listener fires, so a bare
       * scrolling write is written back a few milliseconds later — the count
       * moves on while the page stays where it is. A zero-delta wheel is the
       * same intent the reader would produce by hand.
       */
      releaseAnchor(port) {
        const hosted = this.hostedPort(port)
        if (!hosted || typeof WheelEvent !== 'function') return
        hosted.dispatchEvent(new WheelEvent('wheel', { deltaX: 0, deltaY: 0, bubbles: true, cancelable: true }))
      }

      /**
       * Hold the active match inside the band until the transcript settles.
       *
       * The host keeps moving the viewport after we land: it restores a paging
       * anchor, it inserts the earlier turns that paging just loaded (which
       * shifts every rect below the insertion point), and it trims the mounted
       * window. Re-read the live range on every tick instead of trusting the
       * offset we wrote, and re-assert only while the match is really out of
       * sight. A real reader gesture ends the guard immediately; so does
       * closing the find bar or a new navigation.
       */
      guardLanding(port, align) {
        const hosted = this.hostedPort(port)
        if (!hosted) return
        const token = (this.landToken = (this.landToken || 0) + 1)
        const startedAt = window.performance.now()
        const deadline = startedAt + 4000
        let quiet = 0
        let lastRescan = 0
        const tick = () => {
          if (this.disposed || token !== this.landToken) return
          if (!this.finder.get().open) return
          // A reader gesture at any point in the last second owns the viewport.
          if (this.gestureAt && window.performance.now() - this.gestureAt < 900) return
          if (window.performance.now() > deadline) return
          // Let our own smooth landing finish; correcting mid-animation would
          // read a rect that is still travelling and cut the glide short.
          if (Date.now() - (this.glideAt || 0) < 520) {
            this.landTimer = window.setTimeout(tick, 200)
            return
          }
          let range = this.ranges[this.finder.get().active]
          let node = range && range.startContainer
          if (!node || !node.isConnected) {
            // Paging can replace the rows holding the match: find it again.
            if (window.performance.now() - lastRescan > 400) {
              lastRescan = window.performance.now()
              this.rescanKeepingActive()
            }
            range = this.ranges[this.finder.get().active]
            node = range && range.startContainer
            if (!node || !node.isConnected) {
              this.landTimer = window.setTimeout(tick, 240)
              return
            }
          }
          const rect = range.getBoundingClientRect()
          if (!rect || (!rect.width && !rect.height)) {
            this.landTimer = window.setTimeout(tick, 240)
            return
          }
          const band = this.bandFor(hosted)
          let delta = 0
          if (align === 'top') {
            if (rect.top < band.top - 12) delta = rect.top - (band.top + 8)
          } else if (rect.top < band.top - 12) {
            delta = rect.top - (band.top + 8)
          } else if (rect.bottom > band.bottom + 12) {
            delta = rect.bottom - (band.bottom - 8)
          }
          if (Math.abs(delta) < 1) {
            quiet += 1
            if (quiet >= 2) return
            this.landTimer = window.setTimeout(tick, 240)
            return
          }
          quiet = 0
          const maxTop = Math.max(0, hosted.scrollHeight - hosted.clientHeight)
          const top = clamp(Math.round(hosted.scrollTop + delta), 0, maxTop)
          this.releaseAnchor(hosted)
          hosted.style.setProperty('scroll-behavior', 'auto', 'important')
          this.selfWriting = true
          try {
            hosted.scrollTop = top
          } finally {
            this.selfWriting = false
            hosted.style.removeProperty('scroll-behavior')
          }
          this.landTimer = window.setTimeout(tick, 240)
        }
        window.clearTimeout(this.landTimer)
        this.landTimer = window.setTimeout(tick, 420)
      }

      ensureVisible(target, fallback, align = 'band') {
        const node = target instanceof Range ? target.startContainer : target
        const live = node instanceof Node && node.isConnected
        let rect = live ? target.getBoundingClientRect() : null
        if ((!rect || (!rect.height && !rect.width)) && fallback instanceof Element && fallback.isConnected) {
          rect = fallback.getBoundingClientRect()
        }
        if (!rect || (!rect.height && !rect.width)) return
        const port = this.scrollCandidates(live ? node : fallback)[0]
        if (!port) return
        const isRoot = port === (document.scrollingElement || document.documentElement)
        this.guardLanding(port, align)
        const band = this.bandFor(port)
        let delta = 0
        if (align === 'top') delta = rect.top - (band.top + 8)
        else if (rect.top < band.top) delta = rect.top - (band.top + 8)
        else if (rect.bottom > band.bottom) delta = rect.bottom - (band.bottom - 8)
        if (Math.abs(delta) < 1) return
        const cur = isRoot ? window.scrollY : port.scrollTop
        const maxTop = isRoot
          ? Math.max(0, (document.scrollingElement || document.documentElement).scrollHeight - window.innerHeight)
          : Math.max(0, port.scrollHeight - port.clientHeight)
        const top = clamp(Math.round(cur + delta), 0, maxTop)
        const rapid = this.glidePort === port && Date.now() - (this.glideAt || 0) < 320
        const element = isRoot ? document.documentElement : port
        this.releaseAnchor(port)
        if (rapid) {
          // Rapid stepping (Enter held down): land immediately so the view keeps
          // up; the missed smooth start is not visible at this speed anyway.
          element.style.setProperty('scroll-behavior', 'auto', 'important')
        } else {
          this.glide(port)
        }
        this.glidePort = port
        this.glideAt = Date.now()
        this.selfWriting = true
        try {
          if (isRoot) window.scrollTo(0, top)
          else port.scrollTop = top
        } finally {
          this.selfWriting = false
          if (rapid) element.style.removeProperty('scroll-behavior')
        }
      }

      writeScroll(port, delta, tag = 'self') {
        const isRoot = port === (document.scrollingElement || document.documentElement)
        const before = isRoot ? window.scrollY : port.scrollTop
        this.noteWrite(before + delta, tag)
        this.selfWriting = true
        try {
          if (isRoot) window.scrollTo(0, before + delta)
          else port.scrollTop = before + delta
        } finally {
          this.selfWriting = false
        this.hostWriteSince = 0
        }
      }
      noteWrite(value, tag) {
        this.cpWrites.push([Math.round(window.performance.now() - (this.traceStart || 0)), Math.round(value), tag])
        if (this.cpWrites.length > 60) this.cpWrites.shift()
      }
      /* -------------------------------------------------------------- */
      /* turn rail + history panel                                       */
      /* -------------------------------------------------------------- */

      attachRail() {
        const scope = this.getScope()
        const rail = this.findRail(scope)
        if (rail === this.rail) return
        this.detachRail()
        this.rail = rail
        if (!rail) return
        rail.setAttribute('data-cp-rail', '')
        // The shell draws the turn rail in the left gutter of the transcript
        // frame; mark the gutter so CSS can keep the native rail on the right,
        // like the layout this panel was designed around.
        this.railSlot = rail.parentElement || null
        if (this.railSlot) this.railSlot.setAttribute('data-cp-rail-slot', '')
        // The host can swap the rail element while re-rendering; keep the
        // settled jump pin watching whichever element currently is the rail.
        if (this.railPinIndex !== null && this.railPinIndex !== undefined) {
          if (this.railPinObserver) {
            this.railPinObserver.disconnect()
            this.railPinObserver = null
          }
          this.settleRailPin(this.railPinIndex)
        }
        const focusIn = () => this.openPanel()
        rail.addEventListener('focusin', focusIn)
        const enter = () => {
          this.hoverSources.add('rail')
          this.openPanel()
        }
        const leave = () => {
          this.hoverSources.delete('rail')
          this.scheduleClose()
        }
        const wheel = (event) => {
          if (!this.panel.get().open || !this.listEl) return
          event.preventDefault()
          const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
          this.listEl.scrollTop += delta
        }
        rail.addEventListener('pointerenter', enter)
        rail.addEventListener('pointerleave', leave)
        rail.addEventListener('wheel', wheel, { passive: false })
        this.hoverSources = this.hoverSources || new Set()
        this.railHandlers = () => {
          rail.removeEventListener('focusin', focusIn)
          rail.removeEventListener('pointerenter', enter)
          rail.removeEventListener('pointerleave', leave)
          rail.removeEventListener('wheel', wheel)
          rail.removeAttribute('data-cp-rail')
          rail.removeAttribute('data-cp-open')
          if (this.railSlot) this.railSlot.removeAttribute('data-cp-rail-slot')
          this.railSlot = null
        }
      }

      detachRail() {
        if (this.railHandlers) this.railHandlers()
        this.railHandlers = null
        this.rail = null
      }

      railModel() {
        return railModelOf(this.rail)
      }

      /**
       * Rows for the panel. With the rail model available this is exactly the
       * rail's own item list (session-outline turns included, so the counts
       * always agree); otherwise it degrades to the rendered user rows.
       */
      panelRows(scope) {
        const dom = this.collectTurns(scope)
        const model = this.railModel()
        if (!model) return dom
        const prompts = new Map(dom.map((row) => [row.turn, row.text]))
        const rows = []
        for (const item of model.items) {
          if (!item || typeof item.turn !== 'number') continue
          rows.push({
            turn: item.turn,
            text: item.prompt || prompts.get(item.turn) || '',
            unloaded: !this.turnEls.has(item.turn),
          })
        }
        rows.sort((left, right) => left.turn - right.turn)
        return rows
      }

      activeTurnFor(scope, rows, stored) {
        // A jump the plugin just made owns the highlight until the reader
        // scrolls: the host samples the visible turn on a 500ms clock and the
        // landing can leave the destination row below its reading line, so
        // following the host here would highlight the previous turn.
        if (this.panelPin !== null && this.panelPin !== undefined && rows.some((row) => row.turn === this.panelPin)) {
          return this.panelPin
        }
        const model = this.railModel()
        if (model && model.activeTurn !== null && rows.some((row) => row.turn === model.activeTurn)) {
          return model.activeTurn
        }
        if (stored !== undefined && stored !== null && rows.some((row) => row.turn === stored)) return stored
        return this.currentTurn(scope, rows)
      }

      collectTurns(scope) {
        const rows = []
        const seen = new Set()
        this.turnEls = new Map()
        if (!scope) return rows
        const candidates = scope.querySelectorAll('[data-chat-turn][data-chat-flow-kind]')
        for (const element of candidates) {
          if (element.getAttribute('data-chat-flow-kind') !== 'user') continue
          const turn = Number(element.getAttribute('data-chat-turn'))
          if (!Number.isFinite(turn) || seen.has(turn)) continue
          const text = (element.innerText || element.textContent || '').replace(/\s+/g, ' ').trim()
          if (!text) continue
          seen.add(turn)
          this.turnEls.set(turn, element)
          rows.push({ turn, text })
        }
        rows.sort((a, b) => a.turn - b.turn)
        return rows
      }

      currentTurn(scope, rows) {
        if (!scope || !rows.length) return null
        const scroll = scope.closest('[data-conversation-scroll]')
        const top = scroll ? scroll.getBoundingClientRect().top : 0
        for (const row of rows) {
          const element = this.turnEls.get(row.turn)
          if (!element) continue
          if (element.getBoundingClientRect().bottom > top + 12) return row.turn
        }
        return rows[rows.length - 1].turn
      }

      panelGeometry() {
        const rail = this.rail
        const panelWidth = 340
        const viewportWidth = window.innerWidth
        const viewportHeight = window.innerHeight
        const railRect = rail ? rail.getBoundingClientRect() : null
        const scope = this.getScope()
        const scopeRect = scope ? scope.getBoundingClientRect() : null
        // The rail can sit on either side of the transcript; the panel always
        // opens toward the conversation so it never covers the marks.
        let side = railRect && scopeRect && railRect.left < scopeRect.left ? 'left' : 'right'
        let right = railRect ? Math.round(viewportWidth - railRect.left + 10) : 24
        let left = railRect ? Math.round(railRect.right + 10) : 24
        if (side === 'left' && left + panelWidth > viewportWidth - 8) {
          side = 'right'
          right = Math.max(8, Math.round(viewportWidth - railRect.left + 10))
        }
        if (side === 'right' && viewportWidth - right - panelWidth < 8) right = Math.max(8, viewportWidth - panelWidth - 8)
        const railTop = railRect ? railRect.top : 72
        const railHeight = railRect ? railRect.height : 320
        const PAD = 14
        const PITCH = 32
        const cap = clamp(Math.round(viewportHeight * 0.7), 200, 560)
        const panel = this.panel.get()
        const maxRows = Math.max(1, Math.floor((cap - PAD) / PITCH))
        const shown = Math.min(Math.max(panel.rows.length, 1), maxRows)
        const height = shown * PITCH + PAD
        const top = clamp(Math.round(railTop + railHeight / 2 - height / 2), 12, viewportHeight - height - 12)
        return { top, side, right, left, maxHeight: height }
      }

      openPanel() {
        clearTimeout(this.closeTimer)
        const scope = this.getScope()
        if (!scope) return
        if (!this.rail) this.attachRail()
        const rows = this.panelRows(scope)
        if (!rows.length) return
        this.panel.set({ ...this.panel.get(), rows })
        const geometry = this.panelGeometry()
        const activeTurn = this.activeTurnFor(scope, rows)
        this.panel.set({ open: true, rows, activeTurn, ...geometry })
        this.applyRailState()
        window.requestAnimationFrame(() => this.scrollActiveIntoView())
      }

      scrollActiveIntoView() {
        const list = this.listEl
        const active = this.panel.get().activeTurn
        if (!list || active == null) return
        const row = list.querySelector(`[data-turn="${active}"]`)
        if (!row) return
        const listBox = list.getBoundingClientRect()
        const rowBox = row.getBoundingClientRect()
        if (rowBox.top < listBox.top) list.scrollTop -= listBox.top - rowBox.top + 8
        else if (rowBox.bottom > listBox.bottom) list.scrollTop += rowBox.bottom - listBox.bottom + 8
      }

      refreshPanel() {
        const scope = this.getScope()
        if (!scope) return
        const rows = this.panelRows(scope)
        const panel = this.panel.get()
        if (!rows.length) {
          this.panel.set({ ...panel, open: false, rows })
          this.applyRailState()
          return
        }
        const activeTurn = this.activeTurnFor(scope, rows, panel.activeTurn)
        this.panel.set({ ...panel, open: true, rows, activeTurn, ...this.panelGeometry() })
        this.applyRailState()
      }

      applyRailState() {
        if (!this.rail) return
        if (this.panel.get().open) this.rail.setAttribute('data-cp-open', 'true')
        else this.rail.removeAttribute('data-cp-open')
      }

      isHovering() {
        return !!this.hoverSources && this.hoverSources.size > 0
      }

      enterPanel() {
        this.hoverSources.add('panel')
        this.cancelClose()
        if (!this.panel.get().open) this.openPanel()
      }

      leavePanel() {
        this.hoverSources.delete('panel')
        this.scheduleClose()
      }

      scheduleClose() {
        clearTimeout(this.closeTimer)
        this.closeTimer = window.setTimeout(() => {
          if (this.disposed) return
          if (this.isHovering()) return
          this.panel.set({ ...this.panel.get(), open: false })
          this.applyRailState()
        }, 140)
      }

      cancelClose() {
        clearTimeout(this.closeTimer)
      }

      setActiveTurn(turn) {
        const panel = this.panel.get()
        if (panel.activeTurn === turn) return
        this.panel.set({ ...panel, activeTurn: turn })
      }

      closePanel() {
        this.hoverSources.clear()
        clearTimeout(this.closeTimer)
        this.panel.set({ ...this.panel.get(), open: false })
        this.applyRailState()
      }

      moveRowFocus(step) {
        const list = this.listEl
        if (!list) return
        const rows = list.querySelectorAll('.cp-panel-row')
        if (!rows.length) return
        let index = Array.prototype.indexOf.call(rows, document.activeElement)
        if (index === -1) index = step > 0 ? -1 : 0
        const next = rows[wrapIndex(index + step, rows.length)]
        if (next) next.focus({ preventScroll: false })
      }

      rowOf(turn) {
        // The collected map can lag behind a re-render; the DOM is the truth.
        const known = this.turnEls.get(turn)
        if (known && known.isConnected) return known
        const scope = this.getScope()
        return scope ? scope.querySelector(`[data-chat-turn="${turn}"]`) : null
      }
      gotoTurn(turn) {
        // A new navigation supersedes whatever the previous one was guarding:
        // the arrival watchdog belongs to one jump and must not drag the page
        // back after the reader has chosen another turn.
        this.unpinRailJump()
        this.panelPin = turn
        this.scrollToken = (this.scrollToken || 0) + 1
        this.corrections = 0
        // If the host is mid-paging it is writing the scroll position every
        // frame; animating now would race it frame by frame and look like a
        // bounce. Wait for it to settle, then animate once.
        this.performJump(turn)
      }
      performJump(turn) {
        this.setActiveTurn(turn)
        // A mounted turn we can drive ourselves. The host's own rail
        // navigation re-renders its scroll observation while the smooth ride
        // is still running, and that dropped frame is visible as a hitch
        // mid-flight; our own smooth write plus the pinned rail tick gives the
        // same landing without it.
        const mounted = this.rowOf(turn)
        if (mounted) {
          this.pinRailJump(this.railButtonFor(turn), turn)
          this.glide(this.scrollport())
          this.ensureVisible(mounted, null, 'top')
          this.retryLanding(turn)
          return
        }
        // A turn known only from the outline cannot be scrolled to before the
        // host pages it in: let the host load it and land.
        const model = this.railModel()
        const item = model ? model.items.find((candidate) => candidate && candidate.turn === turn) : undefined
        if (item !== undefined) {
          const index = model.items.indexOf(item)
          const mark = index >= 0 && this.rail ? this.rail.querySelector(`button[data-index="${index}"]`) : null
          if (mark) {
            this.pinRailJump(mark, turn)
            mark.click()
            this.retryLanding(turn)
            return
          }
          try {
            this.pinRailJump(this.railButtonFor(turn), turn)
            model.onNavigate(item)
            this.retryLanding(turn)
            return
          } catch {
            /* fall through to the mark or our own scroll */
          }
        }

        const button = this.railButtonFor(turn)
        if (button) {
          this.pinRailJump(button, turn)
          button.click()
          this.retryLanding(turn)
          return
        }
        const element = this.rowOf(turn)
        if (element && element.isConnected) this.ensureVisible(element, null, 'top')
      }

      /**
       * Hold the rail's active tick on the jump destination while the
       * transcript glides there.
       *
       * The host samples which turn is visible every half second and moves the
       * native tick accordingly, so a long smooth ride makes the tick run
       * through the turns in between and bounce back on landing. The plugin
       * cannot state the host's active turn directly, so it masks the tick
       * with CSS for the duration of the ride: every transient active mark is
       * drawn as a resting tick, the destination as the active one.
       */
      pinRailJump(mark, turn) {
        this.unpinRailJump()
        const index = mark && mark.getAttribute ? mark.getAttribute('data-index') : null
        if (!this.rail || index === null || index === undefined) return
        this.rail.setAttribute('data-cp-travel', '')
        mark.setAttribute('data-cp-target', '')
        const token = (this.railJumpToken = (this.railJumpToken || 0) + 1)
        let ticks = 0
        const tick = () => {
          if (this.disposed || token !== this.railJumpToken) return
          ticks += 1
          // The rail can be detached and rebuilt while the host pages history
          // in; re-assert on whenever it currently lives.
          const rail = this.rail
          if (rail) {
            if (!rail.hasAttribute('data-cp-travel')) rail.setAttribute('data-cp-travel', '')
            if (!rail.querySelector('button[data-cp-target]')) {
              const again = rail.querySelector(`button[data-index="${index}"]`)
              if (again) again.setAttribute('data-cp-target', '')
            }
          }
          // A jump that has to page first can sit still for a while before the
          // transcript moves, so the ride is ended by the landing watcher (or
          // the cap), never by a quiet scroll alone.
          if (turn !== null && turn !== undefined) {
            const row = this.rowOf(turn)
            const rect = row && row.isConnected ? row.getBoundingClientRect() : null
            if (rect && rect.height > 0) {
              const band = this.bandFor(this.scrollport())
              if (rect.top >= band.top - 4 && rect.top <= band.top + 40) {
                this.settleRailPin(index)
                return
              }
            }
          }
          if (ticks * 120 >= 8000) {
            this.unpinRailJump()
            return
          }
          this.railJumpTimer = window.setTimeout(tick, 120)
        }
        this.railJumpTimer = window.setTimeout(tick, 120)
      }

      /**
       * The ride is over but the destination stays highlighted: the host's own
       * reading line can still call the previous turn current (the destination
       * row sits below it when the page cannot scroll further), so handing the
       * tick back immediately would light up the turn above the one the reader
       * picked. Keep the mask and re-apply it if the host rebuilds the marks,
       * until the reader scrolls or picks another turn.
       */
      settleRailPin(index) {
        window.clearTimeout(this.railJumpTimer)
        this.railJumpTimer = null
        this.railPinIndex = index
        this.reassertRailPin()
        if (this.railPinObserver || !this.rail) return
        this.railPinObserver = new MutationObserver(() => this.reassertRailPin())
        this.railPinObserver.observe(this.rail, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'aria-current'],
        })
      }

      reassertRailPin() {
        const rail = this.rail
        const index = this.railPinIndex
        if (!rail || index === null || index === undefined) return
        if (!rail.hasAttribute('data-cp-travel')) rail.setAttribute('data-cp-travel', '')
        if (rail.querySelector('button[data-cp-target]')) return
        const mark = rail.querySelector(`button[data-index="${index}"]`)
        if (mark) mark.setAttribute('data-cp-target', '')
      }

      unpinRailJump() {
        window.clearTimeout(this.railJumpTimer)
        this.railJumpTimer = null
        this.railJumpToken = (this.railJumpToken || 0) + 1
        if (this.railPinObserver) {
          this.railPinObserver.disconnect()
          this.railPinObserver = null
        }
        this.railPinIndex = null
        if (!this.rail) return
        this.rail.removeAttribute('data-cp-travel')
        const target = this.rail.querySelector('button[data-cp-target]')
        if (target) target.removeAttribute('data-cp-target')
      }

      /** The host's own rail mark for a turn, used when the fiber is not readable. */

      /**
       * A turn known only from the outline cannot be scrolled to until the host
       * has rendered it. Keep checking for a while: if the host lands
       * elsewhere, or never lands, finish the jump ourselves.
       */

      /**
       * Every element that could scroll `node` into view, most specific first:
       * the host's marked scrollport, then any scrolling ancestor, then the
       * document. The find bar and the turn panel must follow whichever one
       * actually moves the transcript.
       */


      /**
       * Drive `scrollTop` ourselves, easing toward the live delta every frame.
       * A single smooth `scrollBy` is not enough here: streaming replies and
       * scroll anchoring move the target while the animation runs, and the
       * host may pin the transcript back to the tail.
       */


      /**
       * Keep `target` (Range or Element) inside the visible band of whichever
       * ancestor really scrolls it. Falls through candidates when one of them
       * cannot move.
       */




      /* -------------------------------------------------------------- */
      /* turn rail + history panel                                       */
      /* -------------------------------------------------------------- */







    }

    /* ------------------------------------------------------------------ */
    /* React overlay                                                       */
    /* ------------------------------------------------------------------ */

    function Icon({ path }) {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: 16,
          height: 16,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('path', { d: path }),
      )
    }

    function ChatPolishOverlay({ ctrl, t }) {
      const finder = useSyncExternalStore(ctrl.finder.subscribe, ctrl.finder.get, ctrl.finder.get)
      const panel = useSyncExternalStore(ctrl.panel.subscribe, ctrl.panel.get, ctrl.panel.get)
      const inputRef = useRef(null)
      const listRef = useRef(null)

      useEffect(() => {
        if (!finder.open) return undefined
        const frame = window.requestAnimationFrame(() => {
          const input = inputRef.current
          if (input) {
            input.focus({ preventScroll: true })
            input.select()
          }
        })
        return () => window.cancelAnimationFrame(frame)
      }, [finder.open, finder.nonce])

      useEffect(() => {
        ctrl.listEl = listRef.current
        return () => {
          if (ctrl.listEl === listRef.current) ctrl.listEl = null
        }
      }, [ctrl])

      const hasQuery = finder.query.length > 0
      const counter = hasQuery
        ? `${finder.total > 0 ? finder.active + 1 : 0}/${finder.total}${finder.capped ? '+' : ''}`
        : ''

      const onInputKeyDown = (event) => {
        if (event.isComposing || event.keyCode === 229) return
        if (event.key === 'Enter') {
          event.preventDefault()
          event.stopPropagation()
          ctrl.next(event.shiftKey ? -1 : 1)
        } else if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          ctrl.closeFinder()
        }
      }

      const finderNode = finder.open
        ? h(
            'div',
            {
              key: 'finder',
              className: 'cp-finder',
              role: 'search',
              'aria-label': t('finder.label'),
              style: { top: finder.top, right: finder.right },
            },
            h('input', {
              ref: inputRef,
              className: 'cp-finder-input',
              type: 'text',
              'aria-label': t('finder.label'),
              value: finder.query,
              placeholder: t('finder.placeholder'),
              spellCheck: false,
              autoComplete: 'off',
              onKeyDown: onInputKeyDown,
              onChange: (event) => ctrl.setQuery(event.target.value),
            }),
            finder.busy
              ? h('span', {
                  className: 'cp-finder-busy',
                  role: 'status',
                  title: t('finder.loading'),
                  'aria-label': t('finder.loading'),
                })
              : null,
            h('span', {
              className: `cp-finder-count${hasQuery && finder.total === 0 ? ' is-empty' : ''}`,
              'aria-live': 'polite',
            }, counter),
            h('span', { className: 'cp-finder-divider' }),
            h('button', {
              type: 'button',
              className: 'cp-icon-btn',
              title: t('finder.prev'),
              'aria-label': t('finder.prev'),
              disabled: !finder.total,
              onClick: () => ctrl.next(-1),
            }, h(Icon, { path: 'M4 10l4-4 4 4' })),
            h('button', {
              type: 'button',
              className: 'cp-icon-btn',
              title: t('finder.next'),
              'aria-label': t('finder.next'),
              disabled: !finder.total,
              onClick: () => ctrl.next(1),
            }, h(Icon, { path: 'M4 6l4 4 4-4' })),
            h('button', {
              type: 'button',
              className: 'cp-icon-btn',
              title: t('finder.close'),
              'aria-label': t('finder.close'),
              onClick: () => ctrl.closeFinder(),
            }, h(Icon, { path: 'M4 4l8 8M12 4l-8 8' })),
          )
        : null

      const panelNode = h(
        'div',
        {
          key: 'panel',
          className: 'cp-panel',
          'data-open': panel.open ? 'true' : 'false',
          role: 'group',
          'aria-label': t('panel.label'),
          onKeyDown: (event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              ctrl.closePanel()
              return
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              ctrl.moveRowFocus(event.key === 'ArrowDown' ? 1 : -1)
            }
          },
          'data-side': panel.side === 'left' ? 'left' : 'right',
          style:
            panel.side === 'left'
              ? { top: panel.top, left: panel.left, maxHeight: panel.maxHeight }
              : { top: panel.top, right: panel.right, maxHeight: panel.maxHeight },
          onPointerEnter: () => ctrl.enterPanel(),
          onPointerLeave: () => ctrl.leavePanel(),
        },
        h(
          'div',
          { className: 'cp-panel-scroll', ref: listRef },
          panel.rows.length === 0
            ? h('div', { className: 'cp-panel-empty' }, t('panel.empty'))
            : panel.rows.map((row) =>
                h(
                  'button',
                  {
                    key: row.turn,
                    type: 'button',
                    'data-turn': row.turn,
                    'data-unloaded': row.unloaded ? 'true' : undefined,
                    title: row.text,
                    'aria-current': panel.activeTurn === row.turn ? 'true' : undefined,
                    className: `cp-panel-row${panel.activeTurn === row.turn ? ' is-active' : ''}`,
                    onClick: () => ctrl.gotoTurn(row.turn),
                    onPointerEnter: () => ctrl.setActiveTurn(row.turn),
                  },
                  h(
                    'span',
                    { className: 'cp-panel-text' },
                    row.text || t('panel.turn').replace('{turn}', String(row.turn)),
                  ),
                  // A copy of the host's own mark, drawn where the native rail
                  // sits, so the panel reads as "the rail, with labels".
                  h('span', {
                    key: 'mark',
                    className: 'cp-panel-mark',
                    'data-active': panel.activeTurn === row.turn ? 'true' : undefined,
                    'aria-hidden': true,
                  }),
                ),
              ),
        ),
      )

      return h(React.Fragment, null, h('style', { key: 'css' }, CSS), finderNode, panelNode)
    }

    /* ------------------------------------------------------------------ */
    /* module                                                              */
    /* ------------------------------------------------------------------ */

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        let ctrl = null

        ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'chat-polish: locale')

        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'chat-polish.overlay', order: 100 },
            () => h(ChatPolishOverlay, { ctrl, t }),
          ),
        )

        ctx.effect(() => {
          ctrl = new ChatPolishController({ t })
          ctrl.start()
          return () => {
            if (ctrl) ctrl.dispose()
            ctrl = null
          }
        }, 'chat-polish: runtime')
      },
    }
  },
})
