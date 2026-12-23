// Dynamic imports keep the Vite plugins in ESM and the Jest test build in CommonJS.
module.exports = async (): Promise<import('vite').UserConfig> => {
  const { default: tailwind } = await import('@tailwindcss/vite')
  const { default: react } = await import('@vitejs/plugin-react')
  return {
    plugins: [react(), tailwind()],
    server: {
      host: 'localhost',
      strictPort: true,
      port: Number(process.env.WEB_PORT || 5173),
    },
  }
}
