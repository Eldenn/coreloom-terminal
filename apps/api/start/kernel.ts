import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'

server.errorHandler(() => import('#app/shared/exceptions/handler'))

server.use([
  () => import('#app/shared/http/security-headers-middleware'),
  () => import('@adonisjs/static/static_middleware'),
])

router.use([
  () => import('#app/shared/http/same-origin-middleware'),
  () => import('@adonisjs/core/bodyparser_middleware'),
])

/** What a route needs to know who asks. The others open no session. */
export const middleware = router.named({
  session: () => import('@adonisjs/session/session_middleware'),
  auth: () => import('@adonisjs/auth/initialize_auth_middleware'),
  signedIn: () => import('#app/users/middleware/signed-in-middleware'),
})
