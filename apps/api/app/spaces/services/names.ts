/** A branch of its own for each space, so that two of them never push to the same one. */
export function branchFor(name: string, suffix: string): string {
  const words = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .slice(0, 40)
    .replace(/^-|-$/g, '')
  return `terminal/${words ? `${words}-` : ''}${suffix}`
}

/** The folder of each repository: its name, or its whole path when two have the same. */
export function foldersFor(addresses: readonly string[]): string[] {
  const paths = addresses.map((address) => new URL(address).pathname.slice(1).split('/'))
  const names = paths.map((path) => path.at(-1) ?? '')
  const folders = paths.map((path, index) => {
    const name = names[index] ?? ''
    return names.filter((other) => other === name).length > 1 ? path.join('-') : name
  })
  // The same path on two platforms.
  return folders.map((folder, index) =>
    folders.indexOf(folder) === index ? folder : `${folder}-${index + 1}`,
  )
}
