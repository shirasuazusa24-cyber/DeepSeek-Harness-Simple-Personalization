/**
 * Client half of the wallpaper / appearance bundle.
 *
 *   1. A global stylesheet paints the wallpaper on `body::before`, below every
 *      application surface, backed by a configurable solid color.
 *   2. A theme-token layer recolors the host surfaces (base, panels, sidebar,
 *      accent, text) and scopes per-area font and text color onto the layout
 *      containers, so nothing depends on another plugin's component source.
 *   3. A page in Settings edits a *draft*; nothing reaches the interface until
 *      "Apply" commits it. The preview always renders the draft.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-wallpaper',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const useState = React.useState
    const useEffect = React.useEffect
    const useRef = React.useRef

    const STORAGE_KEY = 'dsh-wallpaper.settings.v3'
    const LEGACY_KEYS = ['dsh-wallpaper.settings.v2', 'dsh-wallpaper.settings.v1']
    const THEME_SOURCE = '@local/dsh-wallpaper'
    const SIDE_ATTR = 'data-dshwp-side'
    const NAV_ATTR = 'data-dshwp-nav'

    /**
     * Settings nav glyph: a person with a pencil, drawn as a mask so it takes
     * the cell's own text color. The shell picks nav icons from a fixed id map
     * (unknown ids get the settings gear), so this row is re-marked at runtime
     * by the observer in `apply` and the gear is hidden by PAGE_CSS.
     */
    const NAV_ICON_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="10.3" cy="7.4" r="3.4"/>' +
      '<path d="M4.2 20v-.7a5.7 5.7 0 0 1 5.7-5.7h1.3"/>' +
      '<path d="M12.9 21.1l.5-2.5 5.9-5.9a1.25 1.25 0 0 1 1.77 0l.55.55a1.25 1.25 0 0 1 0 1.77l-5.9 5.9z"/>' +
      '</svg>'
    const NAV_ICON_URI = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(NAV_ICON_SVG)

    /** Built-in artwork: a tinted gradient that adapts to the active scheme. */
    const DEFAULT_GRADIENTS = {
      light:
        'radial-gradient(1100px 780px at 14% 6%, rgba(198, 186, 255, 0.55), transparent 62%), ' +
        'radial-gradient(900px 700px at 86% 92%, rgba(150, 200, 255, 0.5), transparent 60%), ' +
        'linear-gradient(160deg, #f7f8fc 0%, #eef1f9 52%, #e4eaf7 100%)',
      dark:
        'radial-gradient(1100px 780px at 14% 6%, rgba(64, 96, 168, 0.45), transparent 62%), ' +
        'radial-gradient(900px 700px at 86% 92%, rgba(128, 60, 168, 0.38), transparent 60%), ' +
        'linear-gradient(160deg, #0a0c13 0%, #11141d 55%, #080a10 100%)',
    }

    /** Per-scheme colors used when the user leaves a color on "auto". */
    const AUTO_COLORS = {
      light: { base: '#ffffff', surface: '#f2f3f7' },
      dark: { base: '#151517', surface: '#1d1e23' },
    }

    const DEFAULT_STATE = {
      wallpaperEnabled: true,
      wallpaperKind: 'gradient',
      wallpaperValue: '',
      wallpaperOpacity: 1,
      wallpaperScale: 1,
      wallpaperX: 50,
      wallpaperY: 50,
      wallpaperBlur: 0,
      background: '',
      backgroundOpacity: 0.45,
      surfaceColor: '',
      surfaceOpacity: 0.92,
      accentColor: '',
      inputColor: '',
      inputOpacity: 0.95,
      inputTextColor: '',
      sendColor: '',
      sendIconColor: '',
      inputAcrylic: false,
      sidebarAcrylic: false,
      sidebarSide: 'left',
      sidebarColor: '',
      sidebarOpacity: 0.95,
      conversationEn: '',
      conversationZh: '',
      conversationColor: '',
      conversationShadow: false,
      conversationShadowColor: '',
      workspaceEn: '',
      workspaceZh: '',
      workspaceColor: '',
      menuEn: '',
      menuZh: '',
      menuColor: '',
      newChatColor: '',
      menuBarColor: '',
      menuBarOpacity: 0.95,
    }

    /** Fonts that ship with Windows; anything else can be typed in. */
    const EN_FONTS = [
      { value: 'Segoe UI', label: 'Segoe UI' },
      { value: 'Segoe UI Variable', label: 'Segoe UI Variable' },
      { value: 'Arial', label: 'Arial' },
      { value: 'Calibri', label: 'Calibri' },
      { value: 'Cambria', label: 'Cambria' },
      { value: 'Candara', label: 'Candara' },
      { value: 'Consolas', label: 'Consolas' },
      { value: 'Constantia', label: 'Constantia' },
      { value: 'Courier New', label: 'Courier New' },
      { value: 'Georgia', label: 'Georgia' },
      { value: 'Impact', label: 'Impact' },
      { value: 'Palatino Linotype', label: 'Palatino Linotype' },
      { value: 'Tahoma', label: 'Tahoma' },
      { value: 'Times New Roman', label: 'Times New Roman' },
      { value: 'Trebuchet MS', label: 'Trebuchet MS' },
      { value: 'Verdana', label: 'Verdana' },
      { value: 'Cascadia Code', label: 'Cascadia Code' },
      { value: 'Comic Sans MS', label: 'Comic Sans MS' },
    ]

    const ZH_FONTS = [
      { value: 'Microsoft YaHei UI', label: '微软雅黑 UI' },
      { value: 'Microsoft YaHei', label: '微软雅黑' },
      { value: 'DengXian', label: '等线' },
      { value: 'SimSun', label: '宋体' },
      { value: 'NSimSun', label: '新宋体' },
      { value: 'SimHei', label: '黑体' },
      { value: 'KaiTi', label: '楷体' },
      { value: 'FangSong', label: '仿宋' },
      { value: 'YouYuan', label: '幼圆' },
      { value: 'LiSu', label: '隶书' },
      { value: 'Microsoft JhengHei', label: '微软正黑体' },
    ]

    const GENERIC_FAMILIES = ['system-ui', 'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy']

    const STRINGS = {
      en: {
        title: 'Personalization',
        description:
          'Wallpaper, interface colors, sidebar side and per-area fonts. Nothing reaches the interface until you press Apply; the preview always follows your edits.',
        enable: 'Enable wallpaper',
        enableHint: 'The image only; the window background stays the solid color.',
        image: 'Image',
        imageHint:
          'Pick a local picture or paste an image URL. Large files are downscaled before they are stored in this browser.',
        choose: 'Choose file…',
        urlPlaceholder: 'https://…/photo.jpg',
        useDefault: 'Default gradient',
        usingLocal: 'Using a locally stored image',
        wallpaperGroup: 'Wallpaper',
        preview: 'Preview',
        opacity: 'Opacity',
        scale: 'Zoom',
        positionX: 'Horizontal position',
        positionY: 'Vertical position',
        blur: 'Blur',
        colorGroup: 'Interface colors',
        colorsHint:
          'Only the solid background shares the window background layer with the wallpaper; every other color is independent of both.',
        background: 'Solid background',
        backgroundHint: 'The window background layer behind the wallpaper, and the whole background when the wallpaper is off.',
        backgroundOpacity: 'Background opacity',
        backgroundOpacityHint: 'Higher values veil the wallpaper more.',
        surface: 'Panel color',
        surfaceOpacity: 'Panel opacity',
        accent: 'Accent color',
        inputGroup: 'Input box',
        inputColor: 'Input background',
        inputHint: 'The composer card only.',
        inputOpacity: 'Input opacity',
        inputTextColor: 'Input text color',
        sendColor: 'Send button',
        sendHint: 'The round send button only.',
        sendIconColor: 'Send icon',
        acrylicInput: 'Input acrylic',
        acrylicInputHint: 'Blurs whatever sits behind a translucent input box; the input text stays sharp.',
        acrylicSidebar: 'Workspace acrylic',
        acrylicSidebarHint: 'Blurs the wallpaper behind a translucent workspace.',
        windowGroup: 'Settings window',
        sidebarGroup: 'Workspace',
        sidebarSide: 'Position',
        sidebarLeft: 'Left',
        sidebarRight: 'Right',
        sidebarHint:
          'Moving it right flips the frame; the drag handle is hidden in that mode, so set the width on the left first.',
        sidebarColor: 'Sidebar color',
        sidebarOpacity: 'Sidebar opacity',
        newChat: 'New chat button',
        newChatHint: 'Background of the workspace’s “New session” button.',
        topBarGroup: 'Top menu bar',
        topBarHint: 'The window title strip and its minimize / close buttons; it no longer follows the workspace color.',
        topBarColor: 'Menu bar color',
        topBarOpacity: 'Menu bar opacity',
        conversation: 'Conversation',
        workspace: 'Workspace',
        menu: 'Menus & dialogs',
        fontEn: 'English font',
        fontZh: 'Chinese font',
        fontColor: 'Text color',
        shadow: 'Text shadow',
        shadowHint: 'Adds a soft outline to conversation text so it stays readable over a busy wallpaper.',
        shadowColor: 'Shadow color',
        shadowColorHint: 'Auto picks a halo that contrasts with the text color.',
        fontDefault: 'Default',
        fontCustom: 'Custom…',
        fontCustomPlaceholder: 'Font family name',
        fontBack: 'List',
        auto: 'Auto',
        apply: 'Apply',
        discard: 'Discard',
        reset: 'Reset to defaults',
        resetConfirmTitle: 'Reset to defaults?',
        resetConfirmText:
          'Every appearance setting on this page goes back to its default. Nothing changes on screen until you press Apply.',
        resetConfirmAction: 'Reset',
        cancel: 'Cancel',
        unsaved: 'Unapplied changes',
        applied: 'Applied',
        storageWarn:
          'This browser refused to store the image. It stays active until the page reloads.',
      },
      zh: {
        title: '个性化',
        description:
          '壁纸、界面配色、工作区位置与分区字体。',
        enable: '启用图片背景',
        enableHint: '仅控制壁纸图片；窗口背景仍然由纯色背景决定。',
        image: '图片',
        imageHint: '选择本地图片或粘贴图片链接。',
        choose: '选择文件…',
        urlPlaceholder: 'https://…/photo.jpg',
        useDefault: '默认',
        usingLocal: '正在使用本地保存的图片',
        wallpaperGroup: '图片背景',
        preview: '预览',
        opacity: '不透明度',
        scale: '缩放',
        positionX: '水平位置',
        positionY: '垂直位置',
        blur: '模糊度',
        colorGroup: '界面颜色',
        colorsHint: '',
        background: '纯色背景',
        backgroundHint: '',
        backgroundOpacity: '背景不透明度',
        backgroundOpacityHint: '数值越高，壁纸被纯色背景遮得越多。',
        surface: '颜色',
        surfaceOpacity: '不透明度',
        accent: '强调色',
        inputGroup: '输入框',
        inputColor: '背景',
        inputHint: '仅作用于底部输入卡片。',
        inputOpacity: '不透明度',
        inputTextColor: '文字颜色',
        sendColor: '发送按钮颜色',
        sendHint: '仅作用于右侧圆形发送按钮。',
        sendIconColor: '发送图标颜色',
        acrylicInput: '亚克力',
        acrylicInputHint: '输入框半透明时模糊背后的对话内容，输入框文字保持清晰。',
        acrylicSidebar: '亚克力',
        acrylicSidebarHint: '工作区半透明时模糊背后的壁纸。',
        windowGroup: '设置窗口',
        sidebarGroup: '工作区',
        sidebarSide: '位置',
        sidebarLeft: '左侧',
        sidebarRight: '右侧',
        sidebarHint: '移到右侧会翻转整个框架；该模式下拖拽手柄被隐藏，需要宽度请先在左侧调好。',
        sidebarColor: '颜色',
        sidebarOpacity: '不透明度',
        newChat: '新对话',
        newChatHint: '工作区「新对话」按钮的背景色。',
        topBarGroup: '顶部菜单栏',
        topBarHint: '窗口标题条及其最小化/关闭按钮，不再跟随工作区颜色。',
        topBarColor: '菜单栏颜色',
        topBarOpacity: '菜单栏不透明度',
        conversation: '对话',
        workspace: '工作区',
        menu: '菜单与弹窗',
        fontEn: '英文字体',
        fontZh: '中文字体',
        fontColor: '文字颜色',
        shadow: '文字投影',
        shadowHint: '给对话文字加一层柔和描边。',
        shadowColor: '投影颜色',
        shadowColorHint: '「自动」会选与文字颜色相反亮度的描边色。',
        fontDefault: '默认',
        fontCustom: '自定义…',
        fontCustomPlaceholder: '字体名称',
        fontBack: '列表',
        auto: '自动',
        apply: '应用',
        discard: '放弃更改',
        reset: '恢复默认',
        resetConfirmTitle: '恢复默认设置？',
        resetConfirmText: '本页所有外观设置都会回到默认值。恢复后仍需点击「应用」才会生效。',
        resetConfirmAction: '恢复默认',
        cancel: '取消',
        unsaved: '有未应用的更改',
        applied: '已应用',
        storageWarn: '浏览器拒绝保存图片，刷新页面之前壁纸仍然生效。',
      },
    }

    function localize(active) {
      return String(active || '')
        .toLowerCase()
        .startsWith('zh')
        ? STRINGS.zh
        : STRINGS.en
    }

    function localeActive(locale) {
      try {
        if (locale && locale.getLocale) return String(locale.getLocale().active || 'en')
      } catch (err) {
        /* fall through to the document language */
      }
      try {
        /* The shell marks the document language, so a late locale service or a
         * missing injection still resolves to the language the app runs in. */
        const lang = document.documentElement.lang || navigator.language || 'en'
        if (lang) return String(lang)
      } catch (err) {
        /* ignore */
      }
      return 'en'
    }

    function clamp(value, min, max) {
      const n = Number(value)
      if (!isFinite(n)) return min
      return n < min ? min : n > max ? max : n
    }

    function round(value, digits) {
      const factor = Math.pow(10, digits == null ? 0 : digits)
      const n = Number(value)
      if (!isFinite(n)) return 0
      return Math.round(n * factor) / factor
    }

    function normalizeColor(value) {
      const text = String(value == null ? '' : value).trim()
      return /^#[0-9a-f]{6}$/i.test(text) ? text.toLowerCase() : ''
    }

    function normalizeFamily(value) {
      return String(value == null ? '' : value).trim().slice(0, 80)
    }

    function hexToRgb(hex) {
      const match = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim())
      if (!match) return null
      const value = match[1]
      return {
        r: parseInt(value.slice(0, 2), 16),
        g: parseInt(value.slice(2, 4), 16),
        b: parseInt(value.slice(4, 6), 16),
      }
    }

    /** Relative brightness of a hex color, used to pick a contrasting halo. */
    function isLightColor(hex) {
      const rgb = hexToRgb(hex)
      if (!rgb) return false
      return 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b > 150
    }

    function rgba(hex, alpha) {
      const rgb = hexToRgb(hex) || { r: 0, g: 0, b: 0 }
      return 'rgba(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ', ' + round(clamp(alpha, 0, 1), 3) + ')'
    }

    function quoteFamily(name) {
      const text = String(name).trim()
      if (!text) return ''
      if (GENERIC_FAMILIES.indexOf(text.toLowerCase()) >= 0) return text
      return '"' + text.replace(/["\\]/g, '') + '"'
    }

    /** English font first, Chinese font second, then a generic fallback. */
    function fontStack(en, zh) {
      const parts = []
      const first = quoteFamily(en)
      const second = quoteFamily(zh)
      if (first) parts.push(first)
      if (second && second !== first) parts.push(second)
      if (!parts.length) return ''
      parts.push('sans-serif')
      return parts.join(', ')
    }

    function escapeUrl(value) {
      return String(value).replace(/["\\\n\r]/g, function (ch) {
        if (ch === '\\') return '\\\\'
        if (ch === '"') return '%22'
        return ''
      })
    }

    function quoteUrl(value) {
      const text = String(value)
      if (text.indexOf('"') === -1 && text.indexOf('\\') === -1) return text
      return escapeUrl(text)
    }

    function normalizeState(input) {
      const source = input && typeof input === 'object' ? input : {}
      const next = {}
      Object.keys(DEFAULT_STATE).forEach(function (key) {
        next[key] = key in source ? source[key] : DEFAULT_STATE[key]
      })
      next.wallpaperEnabled = next.wallpaperEnabled !== false
      next.wallpaperKind =
        next.wallpaperKind === 'url' || next.wallpaperKind === 'data' ? next.wallpaperKind : 'gradient'
      next.wallpaperValue = typeof next.wallpaperValue === 'string' ? next.wallpaperValue : ''
      next.wallpaperOpacity = clamp(next.wallpaperOpacity, 0, 1)
      next.wallpaperScale = clamp(next.wallpaperScale, 0.4, 3)
      next.wallpaperX = clamp(next.wallpaperX, 0, 100)
      next.wallpaperY = clamp(next.wallpaperY, 0, 100)
      next.wallpaperBlur = clamp(next.wallpaperBlur, 0, 40)
      next.background = normalizeColor(next.background)
      next.backgroundOpacity = clamp(next.backgroundOpacity, 0, 1)
      next.surfaceColor = normalizeColor(next.surfaceColor)
      next.surfaceOpacity = clamp(next.surfaceOpacity, 0, 1)
      next.accentColor = normalizeColor(next.accentColor)
      next.inputColor = normalizeColor(next.inputColor)
      next.inputOpacity = clamp(next.inputOpacity, 0, 1)
      next.inputTextColor = normalizeColor(next.inputTextColor)
      next.sendColor = normalizeColor(next.sendColor)
      next.sendIconColor = normalizeColor(next.sendIconColor)
      next.inputAcrylic = next.inputAcrylic === true
      next.sidebarAcrylic = next.sidebarAcrylic === true
      next.sidebarSide = next.sidebarSide === 'right' ? 'right' : 'left'
      next.sidebarColor = normalizeColor(next.sidebarColor)
      next.sidebarOpacity = clamp(next.sidebarOpacity, 0, 1)
      next.conversationEn = normalizeFamily(next.conversationEn)
      next.conversationZh = normalizeFamily(next.conversationZh)
      next.conversationColor = normalizeColor(next.conversationColor)
      next.conversationShadow = next.conversationShadow === true
      next.conversationShadowColor = normalizeColor(next.conversationShadowColor)
      next.workspaceEn = normalizeFamily(next.workspaceEn)
      next.workspaceZh = normalizeFamily(next.workspaceZh)
      next.workspaceColor = normalizeColor(next.workspaceColor)
      next.menuEn = normalizeFamily(next.menuEn)
      next.menuZh = normalizeFamily(next.menuZh)
      next.menuColor = normalizeColor(next.menuColor)
      next.newChatColor = normalizeColor(next.newChatColor)
      next.menuBarColor = normalizeColor(next.menuBarColor)
      next.menuBarOpacity = clamp(next.menuBarOpacity, 0, 1)
      return next
    }

    function migrateLegacy() {
      for (let index = 0; index < LEGACY_KEYS.length; index += 1) {
        try {
          const raw = window.localStorage.getItem(LEGACY_KEYS[index])
          if (!raw) continue
          const old = JSON.parse(raw)
          if (!old || typeof old !== 'object') continue
          if ('wallpaperEnabled' in old) {
            /* v2 shape: keep everything except the opacity slider, whose meaning
             * changed from "wash over the wallpaper" to "veil over the wallpaper". */
            const carried = Object.assign({}, old)
            delete carried.backgroundOpacity
            return normalizeState(carried)
          }
          /* v1 shape */
          return normalizeState({
            wallpaperEnabled: old.enabled,
            wallpaperKind: old.kind,
            wallpaperValue: old.value,
            wallpaperOpacity: old.opacity,
            wallpaperScale: old.scale,
            wallpaperX: old.x,
            wallpaperY: old.y,
            wallpaperBlur: old.blur,
            background: old.baseColor,
            surfaceColor: old.surfaceColor,
            accentColor: old.accentColor,
          })
        } catch (err) {
          /* try the next legacy document */
        }
      }
      return null
    }

    function readState() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (raw) return normalizeState(JSON.parse(raw))
      } catch (err) {
        /* fall through to the legacy document */
      }
      return migrateLegacy() || normalizeState(DEFAULT_STATE)
    }

    function writeState(state) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
        return true
      } catch (err) {
        return false
      }
    }

    function isDirty(left, right) {
      const keys = Object.keys(DEFAULT_STATE)
      for (let index = 0; index < keys.length; index += 1) {
        if (left[keys[index]] !== right[keys[index]]) return true
      }
      return false
    }

    /**
     * Applied settings. Listeners fire synchronously; the durable write is
     * debounced so dragging a slider never serializes a multi-megabyte image.
     */
    function createStore() {
      let state = readState()
      let timer = null
      let saved = true
      const listeners = new Set()

      function flush() {
        timer = null
        saved = writeState(state)
      }

      return {
        get: function () {
          return state
        },
        update: function (next) {
          state = normalizeState(next)
          listeners.forEach(function (fn) {
            try {
              fn()
            } catch (err) {
              console.error(err)
            }
          })
          if (timer !== null) clearTimeout(timer)
          timer = setTimeout(flush, 350)
          return saved
        },
        flush: function () {
          if (timer !== null) clearTimeout(timer)
          flush()
        },
        subscribe: function (fn) {
          listeners.add(fn)
          return function () {
            listeners.delete(fn)
          }
        },
      }
    }

    function imageCss(state, scheme) {
      if (
        (state.wallpaperKind === 'url' || state.wallpaperKind === 'data') &&
        state.wallpaperValue
      ) {
        return 'url("' + quoteUrl(state.wallpaperValue) + '")'
      }
      return DEFAULT_GRADIENTS[scheme === 'dark' ? 'dark' : 'light']
    }

    function readScheme(theme) {
      try {
        const snapshot = theme && theme.getTheme ? theme.getTheme() : null
        if (snapshot && snapshot.active && snapshot.active.colorScheme === 'dark') return 'dark'
        if (snapshot && snapshot.active && snapshot.active.colorScheme === 'light') return 'light'
      } catch (err) {
        /* theme service is optional */
      }
      try {
        if (document.body && document.body.hasAttribute('data-ds-dark-theme')) return 'dark'
      } catch (err) {
        /* ignore */
      }
      return 'light'
    }

    function autoBase(scheme) {
      return AUTO_COLORS[scheme === 'dark' ? 'dark' : 'light'].base
    }

    function autoSurface(scheme) {
      return AUTO_COLORS[scheme === 'dark' ? 'dark' : 'light'].surface
    }

    /* ------------------------------------------------------------------ *
     * Stylesheets
     * ------------------------------------------------------------------ */

    /**
     * The window background layer. The solid color is the window's own base
     * surface; the shell frame and its centre column step aside so that this
     * layer is what shows behind every panel (the host paints those two with
     * `--dsw-alias-bg-base`, which would otherwise hide the wallpaper).
     */
    function baseRules(base) {
      return [
        'html { background-color: ' + base + ' !important; }',
        'body { background-color: transparent !important; background-image: none !important; }',
        '[class*="_frame"][style*="grid-template-columns"], [class*="_centerCol"] { background-color: transparent !important; }',
      ].join('\n')
    }

    /**
     * Structure of the wallpaper and its veil. Small and stable: the image and
     * the numeric settings arrive through custom properties, so dragging a
     * slider never rebuilds a stylesheet containing a multi-megabyte data URL.
     */
    function staticRules() {
      return [
        'body::before {',
        '  content: "";',
        '  position: fixed;',
        '  inset: var(--dshwp-pad, 0px);',
        '  z-index: -1;',
        '  pointer-events: none;',
        '  background-image: var(--dshwp-image);',
        '  background-position: var(--dshwp-pos, 50% 50%);',
        /* An explicit size (cover × zoom) is what makes the position sliders
         * effective on both axes: `cover` alone leaves one axis with no overflow,
         * and a transform scale would scale the box instead of the image. */
        '  background-size: var(--dshwp-size, cover);',
        '  background-repeat: no-repeat;',
        '  opacity: var(--dshwp-opacity, 1);',
        '  filter: blur(var(--dshwp-blur, 0px));',
        '  will-change: opacity, filter;',
        '}',
        'body::after {',
        '  content: "";',
        '  position: fixed;',
        '  inset: 0;',
        '  z-index: -1;',
        '  pointer-events: none;',
        '  background-color: var(--dshwp-veil, transparent);',
        '}',
      ].join('\n')
    }

    function imageRules(image) {
      return 'html { --dshwp-image: ' + image + '; }'
    }

    // Natural size of the current image, measured once per image.
    let imageSize = null
    let measureToken = 0

    /** Load the image to learn its natural size, then report back. */
    function measureImage(url, done) {
      const token = (measureToken += 1)
      try {
        const image = new Image()
        image.onload = function () {
          if (token !== measureToken) return
          imageSize = {
            w: image.naturalWidth || image.width || 1,
            h: image.naturalHeight || image.height || 1,
          }
          done()
        }
        image.onerror = function () {
          if (token !== measureToken) return
          imageSize = null
          done()
        }
        image.src = url
      } catch (err) {
        imageSize = null
        done()
      }
    }

    /**
     * Background size that behaves like "cover, then zoom": both axes end up
     * larger than the layer once the zoom is above 1, so a percentage position
     * always has room to move.
     */
    function coverSize(state) {
      const zoom = clamp(state.wallpaperScale, 0.4, 3)
      const pad = Math.min(96, Math.round(state.wallpaperBlur * 3))
      if (!imageSize || state.wallpaperKind === 'gradient') {
        return round(zoom * 100, 2) + '% ' + round(zoom * 100, 2) + '%'
      }
      const viewportWidth = (typeof window !== 'undefined' ? window.innerWidth : 0) + pad * 2
      const viewportHeight = (typeof window !== 'undefined' ? window.innerHeight : 0) + pad * 2
      const cover = Math.max(
        viewportWidth / imageSize.w,
        viewportHeight / imageSize.h,
      )
      return (
        Math.max(1, Math.round(imageSize.w * cover * zoom)) +
        'px ' +
        Math.max(1, Math.round(imageSize.h * cover * zoom)) +
        'px'
      )
    }

    function dynamicRules(state, scheme) {
      const pad = Math.min(96, Math.round(state.wallpaperBlur * 3))
      const base = state.background || autoBase(scheme)
      return [
        'html {',
        '  --dshwp-pad: -' + pad + 'px;',
        '  --dshwp-pos: ' + round(state.wallpaperX, 2) + '% ' + round(state.wallpaperY, 2) + '%;',
        '  --dshwp-size: ' + coverSize(state) + ';',
        '  --dshwp-opacity: ' + round(state.wallpaperOpacity, 3) + ';',
        '  --dshwp-blur: ' + round(state.wallpaperBlur, 2) + 'px;',
        '  --dshwp-veil: ' + rgba(base, state.backgroundOpacity) + ';',
        '}',
      ].join('\n')
    }

    const RIGHT_SIDE_RULES = [
      'html[data-dshwp-side="right"] [class*="_frame"][style*="grid-template-columns"] { direction: rtl; }',
      'html[data-dshwp-side="right"] [class*="_frame"][style*="grid-template-columns"] > * { direction: ltr; }',
      'html[data-dshwp-side="right"] [class*="_sidebarCol"] { border-right: 0 !important; border-left: .5px solid var(--dsw-alias-border-l3); }',
      'html[data-dshwp-side="right"] [class*="_rightbarCol"] { border-left: 0 !important; border-right: .5px solid var(--dsw-alias-border-l3); }',
      'html[data-dshwp-side="right"] [class*="_centerCol"] { border-radius: 0 var(--dsh-windows-content-radius, 16px) 0 0 !important; }',
      /* both drag handles are positioned from the physical left, so they would float
       * over the content once the grid is mirrored; widths stay as configured. */
      'html[data-dshwp-side="right"] [class*="_handle"][data-side] { display: none; }',
    ].join('\n')

    function areaBlock(selectors, en, zh, color) {
      const stack = fontStack(en, zh)
      if (!stack && !color) return ''
      const declarations = []
      if (stack) declarations.push('font-family: ' + stack + ' !important;')
      if (color) {
        declarations.push('color: ' + color + ';')
        declarations.push('--dsw-alias-label-primary: ' + color + ';')
      }
      const scoped = selectors
        .split(',')
        .map(function (selector) {
          return 'html ' + selector.trim()
        })
        .join(', ')
      return scoped + ' { ' + declarations.join(' ') + ' }'
    }

    const MENU_SELECTORS =
      '[role="dialog"], [role="menu"], [role="listbox"], [role="tooltip"], [class*="_menu"], [class*="_popover"], [class*="_dropdown"]'

    /** Per-area fonts and text colors, plus the sidebar side, the top bar and the new-chat button. */
    function chromeRules(state, scheme) {
      const lines = []
      const conversation = areaBlock(
        '[class*="_centerCol"]',
        state.conversationEn,
        state.conversationZh,
        state.conversationColor,
      )
      if (conversation) lines.push(conversation)
      if (state.conversationShadow) {
        /* A halo in the opposite luminance keeps the text readable whatever
         * sits behind it; a picked color overrides that heuristic. */
        const tone =
          state.conversationColor || (scheme === 'dark' ? '#e8e8ec' : '#1c1c1f')
        const custom = state.conversationShadowColor
        lines.push(
          '[class*="_centerCol"] { text-shadow: ' +
            (custom
              ? '0 1px 3px ' + custom + ', 0 0 2px ' + custom
              : isLightColor(tone)
                ? '0 1px 3px rgba(0, 0, 0, 0.6), 0 0 2px rgba(0, 0, 0, 0.4)'
                : '0 1px 2px rgba(255, 255, 255, 0.85), 0 0 3px rgba(255, 255, 255, 0.6)') +
            '; }',
        )
        /* The composer keeps its own presentation: no shadow on its input,
         * placeholder, model row or send button. */
        lines.push(
          '[class*="_composerSeat"], [class*="_composerStack"], [class*="_composerHero"] { text-shadow: none; }',
        )
        /* Code keeps its own presentation too: fenced blocks, inline code,
         * the language header and copy row all sit on their own surface. */
        lines.push('pre, code, kbd, samp, [class*="_code"], [class*="_snippet"] { text-shadow: none; }')
      }
      const workspace = areaBlock(
        '[class*="_sidebarCol"]',
        state.workspaceEn,
        state.workspaceZh,
        state.workspaceColor,
      )
      if (workspace) lines.push(workspace)
      const menu = areaBlock(MENU_SELECTORS, state.menuEn, state.menuZh, state.menuColor)
      if (menu) lines.push(menu)

      /* The window title strip is painted with the sidebar token by the shell;
       * give it its own layer so the top bar no longer follows the workspace. */
      if (state.wallpaperEnabled || state.menuBarColor) {
        const bar = state.menuBarColor || autoSurface(scheme)
        lines.push(
          '[data-windows-titlebar] [class*="_frame"][style*="grid-template-columns"]::before { background-color: ' +
            rgba(bar, state.menuBarOpacity) +
            ' !important; }',
        )
      }
      /* The shell paints the workspace column and its root with the same token
       * the native caption reads, so the workspace gets an element-level color
       * instead and the token belongs to the top bar. The token is blanked for
       * the workspace subtree, otherwise the sidebar root repaints the menu bar
       * colour over this one and neither the colour nor the opacity shows. */
      if (state.wallpaperEnabled || state.sidebarColor) {
        lines.push(
          '[class*="_sidebarCol"] { background-color: ' +
            rgba(state.sidebarColor || autoSurface(scheme), state.sidebarOpacity) +
            ' !important; }',
          '[class*="_sidebarCol"] * { --dsw-specific-sidebar-fill: transparent !important; }',
        )
      }
      /* The composer card paints `--dsw-specific-input-major`; scope a colour to
       * the composer seat so only the input box follows it. */
      if (state.inputColor || state.inputTextColor) {
        const declarations = []
        if (state.inputColor) {
          declarations.push(
            '--dsw-specific-input-major: ' +
              rgba(state.inputColor, state.inputOpacity) +
              ';',
          )
        }
        if (state.inputTextColor) {
          declarations.push('--dsw-alias-label-primary: ' + state.inputTextColor + ';')
        }
        lines.push('[class*="_composerSeat"] { ' + declarations.join(' ') + ' }')
      }
      if (state.sendColor) {
        /* The send button paints `--dsw-alias-button-info-fill`; scoped to the
         * composer, so other info buttons keep the theme colour. */
        lines.push(
          '[class*="_composerSeat"] { --dsw-alias-button-info-fill: ' + state.sendColor + '; }',
        )
      }
      if (state.sendIconColor) {
        lines.push(
          '[class*="_composerSeat"] [class*="_primary"] { color: ' +
            state.sendIconColor +
            ' !important; }',
        )
      }
      /* The composer's "+" command menu draws its own surface (`MenuSurface`
       * with data-trigger-menu); keep it fully opaque whatever the editor's
       * translucency is, so its items never sit over the chat text. */
      lines.push(
        '[data-trigger-menu] { background-color: var(--dsw-alias-bg-overlay) !important; }',
      )
      /* Acrylic: blur only what sits behind the surface, so its own text and
       * controls stay crisp; nothing outside the surface is touched. */
      const acrylic = 'backdrop-filter: blur(20px) saturate(140%); -webkit-backdrop-filter: blur(20px) saturate(140%);'
      if (state.inputAcrylic) {
        lines.push('[class*="_composerSeat"] [class*="_card"] { ' + acrylic + ' }')
      }
      if (state.sidebarAcrylic) {
        lines.push('[class*="_sidebarCol"] { ' + acrylic + ' }')
      }
      if (state.newChatColor) {
        lines.push(
          '[class*="_sidebarCol"] button[class*="_newSession"] { background-color: ' +
            state.newChatColor +
            ' !important; }',
        )
      }
      if (state.sidebarSide === 'right') lines.push(RIGHT_SIDE_RULES)
      return lines.join('\n')
    }

    function colorPair(color, role, alpha) {
      return {
        light: rgba(color || AUTO_COLORS.light[role], alpha),
        dark: rgba(color || AUTO_COLORS.dark[role], alpha),
      }
    }

    /** Token layer: translucent host surfaces plus optional recoloring. */
    function buildTokens(state) {
      const tokens = {}
      const touchBase = state.wallpaperEnabled || state.background
      const touchSurface = state.wallpaperEnabled || state.surfaceColor
      const touchChrome = state.wallpaperEnabled || state.menuBarColor
      if (touchBase) {
        /* With a wallpaper the window background layer already carries the color
         * (as the veil), so surfaces that paint the base color must step aside
         * instead of stacking a second wash over the image. */
        tokens['--dsw-alias-bg-base'] = state.wallpaperEnabled
          ? { light: 'transparent', dark: 'transparent' }
          : colorPair(state.background, 'base', 1)
      }
      if (touchSurface) {
        tokens['--dsw-alias-bg-layer-1'] = colorPair(
          state.surfaceColor,
          'surface',
          state.surfaceOpacity,
        )
        tokens['--dsw-alias-bg-layer-2'] = colorPair(
          state.surfaceColor,
          'surface',
          clamp(state.surfaceOpacity + 0.06, 0, 1),
        )
        /* Popovers and menus stay fully opaque: a translucent dropdown over a
         * busy wallpaper is unreadable, so this token ignores the panel opacity. */
        tokens['--dsw-alias-bg-overlay'] = colorPair(state.surfaceColor, 'surface', 1)
      }
      if (touchChrome) {
        /* The native caption buttons and the title strip both read this token,
         * so it carries the menu bar color; the workspace column is painted
         * separately by chromeRules. */
        tokens['--dsw-specific-sidebar-fill'] = colorPair(
          state.menuBarColor,
          'surface',
          state.menuBarOpacity,
        )
      }
      if (state.accentColor) {
        tokens['--dsw-alias-brand-primary'] = { light: state.accentColor, dark: state.accentColor }
      }
      return tokens
    }

    function insertCss(css) {
      if (typeof styles !== 'undefined' && styles && typeof styles.insert === 'function') {
        return styles.insert(css)
      }
      const element = document.createElement('style')
      element.setAttribute('data-dsh-wallpaper', '')
      element.textContent = css
      document.head.appendChild(element)
      return function () {
        if (element.parentNode) element.parentNode.removeChild(element)
      }
    }

    /** Downscale a picked file so it fits comfortably into local storage. */
    function compressImage(file) {
      return new Promise(function (resolve, reject) {
        const reader = new FileReader()
        reader.onerror = function () {
          reject(reader.error)
        }
        reader.onload = function () {
          const source = String(reader.result || '')
          if (!source) {
            resolve('')
            return
          }
          const image = new Image()
          image.onerror = function () {
            resolve(source)
          }
          image.onload = function () {
            try {
              const width = image.naturalWidth || image.width
              const height = image.naturalHeight || image.height
              const limit = 2560
              const ratio = Math.min(1, limit / Math.max(width, height))
              const canvas = document.createElement('canvas')
              canvas.width = Math.max(1, Math.round(width * ratio))
              canvas.height = Math.max(1, Math.round(height * ratio))
              const context = canvas.getContext('2d')
              if (!context) {
                resolve(source)
                return
              }
              context.drawImage(image, 0, 0, canvas.width, canvas.height)
              resolve(canvas.toDataURL('image/jpeg', 0.82))
            } catch (err) {
              resolve(source)
            }
          }
          image.src = source
        }
        reader.readAsDataURL(file)
      })
    }

    const PAGE_CSS = [
      '.dshwp-page { display: flex; flex-direction: column; gap: 18px; padding: 0 0 8px; max-width: 780px; }',
      '.dshwp-head { display: flex; flex-direction: column; gap: 6px; }',
      '.dshwp-title { font-size: 15px; font-weight: 600; line-height: 1.4; color: var(--dsw-alias-label-primary); }',
      '.dshwp-desc { font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }',
      '.dshwp-group { display: flex; flex-direction: column; gap: 8px; }',
      '.dshwp-group-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); padding-left: 2px; }',
      '.dshwp-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; overflow: hidden; }',
      '.dshwp-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 11px 16px; min-height: 46px; box-sizing: border-box; }',
      '.dshwp-row + .dshwp-row { border-top: 1px solid var(--dsw-alias-border-l1); }',
      '.dshwp-row-stack { flex-direction: column; align-items: stretch; gap: 9px; }',
      '.dshwp-row-label { display: flex; flex-direction: column; gap: 2px; min-width: 0; }',
      '.dshwp-label { font-size: 13px; line-height: 1.5; color: var(--dsw-alias-label-primary); }',
      '.dshwp-hint { font-size: 11px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }',
      '.dshwp-control { display: flex; align-items: center; gap: 10px; flex: none; }',
      '.dshwp-value { font-size: 12px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; min-width: 54px; text-align: right; }',
      '.dshwp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }',
      '.dshwp-input { height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; width: 100%; box-sizing: border-box; }',
      '.dshwp-select { height: 30px; min-width: 176px; max-width: 220px; padding: 0 8px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; cursor: pointer; }',
      '.dshwp-btn { height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }',
      '.dshwp-btn:hover { border-color: var(--dsw-alias-border-l2); }',
      '.dshwp-btn:disabled { opacity: 0.45; cursor: default; }',
      '.dshwp-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: #fff; font-weight: 600; }',
      '.dshwp-btn-primary:disabled { opacity: 0.4; }',
      '.dshwp-btn:focus-visible, .dshwp-input:focus-visible, .dshwp-select:focus-visible, .dshwp-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }',
      '.dshwp-color { width: 34px; height: 28px; padding: 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); cursor: pointer; flex: none; }',
      '.dshwp-color::-webkit-color-swatch-wrapper { padding: 3px; }',
      '.dshwp-color::-webkit-color-swatch { border: none; border-radius: 5px; }',
      '.dshwp-range { -webkit-appearance: none; appearance: none; width: 168px; height: 16px; background: transparent; cursor: pointer; }',
      '.dshwp-range::-webkit-slider-runnable-track { height: 4px; border-radius: 999px; background: var(--dsw-alias-border-l1); }',
      '.dshwp-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 14px; height: 14px; margin-top: -5px; border-radius: 50%; background: var(--dsw-alias-brand-primary); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.28); }',
      '.dshwp-switch { position: relative; width: 38px; height: 22px; padding: 0; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); cursor: pointer; flex: none; transition: background 0.15s ease; }',
      '.dshwp-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary); border-color: transparent; }',
      '.dshwp-knob { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); transition: transform 0.15s ease; }',
      '.dshwp-switch[aria-checked="true"] .dshwp-knob { transform: translateX(16px); }',
      '.dshwp-seg { display: inline-flex; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; overflow: hidden; }',
      '.dshwp-seg button { height: 28px; padding: 0 14px; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }',
      '.dshwp-seg button[aria-pressed="true"] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }',
      '.dshwp-preview-wrap { padding: 14px 16px 4px; }',
      '.dshwp-preview { position: relative; overflow: hidden; width: 100%; height: 148px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); }',
      '.dshwp-preview-layer { position: absolute; inset: -40px; background-size: cover; background-repeat: no-repeat; transform-origin: 50% 50%; }',
      '.dshwp-preview-veil { position: absolute; inset: 0; }',
      '.dshwp-subhead { padding: 12px 16px 2px; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }',
      '.dshwp-note { font-size: 11px; line-height: 1.6; color: var(--dsw-alias-label-secondary); padding: 0 2px; }',
      '.dshwp-warn { color: var(--dsw-alias-state-warn-primary); }',
      '.dshwp-actions-bar { position: sticky; bottom: 0; z-index: 2; display: flex; align-items: center; justify-content: flex-end; gap: 10px; padding: 12px 0; background: var(--dsw-alias-bg-layer-1); border-top: 1px solid var(--dsw-alias-border-l1); }',
      '.dshwp-status { margin-right: auto; font-size: 12px; color: var(--dsw-alias-label-secondary); }',
      '.dshwp-status[data-dirty="true"] { color: var(--dsw-alias-state-warn-primary); }',
      '.dshwp-font-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }',
      '.dshwp-font-custom { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 200px; }',
      '.dshwp-modal { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 24px; box-sizing: border-box; background: rgba(0, 0, 0, 0.36); }',
      '.dshwp-modal-card { width: min(420px, 100%); box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; padding: 20px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-overlay); box-shadow: 0 18px 48px rgba(0, 0, 0, 0.3); }',
      '.dshwp-modal-title { font-size: 14px; font-weight: 600; line-height: 1.5; color: var(--dsw-alias-label-primary); }',
      '.dshwp-modal-text { font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }',
      '.dshwp-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }',
      /* Our settings nav row: swap the shell's fallback gear for the mask icon. */
      '[' + NAV_ATTR + '] > svg { display: none !important; }',
      '[' +
        NAV_ATTR +
        ']::before { content: ""; width: 16px; height: 16px; flex: none; background-color: currentColor;' +
        ' -webkit-mask-image: url("' +
        NAV_ICON_URI +
        '"); mask-image: url("' +
        NAV_ICON_URI +
        '");' +
        ' -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;' +
        ' -webkit-mask-position: center; mask-position: center;' +
        ' -webkit-mask-size: 16px 16px; mask-size: 16px 16px; }',
    ].join('\n')

    /* ------------------------------------------------------------------ *
     * Presentational helpers
     * ------------------------------------------------------------------ */

    function Row(props) {
      return h(
        'div',
        { className: 'dshwp-row' },
        h(
          'div',
          { className: 'dshwp-row-label' },
          h('span', { className: 'dshwp-label' }, props.label),
          props.hint ? h('span', { className: 'dshwp-hint' }, props.hint) : null,
        ),
        h('div', { className: 'dshwp-control' }, props.children),
      )
    }

    function Slider(props) {
      return h(
        Row,
        { label: props.label, hint: props.hint },
        h('span', { className: 'dshwp-value' }, props.format(props.value)),
        h('input', {
          className: 'dshwp-range',
          type: 'range',
          min: props.min,
          max: props.max,
          step: props.step,
          value: props.value,
          'aria-label': props.label,
          onChange: function (event) {
            props.onChange(Number(event.target.value))
          },
        }),
      )
    }

    function ColorRow(props) {
      const shown = props.value || props.auto
      return h(
        Row,
        { label: props.label, hint: props.hint },
        h('span', { className: 'dshwp-value' }, shown),
        h('input', {
          className: 'dshwp-color',
          type: 'color',
          value: shown,
          'aria-label': props.label,
          onChange: function (event) {
            props.onChange(event.target.value)
          },
        }),
        h(
          'button',
          {
            type: 'button',
            className: 'dshwp-btn',
            disabled: !props.value,
            onClick: props.onClear,
          },
          props.autoLabel,
        ),
      )
    }

    function Switch(props) {
      return h(
        'button',
        {
          type: 'button',
          role: 'switch',
          className: 'dshwp-switch',
          'aria-checked': props.checked ? 'true' : 'false',
          'aria-label': props.label,
          onClick: function () {
            props.onChange(!props.checked)
          },
        },
        h('span', { className: 'dshwp-knob' }),
      )
    }

    function Segmented(props) {
      return h(
        Row,
        { label: props.label, hint: props.hint },
        h(
          'div',
          { className: 'dshwp-seg', role: 'group', 'aria-label': props.label },
          props.options.map(function (option) {
            return h(
              'button',
              {
                key: option.value,
                type: 'button',
                'aria-pressed': props.value === option.value ? 'true' : 'false',
                onClick: function () {
                  props.onChange(option.value)
                },
              },
              option.label,
            )
          }),
        ),
      )
    }

    /** One font field: a system-font dropdown plus a free-text override. */
    function FontPicker(props) {
      const [custom, setCustom] = useState(false)
      const value = props.value || ''
      const known =
        value === '' ||
        props.options.some(function (option) {
          return option.value === value
        })
      const showCustom = custom || !known

      if (showCustom) {
        return h(
          'div',
          { className: 'dshwp-font-custom' },
          h('input', {
            className: 'dshwp-input',
            type: 'text',
            spellCheck: false,
            placeholder: props.placeholder,
            value: value,
            onChange: function (event) {
              props.onChange(event.target.value)
            },
          }),
          h(
            'button',
            {
              type: 'button',
              className: 'dshwp-btn',
              onClick: function () {
                setCustom(false)
                props.onChange('')
              },
            },
            props.backLabel,
          ),
        )
      }

      return h(
        'select',
        {
          className: 'dshwp-select',
          value: value,
          'aria-label': props.label,
          onChange: function (event) {
            const next = event.target.value
            if (next === '__custom__') {
              setCustom(true)
              props.onChange('')
              return
            }
            props.onChange(next)
          },
        },
        h('option', { value: '' }, props.defaultLabel),
        props.options.map(function (option) {
          return h('option', { key: option.value, value: option.value }, option.label)
        }),
        h('option', { value: '__custom__' }, props.customLabel),
      )
    }

    function FontBlock(props) {
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'dshwp-card' },
          h('div', { className: 'dshwp-subhead' }, props.title),
          h(
            Row,
            { label: props.t.fontEn },
            h(FontPicker, {
              label: props.t.fontEn,
              value: props.en,
              options: EN_FONTS,
              defaultLabel: props.t.fontDefault,
              customLabel: props.t.fontCustom,
              placeholder: props.t.fontCustomPlaceholder,
              backLabel: props.t.fontBack,
              onChange: props.onEn,
            }),
          ),
          h(
            Row,
            { label: props.t.fontZh },
            h(FontPicker, {
              label: props.t.fontZh,
              value: props.zh,
              options: ZH_FONTS,
              defaultLabel: props.t.fontDefault,
              customLabel: props.t.fontCustom,
              placeholder: props.t.fontCustomPlaceholder,
              backLabel: props.t.fontBack,
              onChange: props.onZh,
            }),
          ),
          h(ColorRow, {
            label: props.t.fontColor,
            hint: null,
            value: props.color,
            auto: props.auto,
            autoLabel: props.t.auto,
            onChange: props.onColor,
            onClear: props.onColorClear,
          }),
          props.shadow === undefined
            ? null
            : h(
                Row,
                { label: props.t.shadow, hint: props.t.shadowHint },
                h(Switch, {
                  checked: props.shadow === true,
                  label: props.t.shadow,
                  onChange: props.onShadow,
                }),
              ),
          props.shadow === true
            ? h(ColorRow, {
                label: props.t.shadowColor,
                hint: props.t.shadowColorHint,
                value: props.shadowColor || '',
                auto: props.shadowAuto,
                autoLabel: props.t.auto,
                onChange: props.onShadowColor,
                onClear: props.onShadowColorClear,
              })
            : null,
        ),
      )
    }

    /**
     * Read the active theme accent for the color swatch's "auto" value.
     * @param theme - optional theme service.
     * @returns a six digit hex color.
     */
    function readAutoAccent(theme) {
      try {
        const snapshot = theme && theme.getTheme ? theme.getTheme() : null
        if (snapshot && snapshot.active && snapshot.active.tokens) {
          const accent = snapshot.active.tokens['--dsw-alias-brand-primary']
          if (typeof accent === 'string' && /^#[0-9a-f]{6}$/i.test(accent)) return accent
        }
      } catch (err) {
        /* theme service is optional */
      }
      return '#4d6bfe'
    }

    return {
      /**
       * `theme` and `locale` are required: at `immediately` boot the client
       * modules that provide them may not have registered yet, and a captured
       * `undefined` would silently disable the token layer (the wallpaper stays
       * hidden behind opaque surfaces) and pin the UI to English.
       */
      inject: ['slots', 'theme', 'locale'],
      apply(ctx) {
        const store = createStore()
        let theme = ctx.get('theme')
        const locale = ctx.get('locale')

        let scheme = readScheme(theme)
        let disposeBase = null
        let baseKey = null
        let disposeStatic = null
        let disposeImage = null
        let imageKind = null
        let imageValue = null
        let disposeDynamic = null
        let dynamicKey = null
        let disposeChrome = null
        let chromeKey = null
        let disposeTokens = null
        let tokenTimer = null

        function releaseWallpaper() {
          if (disposeStatic) {
            disposeStatic()
            disposeStatic = null
          }
          if (disposeImage) {
            disposeImage()
            disposeImage = null
          }
          if (disposeDynamic) {
            disposeDynamic()
            disposeDynamic = null
          }
          imageKind = null
          imageValue = null
          dynamicKey = null
        }

        function renderSheet() {
          const state = store.get()
          /* The window background layer is only ours while a wallpaper or a custom
           * background color is in play; otherwise the host look is untouched. */
          if (!state.wallpaperEnabled && !state.background) {
            releaseWallpaper()
            if (disposeBase) {
              disposeBase()
              disposeBase = null
            }
            baseKey = null
            return
          }
          const base = state.background || autoBase(scheme)
          const nextBase = scheme + '|' + base
          if (nextBase !== baseKey) {
            if (disposeBase) disposeBase()
            baseKey = nextBase
            disposeBase = insertCss(baseRules(base))
            /* the built-in gradient follows the color scheme */
            imageKind = null
            imageValue = null
          }
          if (!state.wallpaperEnabled) {
            releaseWallpaper()
            return
          }
          if (!disposeStatic) disposeStatic = insertCss(staticRules())
          /* identity compare: a data URL must never be concatenated per frame */
          if (state.wallpaperKind !== imageKind || state.wallpaperValue !== imageValue) {
            if (disposeImage) disposeImage()
            imageKind = state.wallpaperKind
            imageValue = state.wallpaperValue
            imageSize = null
            disposeImage = insertCss(imageRules(imageCss(state, scheme)))
            if (state.wallpaperKind !== 'gradient' && state.wallpaperValue) {
              measureImage(state.wallpaperValue, function () {
                /* the size depends on the natural dimensions: refresh it once known */
                dynamicKey = null
                renderSheet()
              })
            }
          }
          const nextDynamic = dynamicRules(state, scheme)
          if (nextDynamic !== dynamicKey) {
            if (disposeDynamic) disposeDynamic()
            dynamicKey = nextDynamic
            disposeDynamic = insertCss(nextDynamic)
          }
        }

        function renderChrome() {
          const state = store.get()
          if (state.sidebarSide === 'right') {
            document.documentElement.setAttribute(SIDE_ATTR, 'right')
          } else {
            document.documentElement.removeAttribute(SIDE_ATTR)
          }
          const css = chromeRules(state, scheme)
          if (css === chromeKey) return
          if (disposeChrome) {
            disposeChrome()
            disposeChrome = null
          }
          chromeKey = css
          if (css) disposeChrome = insertCss(css)
        }

        function renderTokens() {
          /* Late service: pick it up on the next applied change instead of
           * leaving the token layer off for the whole session. */
          if (!theme) theme = ctx.get('theme')
          if (!theme) return
          if (disposeTokens) {
            disposeTokens()
            disposeTokens = null
          }
          const tokens = buildTokens(store.get())
          if (Object.keys(tokens).length > 0) {
            disposeTokens = theme.overrideTokens(THEME_SOURCE, tokens)
          }
        }

        function scheduleTokens() {
          if (tokenTimer !== null) clearTimeout(tokenTimer)
          tokenTimer = setTimeout(function () {
            tokenTimer = null
            renderTokens()
          }, 80)
        }

        renderSheet()
        renderChrome()
        renderTokens()

        ctx.effect(function () {
          const off = store.subscribe(function () {
            renderSheet()
            renderChrome()
            scheduleTokens()
          })
          return function () {
            off()
            if (tokenTimer !== null) {
              clearTimeout(tokenTimer)
              tokenTimer = null
            }
            releaseWallpaper()
            if (disposeBase) {
              disposeBase()
              disposeBase = null
            }
            baseKey = null
            if (disposeChrome) {
              disposeChrome()
              disposeChrome = null
            }
            chromeKey = null
            try {
              document.documentElement.removeAttribute(SIDE_ATTR)
            } catch (err) {
              /* ignore */
            }
            if (disposeTokens) {
              disposeTokens()
              disposeTokens = null
            }
          }
        })

        ctx.effect(function () {
          const pagehide = function () {
            store.flush()
          }
          window.addEventListener('pagehide', pagehide)
          return function () {
            window.removeEventListener('pagehide', pagehide)
          }
        })

        ctx.effect(function () {
          return ctx.on('theme/change', function (snapshot) {
            scheme =
              snapshot && snapshot.active && snapshot.active.colorScheme === 'dark' ? 'dark' : 'light'
            renderSheet()
            renderChrome()
          })
        })

        ctx.effect(function () {
          let timer = null
          const onResize = function () {
            /* the cover size is viewport-bound, so recompute it after resizing */
            if (timer !== null) clearTimeout(timer)
            timer = setTimeout(function () {
              timer = null
              dynamicKey = null
              renderSheet()
            }, 120)
          }
          window.addEventListener('resize', onResize)
          return function () {
            window.removeEventListener('resize', onResize)
            if (timer !== null) clearTimeout(timer)
          }
        })

        /* The settings nav has no icon field in its registration contract, so the
         * row is marked by its localized label and restyled by PAGE_CSS. */
        ctx.effect(function () {
          let frame = 0
          const tag = function () {
            frame = 0
            const panel = document.querySelector('[data-shortcut-modal="settings"]')
            if (!panel) return
            const label = localize(localeActive(locale)).title
            const cells = panel.querySelectorAll('nav button')
            for (let index = 0; index < cells.length; index += 1) {
              const cell = cells[index]
              if (cell.getAttribute(NAV_ATTR) === 'wallpaper') continue
              if ((cell.textContent || '').trim() === label) cell.setAttribute(NAV_ATTR, 'wallpaper')
            }
          }
          const schedule = function () {
            if (frame !== 0) return
            frame = requestAnimationFrame(tag)
          }
          const observer = new MutationObserver(schedule)
          observer.observe(document.body, { childList: true, subtree: true })
          schedule()
          return function () {
            observer.disconnect()
            if (frame !== 0) cancelAnimationFrame(frame)
            frame = 0
            const tagged = document.querySelectorAll('[' + NAV_ATTR + ']')
            for (let index = 0; index < tagged.length; index += 1) {
              tagged[index].removeAttribute(NAV_ATTR)
            }
          }
        })

        ctx.effect(function () {
          return insertCss(PAGE_CSS)
        })

        function WallpaperSection() {
          const [state, setState] = useState(function () {
            return store.get()
          })
          const [draft, setDraft] = useState(function () {
            return store.get()
          })
          const [warn, setWarn] = useState(false)
          const [confirming, setConfirming] = useState(false)
          const [localeId, setLocaleId] = useState(localeActive(locale))
          const [, setSchemeTick] = useState(0)
          const fileRef = useRef(null)
          const cancelRef = useRef(null)

          /* Escape closes the reset confirmation; the safe choice takes focus. */
          useEffect(function () {
            if (!confirming) return undefined
            const onKey = function (event) {
              if (event.key === 'Escape') {
                event.stopPropagation()
                setConfirming(false)
              }
            }
            document.addEventListener('keydown', onKey, true)
            if (cancelRef.current) cancelRef.current.focus()
            return function () {
              document.removeEventListener('keydown', onKey, true)
            }
          }, [confirming])

          useEffect(function () {
            return store.subscribe(function () {
              setState(store.get())
            })
          }, [])

          useEffect(function () {
            if (!locale) return undefined
            return locale.subscribe(function () {
              setLocaleId(localeActive(locale))
            })
          }, [])

          useEffect(function () {
            return ctx.on('theme/change', function () {
              setSchemeTick(function (value) {
                return value + 1
              })
            })
          }, [])

          const t = localize(localeId)
          const themeNow = ctx.get('theme') || theme
          const activeScheme = readScheme(themeNow)
          const auto = AUTO_COLORS[activeScheme === 'dark' ? 'dark' : 'light']
          const previewImage = imageCss(draft, activeScheme)
          const dirty = isDirty(draft, state)

          function patch(next) {
            setDraft(function (current) {
              return normalizeState(Object.assign({}, current, next))
            })
          }

          function onFile(event) {
            const input = event.target
            const file = input.files && input.files[0]
            input.value = ''
            if (!file) return
            compressImage(file).then(
              function (dataUrl) {
                if (dataUrl) patch({ wallpaperKind: 'data', wallpaperValue: dataUrl })
              },
              function () {
                /* unreadable file: keep the current draft */
              },
            )
          }

          function applyDraft() {
            setWarn(!store.update(draft))
            setDraft(store.get())
          }

          function discardDraft() {
            setDraft(store.get())
          }

          function resetDraft() {
            setDraft(normalizeState(DEFAULT_STATE))
            setConfirming(false)
          }

          return h(
            'div',
            { className: 'dshwp-page' },

            h(
              'div',
              { className: 'dshwp-head' },
              h('div', { className: 'dshwp-title' }, t.title),
              h('div', { className: 'dshwp-desc' }, t.description),
            ),

            h(
              'div',
              { className: 'dshwp-card' },
              h(
                Row,
                { label: t.enable, hint: t.enableHint },
                h(Switch, {
                  checked: draft.wallpaperEnabled,
                  label: t.enable,
                  onChange: function (next) {
                    patch({ wallpaperEnabled: next })
                  },
                }),
              ),
            ),

            h(
              'div',
              { className: 'dshwp-group' },
              h('div', { className: 'dshwp-group-title' }, t.wallpaperGroup),
              h(
                'div',
                { className: 'dshwp-card' },

                h(
                  'div',
                  { className: 'dshwp-preview-wrap' },
                  h(
                    'div',
                    {
                      className: 'dshwp-preview',
                      style: { backgroundColor: draft.background || auto.base },
                    },
                    h('div', {
                      className: 'dshwp-preview-layer',
                      style: {
                        backgroundImage: previewImage,
                        backgroundPosition:
                          round(draft.wallpaperX, 2) + '% ' + round(draft.wallpaperY, 2) + '%',
                        opacity: draft.wallpaperOpacity,
                        filter: 'blur(' + round(draft.wallpaperBlur, 2) + 'px)',
                        transform: 'scale(' + round(draft.wallpaperScale, 3) + ')',
                      },
                    }),
                    h('div', {
                      className: 'dshwp-preview-veil',
                      style: {
                        backgroundColor: rgba(
                          draft.background || auto.base,
                          draft.backgroundOpacity,
                        ),
                      },
                    }),
                  ),
                ),

                h(
                  'div',
                  { className: 'dshwp-row dshwp-row-stack' },
                  h(
                    'div',
                    { className: 'dshwp-row-label' },
                    h('span', { className: 'dshwp-label' }, t.image),
                    h('span', { className: 'dshwp-hint' }, t.imageHint),
                  ),
                  h(
                    'div',
                    { className: 'dshwp-actions' },
                    h('input', {
                      ref: fileRef,
                      type: 'file',
                      accept: 'image/*',
                      style: { display: 'none' },
                      onChange: onFile,
                    }),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dshwp-btn',
                        onClick: function () {
                          if (fileRef.current) fileRef.current.click()
                        },
                      },
                      t.choose,
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dshwp-btn',
                        onClick: function () {
                          patch({ wallpaperKind: 'gradient', wallpaperValue: '' })
                        },
                      },
                      t.useDefault,
                    ),
                  ),
                  h('input', {
                    className: 'dshwp-input',
                    type: 'text',
                    spellCheck: false,
                    placeholder: t.urlPlaceholder,
                    value: draft.wallpaperKind === 'url' ? draft.wallpaperValue : '',
                    onChange: function (event) {
                      const value = event.target.value
                      patch(
                        value
                          ? { wallpaperKind: 'url', wallpaperValue: value }
                          : { wallpaperKind: 'gradient', wallpaperValue: '' },
                      )
                    },
                  }),
                  draft.wallpaperKind === 'data'
                    ? h('span', { className: 'dshwp-hint' }, t.usingLocal)
                    : null,
                ),

                h(Slider, {
                  label: t.opacity,
                  value: draft.wallpaperOpacity,
                  min: 0,
                  max: 1,
                  step: 0.01,
                  format: function (value) {
                    return Math.round(value * 100) + '%'
                  },
                  onChange: function (value) {
                    patch({ wallpaperOpacity: value })
                  },
                }),
                h(Slider, {
                  label: t.scale,
                  value: draft.wallpaperScale,
                  min: 0.5,
                  max: 2.5,
                  step: 0.01,
                  format: function (value) {
                    return value.toFixed(2) + '×'
                  },
                  onChange: function (value) {
                    patch({ wallpaperScale: value })
                  },
                }),
                h(Slider, {
                  label: t.positionX,
                  value: draft.wallpaperX,
                  min: 0,
                  max: 100,
                  step: 1,
                  format: function (value) {
                    return Math.round(value) + '%'
                  },
                  onChange: function (value) {
                    patch({ wallpaperX: value })
                  },
                }),
                h(Slider, {
                  label: t.positionY,
                  value: draft.wallpaperY,
                  min: 0,
                  max: 100,
                  step: 1,
                  format: function (value) {
                    return Math.round(value) + '%'
                  },
                  onChange: function (value) {
                    patch({ wallpaperY: value })
                  },
                }),
                h(Slider, {
                  label: t.blur,
                  value: draft.wallpaperBlur,
                  min: 0,
                  max: 40,
                  step: 0.5,
                  format: function (value) {
                    return round(value, 1) + ' px'
                  },
                  onChange: function (value) {
                    patch({ wallpaperBlur: value })
                  },
                }),
              ),
            ),

            h(
              'div',
              { className: 'dshwp-group' },
              h('div', { className: 'dshwp-group-title' }, t.colorGroup),
              h(
                'div',
                { className: 'dshwp-card' },
                h(ColorRow, {
                  label: t.background,
                  hint: t.backgroundHint,
                  value: draft.background,
                  auto: auto.base,
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ background: value })
                  },
                  onClear: function () {
                    patch({ background: '' })
                  },
                }),
                h(Slider, {
                  label: t.backgroundOpacity,
                  hint: t.backgroundOpacityHint,
                  value: draft.backgroundOpacity,
                  min: 0,
                  max: 1,
                  step: 0.01,
                  format: function (value) {
                    return Math.round(value * 100) + '%'
                  },
                  onChange: function (value) {
                    patch({ backgroundOpacity: value })
                  },
                }),
              ),
              h('div', { className: 'dshwp-note' }, t.colorsHint),
              h(FontBlock, {
                t: t,
                title: t.conversation,
                en: draft.conversationEn,
                zh: draft.conversationZh,
                color: draft.conversationColor,
                auto: activeScheme === 'dark' ? '#e8e8ec' : '#1c1c1f',
                shadow: draft.conversationShadow,
                shadowColor: draft.conversationShadowColor,
                shadowAuto: isLightColor(
                  draft.conversationColor || (activeScheme === 'dark' ? '#e8e8ec' : '#1c1c1f'),
                )
                  ? '#000000'
                  : '#ffffff',
                onShadow: function (next) {
                  patch({ conversationShadow: next })
                },
                onShadowColor: function (value) {
                  patch({ conversationShadowColor: value })
                },
                onShadowColorClear: function () {
                  patch({ conversationShadowColor: '' })
                },
                onEn: function (value) {
                  patch({ conversationEn: value })
                },
                onZh: function (value) {
                  patch({ conversationZh: value })
                },
                onColor: function (value) {
                  patch({ conversationColor: value })
                },
                onColorClear: function () {
                  patch({ conversationColor: '' })
                },
              }),
            ),

            h(
              'div',
              { className: 'dshwp-group' },
              h('div', { className: 'dshwp-group-title' }, t.inputGroup),
              h(
                'div',
                { className: 'dshwp-card' },
                h(ColorRow, {
                  label: t.inputColor,
                  hint: t.inputHint,
                  value: draft.inputColor,
                  auto: auto.surface,
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ inputColor: value })
                  },
                  onClear: function () {
                    patch({ inputColor: '' })
                  },
                }),
                h(Slider, {
                  label: t.inputOpacity,
                  value: draft.inputOpacity,
                  min: 0,
                  max: 1,
                  step: 0.01,
                  format: function (value) {
                    return Math.round(value * 100) + '%'
                  },
                  onChange: function (value) {
                    patch({ inputOpacity: value })
                  },
                }),
                h(ColorRow, {
                  label: t.inputTextColor,
                  hint: null,
                  value: draft.inputTextColor,
                  auto: activeScheme === 'dark' ? '#e8e8ec' : '#1c1c1f',
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ inputTextColor: value })
                  },
                  onClear: function () {
                    patch({ inputTextColor: '' })
                  },
                }),
                h(ColorRow, {
                  label: t.sendColor,
                  hint: t.sendHint,
                  value: draft.sendColor,
                  auto: readAutoAccent(themeNow),
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ sendColor: value })
                  },
                  onClear: function () {
                    patch({ sendColor: '' })
                  },
                }),
                h(ColorRow, {
                  label: t.sendIconColor,
                  hint: null,
                  value: draft.sendIconColor,
                  auto: '#ffffff',
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ sendIconColor: value })
                  },
                  onClear: function () {
                    patch({ sendIconColor: '' })
                  },
                }),
                h(
                  Row,
                  { label: t.acrylicInput, hint: t.acrylicInputHint },
                  h(Switch, {
                    checked: draft.inputAcrylic,
                    label: t.acrylicInput,
                    onChange: function (next) {
                      patch({ inputAcrylic: next })
                    },
                  }),
                ),
              ),
            ),

            h(
              'div',
              { className: 'dshwp-group' },
              h('div', { className: 'dshwp-group-title' }, t.sidebarGroup),
              h(
                'div',
                { className: 'dshwp-card' },
                h(Segmented, {
                  label: t.sidebarSide,
                  hint: t.sidebarHint,
                  value: draft.sidebarSide,
                  options: [
                    { value: 'left', label: t.sidebarLeft },
                    { value: 'right', label: t.sidebarRight },
                  ],
                  onChange: function (value) {
                    patch({ sidebarSide: value })
                  },
                }),
                h(ColorRow, {
                  label: t.sidebarColor,
                  hint: null,
                  value: draft.sidebarColor,
                  auto: auto.surface,
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ sidebarColor: value })
                  },
                  onClear: function () {
                    patch({ sidebarColor: '' })
                  },
                }),
                h(Slider, {
                  label: t.sidebarOpacity,
                  value: draft.sidebarOpacity,
                  min: 0,
                  max: 1,
                  step: 0.01,
                  format: function (value) {
                    return Math.round(value * 100) + '%'
                  },
                  onChange: function (value) {
                    patch({ sidebarOpacity: value })
                  },
                }),
                h(ColorRow, {
                  label: t.newChat,
                  hint: t.newChatHint,
                  value: draft.newChatColor,
                  auto: auto.surface,
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ newChatColor: value })
                  },
                  onClear: function () {
                    patch({ newChatColor: '' })
                  },
                }),
                h(
                  Row,
                  { label: t.acrylicSidebar, hint: t.acrylicSidebarHint },
                  h(Switch, {
                    checked: draft.sidebarAcrylic,
                    label: t.acrylicSidebar,
                    onChange: function (next) {
                      patch({ sidebarAcrylic: next })
                    },
                  }),
                ),
              ),
              h(FontBlock, {
                t: t,
                title: t.workspace,
                en: draft.workspaceEn,
                zh: draft.workspaceZh,
                color: draft.workspaceColor,
                auto: activeScheme === 'dark' ? '#e8e8ec' : '#1c1c1f',
                onEn: function (value) {
                  patch({ workspaceEn: value })
                },
                onZh: function (value) {
                  patch({ workspaceZh: value })
                },
                onColor: function (value) {
                  patch({ workspaceColor: value })
                },
                onColorClear: function () {
                  patch({ workspaceColor: '' })
                },
              }),
            ),

            h(
              'div',
              { className: 'dshwp-group' },
              h('div', { className: 'dshwp-group-title' }, t.windowGroup),
              h(
                'div',
                { className: 'dshwp-card' },
                h(ColorRow, {
                  label: t.surface,
                  hint: null,
                  value: draft.surfaceColor,
                  auto: auto.surface,
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ surfaceColor: value })
                  },
                  onClear: function () {
                    patch({ surfaceColor: '' })
                  },
                }),
                h(Slider, {
                  label: t.surfaceOpacity,
                  value: draft.surfaceOpacity,
                  min: 0,
                  max: 1,
                  step: 0.01,
                  format: function (value) {
                    return Math.round(value * 100) + '%'
                  },
                  onChange: function (value) {
                    patch({ surfaceOpacity: value })
                  },
                }),
                h(ColorRow, {
                  label: t.accent,
                  hint: null,
                  value: draft.accentColor,
                  auto: readAutoAccent(themeNow),
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ accentColor: value })
                  },
                  onClear: function () {
                    patch({ accentColor: '' })
                  },
                }),
              ),
              h(FontBlock, {
                t: t,
                title: t.menu,
                en: draft.menuEn,
                zh: draft.menuZh,
                color: draft.menuColor,
                auto: activeScheme === 'dark' ? '#e8e8ec' : '#1c1c1f',
                onEn: function (value) {
                  patch({ menuEn: value })
                },
                onZh: function (value) {
                  patch({ menuZh: value })
                },
                onColor: function (value) {
                  patch({ menuColor: value })
                },
                onColorClear: function () {
                  patch({ menuColor: '' })
                },
              }),
            ),

            h(
              'div',
              { className: 'dshwp-group' },
              h('div', { className: 'dshwp-group-title' }, t.topBarGroup),
              h(
                'div',
                { className: 'dshwp-card' },
                h(ColorRow, {
                  label: t.topBarColor,
                  hint: t.topBarHint,
                  value: draft.menuBarColor,
                  auto: auto.surface,
                  autoLabel: t.auto,
                  onChange: function (value) {
                    patch({ menuBarColor: value })
                  },
                  onClear: function () {
                    patch({ menuBarColor: '' })
                  },
                }),
                h(Slider, {
                  label: t.topBarOpacity,
                  value: draft.menuBarOpacity,
                  min: 0,
                  max: 1,
                  step: 0.01,
                  format: function (value) {
                    return Math.round(value * 100) + '%'
                  },
                  onChange: function (value) {
                    patch({ menuBarOpacity: value })
                  },
                }),
              ),
            ),

            warn ? h('div', { className: 'dshwp-note dshwp-warn' }, t.storageWarn) : null,

            h(
              'div',
              { className: 'dshwp-actions-bar' },
              h(
                'span',
                { className: 'dshwp-status', 'data-dirty': dirty ? 'true' : 'false' },
                dirty ? t.unsaved : t.applied,
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dshwp-btn',
                  onClick: function () {
                    setConfirming(true)
                  },
                },
                t.reset,
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dshwp-btn',
                  disabled: !dirty,
                  onClick: discardDraft,
                },
                t.discard,
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dshwp-btn dshwp-btn-primary',
                  disabled: !dirty,
                  onClick: applyDraft,
                },
                t.apply,
              ),
            ),

            confirming
              ? h(
                  'div',
                  {
                    className: 'dshwp-modal',
                    onClick: function (event) {
                      if (event.target === event.currentTarget) setConfirming(false)
                    },
                  },
                  h(
                    'div',
                    {
                      className: 'dshwp-modal-card',
                      role: 'dialog',
                      'aria-modal': 'true',
                      'aria-labelledby': 'dshwp-reset-title',
                    },
                    h(
                      'div',
                      { className: 'dshwp-modal-title', id: 'dshwp-reset-title' },
                      t.resetConfirmTitle,
                    ),
                    h('div', { className: 'dshwp-modal-text' }, t.resetConfirmText),
                    h(
                      'div',
                      { className: 'dshwp-modal-actions' },
                      h(
                        'button',
                        {
                          ref: cancelRef,
                          type: 'button',
                          className: 'dshwp-btn',
                          onClick: function () {
                            setConfirming(false)
                          },
                        },
                        t.cancel,
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dshwp-btn dshwp-btn-primary',
                          onClick: resetDraft,
                        },
                        t.resetConfirmAction,
                      ),
                    ),
                  ),
                )
              : null,
          )
        }

        ctx.slots.inject('settings.section', function () {
          return ctx.slots.register(
            {
              name: 'settings.section',
              id: 'wallpaper',
              order: 25,
              label: function () {
                return localize(localeActive(locale)).title
              },
            },
            WallpaperSection,
          )
        })
      },
    }
  },
})
