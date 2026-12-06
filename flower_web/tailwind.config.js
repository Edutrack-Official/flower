/**
 * The LendBook / PAT360 token set, recoloured for a flower business: a deep
 * rose primary on a blush-white surface. Token names are unchanged, so every
 * shared component works as-is; state colours stay named by meaning.
 */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#a3195b",
        "on-primary": "#ffffff",
        "primary-container": "#c2286f",
        "on-primary-container": "#ffd9e4",
        "primary-fixed": "#ffd9e3",
        "on-primary-fixed": "#3e0021",
        "on-primary-fixed-variant": "#86104a",

        secondary: "#74565f",
        "secondary-container": "#ffd9e2",

        error: "#ba1a1a",
        "on-error": "#ffffff",
        "error-container": "#ffdad6",
        "on-error-container": "#93000a",

        background: "#fff8f8",
        "on-background": "#22191c",
        surface: "#fff8f8",
        "on-surface": "#22191c",
        "surface-container-lowest": "#ffffff",
        "surface-container-low": "#fff0f2",
        "surface-container": "#faeaed",
        "surface-container-high": "#f4e4e7",
        "surface-container-highest": "#eedee1",
        "surface-variant": "#f2dde2",
        "on-surface-variant": "#524347",
        "inverse-surface": "#382e31",
        outline: "#857377",
        "outline-variant": "#e0c9ce",

        /** Named by meaning, as in PAT360: a screen never hardcodes a hue for a state. */
        "state-config": "#2563eb",
        "state-visibility": "#9333ea",
        "state-offline": "#059669",
        "state-review": "#d97706",
      },
      borderRadius: {
        DEFAULT: "0.25rem",
        lg: "0.5rem",
        xl: "0.75rem",
        "2xl": "1rem",
        full: "9999px",
      },
      spacing: {
        "sidebar-width-collapsed": "72px",
        "sidebar-width-expanded": "240px",
        "topbar-height": "64px",
        "card-padding": "20px",
        "bottom-nav": "64px",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      fontSize: {
        "page-title": ["20px", { lineHeight: "28px", letterSpacing: "-0.01em", fontWeight: "600" }],
        "section-header": ["14px", { lineHeight: "20px", letterSpacing: "0.5px", fontWeight: "700" }],
        "body-main": ["14px", { lineHeight: "20px", fontWeight: "400" }],
        "body-medium": ["14px", { lineHeight: "20px", fontWeight: "500" }],
        "helper-text": ["12px", { lineHeight: "16px", fontWeight: "400" }],
        "label-caps": ["11px", { lineHeight: "16px", letterSpacing: "0.05em", fontWeight: "600" }],
      },
      boxShadow: {
        card: "0px 1px 3px rgba(0,0,0,0.05)",
        drawer: "0 10px 40px -12px rgba(34,25,28,0.35)",
        nav: "0 -4px 16px -8px rgba(34,25,28,0.18)",
      },
      zIndex: {
        sticky: "30",
        topbar: "40",
        rail: "50",
        backdrop: "60",
        drawer: "70",
        modal: "80",
      },
    },
  },
  plugins: [],
};
