/** Test helper: writes `data` exactly like the old site did (XOR with the passphrase, then base64). */
export function makeLink(values: object, passphrase = 'mbg2025'): string {
  const json = JSON.stringify(values)
  let hidden = ''
  for (let i = 0; i < json.length; i++) {
    hidden += String.fromCharCode(json.charCodeAt(i) ^ passphrase.charCodeAt(i % passphrase.length))
  }
  return `?data=${encodeURIComponent(btoa(hidden))}`
}
