import app from '@adonisjs/core/services/app'
import vine from '@vinejs/vine'

const HOST = String.raw`[\w-]+(\.[\w-]+)*(:\d{1,5})?`
// At least an owner and a name. A segment made of dots would climb up the address.
const PATH = String.raw`(\/(?!\.{1,2}(\/|$))[\w.~-]+){2,}\/?`
const ADDRESS = new RegExp(`^https://${HOST}${PATH}$`, 'i')
const LOCAL_ADDRESS = new RegExp(String.raw`^http://localhost(:\d{1,5})?${PATH}$`, 'i')

/**
 * The address of a repository, written in one way only. HTTPS because the token travels to it.
 * Addresses of a private network are allowed on purpose: a self-hosted GitLab is often there.
 */
const repositoryAddress = vine.createRule((value, _, field) => {
  const allowed =
    typeof value === 'string' &&
    (ADDRESS.test(value) || (!app.inProduction && LOCAL_ADDRESS.test(value)))
  const url = allowed ? URL.parse(value) : null
  if (url === null) {
    field.report(
      'The {{ field }} field must be the HTTPS address of a repository',
      'address',
      field,
    )
    return
  }
  const path = url.pathname.replace(/\/$/, '').replace(/(?<=[^/])\.git$/, '')
  field.mutate(`${url.origin}${path}`, field)
})

// It goes in a header.
const token = () =>
  vine
    .string()
    .trim()
    .regex(/^[\x21-\x7e]{1,500}$/)

export const addRepositoryInput = vine.create({
  address: vine.string().trim().maxLength(500).use(repositoryAddress()),
  token: token(),
})

export const replaceTokenInput = vine.create({ token: token() })
