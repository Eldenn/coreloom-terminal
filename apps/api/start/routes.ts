import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
import { registerAuthRoutes } from '@coreloom-auth/adonis'
import { middleware } from '#start/kernel'

const HealthController = () => import('#app/health/controllers/health-controller')
const SessionController = () => import('#app/users/controllers/session-controller')

registerAuthRoutes(router).use([middleware.session(), middleware.auth()])

router.get('/api/health', [HealthController]).as('health')
router
  .get('/api/session', [SessionController, 'show'])
  .as('session.show')
  .use([middleware.session(), middleware.auth()])
router.any('/api/*', ({ response }) => response.notFound({ message: 'Not found' }))
router.any('/auth/*', ({ response }) => response.notFound({ message: 'Not found' }))

// Every other address is a screen of the web app, which has its own router. In development, Vite
// serves them.
router.get('*', ({ response }) => {
  response.header('Cache-Control', 'no-cache')
  response.download(app.publicPath('index.html'))
})
