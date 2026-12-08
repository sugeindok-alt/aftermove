export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg)",
        surface: "var(--surface)",
        raised: "var(--surface-raised)",
        border: "var(--border)",
        foreground: "var(--text)",
        secondary: "var(--text-secondary)",
        accent: "var(--accent)",
      },
      fontFamily: { sans: ["var(--font)"] },
      fontSize: {
        meta: "var(--text-meta)",
        body: "var(--text-body)",
        value: "var(--text-value)",
        title: "var(--text-title)",
        accuracy: "var(--text-accuracy)",
      },
      spacing: {
        1: "var(--space-half)",
        2: "var(--space-1)",
        4: "var(--space-2)",
        6: "var(--space-3)",
        8: "var(--space-4)",
        10: "var(--space-5)",
        12: "var(--space-6)",
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        DEFAULT: "var(--radius)",
        lg: "var(--radius-lg)",
      },
      boxShadow: { subtle: "var(--shadow)" },
    },
  },
  plugins: [],
};
