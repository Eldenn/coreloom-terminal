import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
import { registerAuthRoutes } from '@coreloom-auth/adonis'
import { middleware } from '#start/kernel'

const HealthController = () => import('#app/health/controllers/health-controller')
const RepositoriesController = () => import('#app/repositories/controllers/repositories-controller')
const SessionController = () => import('#app/users/controllers/session-controller')

const SessionsController = () => import('#app/spaces/controllers/sessions-controller')
const SpacesController = () => import('#app/spaces/controllers/spaces-controller')

// What fits in an integer of PostgreSQL.
const INTEGER = { match: /^[1-9]\d{0,8}$/, cast: Number }

registerAuthRoutes(router).use([middleware.session(), middleware.auth()])

router.get('/api/health', [HealthController]).as('health')
router
  .get('/api/session', [SessionController, 'show'])
  .as('session.show')
  .use([middleware.session(), middleware.auth()])
router
  .group(() => {
    router.get('/', [RepositoriesController, 'index']).as('index')
    router.post('/', [RepositoriesController, 'store']).as('store')
    router.put('/:id/token', [RepositoriesController, 'token']).as('token')
    router.delete('/:id', [RepositoriesController, 'destroy']).as('destroy')
  })
  .prefix('/api/repositories')
  .as('repositories')
  .where('id', INTEGER)
  .use([middleware.session(), middleware.auth(), middleware.signedIn()])
router
  .group(() => {
    router.get('/', [SpacesController, 'index']).as('index')
    router.post('/', [SpacesController, 'store']).as('store')
    router.get('/:id', [SpacesController, 'show']).as('show')
    router.post('/:id/pause', [SpacesController, 'pause']).as('pause')
    router.post('/:id/resume', [SpacesController, 'resume']).as('resume')
    router.delete('/:id', [SpacesController, 'destroy']).as('destroy')
    router.get('/:id/sessions', [SessionsController, 'index']).as('sessions.index')
    router.post('/:id/sessions', [SessionsController, 'store']).as('sessions.store')
    router
      .delete('/:id/sessions/:sessionId', [SessionsController, 'destroy'])
      .as('sessions.destroy')
    router
      .get('/:id/sessions/:sessionId/terminal', [SessionsController, 'terminal'])
      .as('sessions.terminal')
  })
  .prefix('/api/spaces')
  .as('spaces')
  .where('id', INTEGER)
  .where('sessionId', INTEGER)
  .use([middleware.session(), middleware.auth(), middleware.signedIn()])
router.any('/api/*', ({ response }) => response.notFound({ message: 'Not found' }))
router.any('/auth/*', ({ response }) => response.notFound({ message: 'Not found' }))

// Every other address is a screen of the web app, which has its own router. In development, Vite
// serves them.
router.get('*', ({ response }) => {
  response.header('Cache-Control', 'no-cache')
  response.download(app.publicPath('index.html'))
})
