// Own only the Vite server started by this test run. The API is always external.
export default async function setup() {
  if (!process.env.TICKROOM_E2E_KEY)
    throw Error('Set TICKROOM_E2E_KEY to the password used by the disposable API fixture')
  if (process.env.E2E_FRONTEND_URL) return

  const backend = process.env.E2E_BACKEND_URL || 'http://127.0.0.1:4087'
  process.env.VITE_API_URL = new URL('/api', backend).href
  process.env.VITE_SOCKET_URL = backend
  const { createServer } = await import('vite')
  const web = await createServer({ server: { host: '127.0.0.1', port: 5187, strictPort: true } })
  await web.listen()
  return () => web.close()
}
