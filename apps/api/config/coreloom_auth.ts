import { defineConfig } from '@coreloom-auth/adonis'
import env from '#start/env'

export default defineConfig({
  issuer: env.get('OIDC_ISSUER'),
  clientId: env.get('OIDC_CLIENT_ID'),
  clientSecret: env.get('OIDC_CLIENT_SECRET'),
  apiUrl: env.get('API_URL', env.get('APP_URL')),
  webUrl: env.get('APP_URL'),
  async signIn({ auth }, identity) {
    // Loaded late: the models need database/schema.ts, which the migrations write.
    const { rememberPerson } = await import('#app/users/services/remember-person')
    await auth.use('web').login(await rememberPerson(identity))
  },
})
